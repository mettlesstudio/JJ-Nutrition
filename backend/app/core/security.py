from functools import lru_cache
import base64
import hashlib
import hmac
import logging
import secrets
from typing import Any, Dict, Optional

import jwt
from cryptography.fernet import Fernet, InvalidToken
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from app.core.config import get_settings
from app.core.exceptions import AuthError, ForbiddenError

logger = logging.getLogger(__name__)


@lru_cache(maxsize=4)
def _get_jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url, cache_keys=True)


def generate_secure_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _get_fernet() -> Optional[Fernet]:
    settings = get_settings()
    key = (settings.APP_ENCRYPTION_KEY or "").strip()
    if not key or key.startswith("REPLACE_WITH"):
        return None
    try:
        return Fernet(key.encode("utf-8"))
    except Exception:
        digest = hashlib.sha256(key.encode("utf-8")).digest()
        derived = base64.urlsafe_b64encode(digest)
        return Fernet(derived)


def encrypt_secret(plaintext: str) -> str:
    fernet = _get_fernet()
    if fernet is None:
        raise ValueError("APP_ENCRYPTION_KEY must be configured before encrypting secrets.")
    return fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    fernet = _get_fernet()
    if fernet is None:
        raise ValueError("APP_ENCRYPTION_KEY must be configured before decrypting secrets.")
    try:
        return fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Failed to decrypt stored credential.") from exc


def verify_supabase_jwt(token: str) -> Dict[str, Any]:
    settings = get_settings()
    if not token:
        raise AuthError("Missing bearer token.")

    try:
        unverified_header = jwt.get_unverified_header(token)
        alg = unverified_header.get("alg", "HS256")

        if alg not in ("HS256", "RS256", "ES256"):
            raise AuthError("Unsupported authentication token algorithm.")

        if alg == "HS256" and settings.SUPABASE_JWT_SECRET:
            payload = jwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
                leeway=30,
                options={"verify_aud": True},
            )
        elif settings.SUPABASE_JWKS_URL:
            jwks_client = _get_jwks_client(settings.SUPABASE_JWKS_URL)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256", "ES256"],
                audience="authenticated",
                leeway=30,
                options={"verify_aud": True},
            )
        elif settings.SUPABASE_JWT_SECRET:
            payload = jwt.decode(
                token,
                settings.SUPABASE_JWT_SECRET,
                algorithms=["HS256"],
                audience="authenticated",
                leeway=30,
                options={"verify_aud": True},
            )
        else:
            raise AuthError("Supabase JWT verification is not configured on the backend.")
    except jwt.ExpiredSignatureError as exc:
        raise AuthError("Session has expired. Please sign in again.") from exc
    except (jwt.InvalidTokenError, jwt.PyJWKClientError) as exc:
        logger.warning("Supabase JWT verification failed (alg=%s): %s", unverified_header.get("alg") if "unverified_header" in locals() else "unknown", exc)
        raise AuthError("Invalid authentication token.") from exc

    user_id = payload.get("sub")
    if not user_id:
        raise AuthError("Token missing subject identifier.")

    allowlist = settings.admin_user_ids_list
    if not allowlist or user_id not in allowlist:
        raise ForbiddenError("Account is not authorised for practitioner admin access.")

    return payload


def verify_worker_oidc_or_dev(authorization_header: Optional[str], local_secret_header: Optional[str]) -> None:
    settings = get_settings()

    if settings.APP_ENV == "development" and settings.LOCAL_WORKER_SECRET:
        if local_secret_header and hmac.compare_digest(local_secret_header, settings.LOCAL_WORKER_SECRET):
            return

    if not authorization_header or not authorization_header.startswith("Bearer "):
        raise AuthError("Missing worker OIDC bearer token.")

    token = authorization_header.split(" ", 1)[1].strip()
    audience = settings.WORKER_OIDC_AUDIENCE or settings.CLOUD_TASKS_SERVICE_URL
    if not audience:
        raise AuthError("Worker OIDC audience is not configured.")

    try:
        claims = google_id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            audience=audience,
        )
    except Exception as exc:
        raise AuthError("Invalid worker OIDC token.") from exc

    expected_sa = settings.CLOUD_TASKS_INVOKER_SA_EMAIL
    if expected_sa and claims.get("email") != expected_sa:
        raise ForbiddenError("Worker caller service account is not authorised.")

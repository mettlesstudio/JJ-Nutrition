from typing import Any, Dict, Optional
from fastapi import Depends, Header
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.exceptions import AuthError
from app.core.security import verify_supabase_jwt, verify_worker_oidc_or_dev

bearer_scheme = HTTPBearer(auto_error=False)


def require_admin_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Dict[str, Any]:
    if not credentials or not credentials.credentials:
        raise AuthError("Admin authentication token is required.")
    return verify_supabase_jwt(credentials.credentials)


def require_worker_auth(
    authorization: Optional[str] = Header(default=None),
    x_local_worker_secret: Optional[str] = Header(default=None),
) -> None:
    verify_worker_oidc_or_dev(authorization, x_local_worker_secret)

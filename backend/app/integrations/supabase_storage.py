import uuid
import httpx

from app.core.config import get_settings
from app.core.exceptions import BookingDisabledError


class SupabaseStorageClient:
    def __init__(self) -> None:
        self.settings = get_settings()

    def is_configured(self) -> bool:
        return bool(
            self.settings.SUPABASE_URL
            and self.settings.SUPABASE_SERVICE_ROLE_KEY
            and self.settings.SUPABASE_STORAGE_BUCKET
        )

    def upload_private_document(
        self,
        booking_id: str,
        filename: str,
        content_type: str,
        data: bytes,
    ) -> str:
        if not self.is_configured():
            raise BookingDisabledError("Private file storage is not configured.")

        safe_name = "".join(c for c in filename if c.isalnum() or c in "._-")[:80] or "document"
        object_path = f"bookings/{booking_id}/{uuid.uuid4()}-{safe_name}"
        url = (
            f"{self.settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/"
            f"{self.settings.SUPABASE_STORAGE_BUCKET}/{object_path}"
        )
        resp = httpx.post(
            url,
            headers={
                "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": content_type or "application/octet-stream",
            },
            content=data,
            timeout=20.0,
        )
        resp.raise_for_status()
        return object_path

    def create_signed_download_url(self, object_path: str) -> str:
        if not self.is_configured():
            raise BookingDisabledError("Private file storage is not configured.")
        url = (
            f"{self.settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/sign/"
            f"{self.settings.SUPABASE_STORAGE_BUCKET}/{object_path}"
        )
        resp = httpx.post(
            url,
            headers={
                "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
            },
            json={"expiresIn": self.settings.SIGNED_URL_TTL_SECONDS},
            timeout=15.0,
        )
        resp.raise_for_status()
        signed_path = resp.json().get("signedURL", "")
        if signed_path.startswith("/"):
            return f"{self.settings.SUPABASE_URL.rstrip('/')}/storage/v1{signed_path}"
        return signed_path

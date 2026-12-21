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
        if (
            not object_path
            or not object_path.startswith("bookings/")
            or ".." in object_path
            or "\\" in object_path
        ):
            raise ValueError("Invalid private document path.")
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

    def upload_blog_cover_image(self, content_type: str, ext: str, data: bytes) -> tuple[str, str]:
        if not self.settings.SUPABASE_URL or not self.settings.SUPABASE_SERVICE_ROLE_KEY:
            raise BookingDisabledError("Public blog image storage is not configured.")
        bucket = "blog-covers"
        clean_ext = ext.lstrip(".").lower()
        if clean_ext not in ("jpg", "jpeg", "png", "webp"):
            raise ValueError("Unsupported image format.")
        object_path = f"covers/{uuid.uuid4()}.{clean_ext}"
        base = self.settings.SUPABASE_URL.rstrip("/")
        url = f"{base}/storage/v1/object/{bucket}/{object_path}"
        resp = httpx.post(
            url,
            headers={
                "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": content_type,
                "x-upsert": "false",
            },
            content=data,
            timeout=25.0,
        )
        resp.raise_for_status()
        public_url = f"{base}/storage/v1/object/public/{bucket}/{object_path}"
        return public_url, object_path

    def delete_blog_cover_image(self, public_url: str) -> None:
        if not self.settings.SUPABASE_URL or not self.settings.SUPABASE_SERVICE_ROLE_KEY:
            return
        base = self.settings.SUPABASE_URL.rstrip("/")
        prefix = f"{base}/storage/v1/object/public/blog-covers/"
        if not public_url or not public_url.startswith(prefix):
            return
        object_path = public_url[len(prefix):]
        if not object_path.startswith("covers/") or ".." in object_path or "\\" in object_path:
            return
        url = f"{base}/storage/v1/object/blog-covers/{object_path}"
        try:
            httpx.delete(
                url,
                headers={
                    "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
                    "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
                },
                timeout=15.0,
            )
        except Exception:
            pass

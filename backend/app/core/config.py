from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "development"
    APP_NAME: str = "JJ Nutrition Clinical Booking API"
    API_V1_PREFIX: str = "/api/v1"
    DEBUG: bool = False

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    DATABASE_URL: str = "sqlite:///./jj_nutrition_dev.db"
    APP_ENCRYPTION_KEY: str = ""

    # Supabase Auth & Storage
    SUPABASE_URL: str = ""
    SUPABASE_JWT_SECRET: str = ""
    SUPABASE_JWKS_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "patient-intake-documents"
    ADMIN_USER_IDS: str = ""

    # Stripe Australia
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PUBLISHABLE_KEY: str = ""

    # Google Calendar OAuth 2.0
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_OAUTH_REDIRECT_URI: str = ""
    GOOGLE_CALENDAR_SCOPES: str = (
        "https://www.googleapis.com/auth/calendar.readonly,"
        "https://www.googleapis.com/auth/calendar.events"
    )
    CALENDAR_BUSY_STALE_THRESHOLD_SECONDS: int = 900

    # Transactional Email
    EMAIL_PROVIDER: str = "log"
    EMAIL_FROM_ADDRESS: str = "info@jjnutrition.com.au"
    EMAIL_FROM_NAME: str = "JJ Nutrition"
    PRACTITIONER_NOTIFICATION_EMAIL: str = "info@jjnutrition.com.au"
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True
    RESEND_API_KEY: str = ""

    # Google Cloud Run / Tasks
    GCP_PROJECT_ID: str = ""
    GCP_REGION: str = "australia-southeast1"
    CLOUD_TASKS_QUEUE: str = "jj-nutrition-tasks"
    CLOUD_TASKS_SERVICE_URL: str = ""
    CLOUD_TASKS_INVOKER_SA_EMAIL: str = ""
    WORKER_OIDC_AUDIENCE: str = ""
    LOCAL_WORKER_SECRET: str = ""

    # Frontend URL & Tokens
    FRONTEND_BASE_URL: str = "http://localhost:5173"
    INTAKE_TOKEN_TTL_DAYS: int = 7
    SIGNED_URL_TTL_SECONDS: int = 300

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def admin_user_ids_list(self) -> List[str]:
        return [uid.strip() for uid in self.ADMIN_USER_IDS.split(",") if uid.strip()]

    @property
    def google_scopes_list(self) -> List[str]:
        return [s.strip() for s in self.GOOGLE_CALENDAR_SCOPES.split(",") if s.strip()]

    @property
    def stripe_configured(self) -> bool:
        return bool(self.STRIPE_SECRET_KEY and self.STRIPE_WEBHOOK_SECRET)

    @property
    def google_oauth_configured(self) -> bool:
        return bool(
            self.GOOGLE_CLIENT_ID
            and self.GOOGLE_CLIENT_SECRET
            and self.GOOGLE_OAUTH_REDIRECT_URI
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()

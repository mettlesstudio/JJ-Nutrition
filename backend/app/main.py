from collections import defaultdict
import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.logging import configure_logging

settings = get_settings()
configure_logging(settings.DEBUG)

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    docs_url="/docs" if settings.APP_ENV != "production" else None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Stripe-Signature", "X-Local-Worker-Secret"],
)

# Simple in-memory rate limiter for sensitive public endpoints
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


@app.middleware("http")
async def public_rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    if path.startswith(f"{settings.API_V1_PREFIX}/bookings/hold") or path.startswith(
        f"{settings.API_V1_PREFIX}/intake/"
    ):
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{path}"
        now = time.monotonic()
        window = 60.0
        _RATE_BUCKETS[key] = [t for t in _RATE_BUCKETS[key] if now - t < window]
        if len(_RATE_BUCKETS[key]) >= 30:
            return JSONResponse(
                status_code=429,
                content={"detail": {"code": "RATE_LIMITED", "message": "Too many requests. Please try again shortly."}},
            )
        _RATE_BUCKETS[key].append(now)
    return await call_next(request)


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok", "service": settings.APP_NAME}


app.include_router(api_v1_router, prefix=settings.API_V1_PREFIX)

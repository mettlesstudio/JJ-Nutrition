from fastapi import APIRouter

from app.api.v1 import admin, public, webhooks, workers

api_v1_router = APIRouter()
api_v1_router.include_router(public.router)
api_v1_router.include_router(webhooks.router)
api_v1_router.include_router(admin.router)
api_v1_router.include_router(workers.router)

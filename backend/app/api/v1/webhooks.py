from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.integrations.stripe_client import get_payment_provider
from app.services.payment_service import process_stripe_webhook
from app.workers.outbox_worker import process_outbox_tasks_for_booking

router = APIRouter(tags=["webhooks"])


@router.post("/payments/stripe/webhook")
async def stripe_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    stripe_signature: str = Header(default="", alias="Stripe-Signature"),
    db: Session = Depends(get_db),
):
    payload_bytes = await request.body()
    payment_provider = get_payment_provider()
    result = process_stripe_webhook(db, payload_bytes, stripe_signature, payment_provider)

    # When Google Cloud Tasks is not configured (e.g. local dev or single-instance hosting),
    # automatically execute this newly confirmed booking's outbox tasks right after returning 200.
    confirmed_booking_id = result.pop("confirmed_booking_id", None)
    if confirmed_booking_id:
        settings = get_settings()
        cloud_tasks_ready = bool(
            settings.GCP_PROJECT_ID
            and settings.CLOUD_TASKS_QUEUE
            and settings.CLOUD_TASKS_SERVICE_URL
        )
        if not cloud_tasks_ready:
            background_tasks.add_task(process_outbox_tasks_for_booking, confirmed_booking_id)

    return result

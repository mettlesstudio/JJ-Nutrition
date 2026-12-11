from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.integrations.stripe_client import get_payment_provider
from app.services.payment_service import process_stripe_webhook

router = APIRouter(tags=["webhooks"])


@router.post("/payments/stripe/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: str = Header(default="", alias="Stripe-Signature"),
    db: Session = Depends(get_db),
):
    payload_bytes = await request.body()
    payment_provider = get_payment_provider()
    return process_stripe_webhook(db, payload_bytes, stripe_signature, payment_provider)

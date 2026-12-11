from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Dict, Optional

import stripe

from app.core.config import get_settings
from app.core.exceptions import BookingDisabledError, ValidationAppError


@dataclass
class PaymentIntentResult:
    provider: str
    provider_payment_id: str
    client_secret: str
    status: str


@dataclass
class RefundResult:
    provider_refund_id: str
    status: str
    amount_cents: int


class PaymentProviderInterface(ABC):
    @abstractmethod
    def is_configured(self) -> bool:
        ...

    @abstractmethod
    def create_payment_intent(
        self,
        amount_cents: int,
        currency: str,
        idempotency_key: str,
        metadata: Dict[str, str],
    ) -> PaymentIntentResult:
        ...

    @abstractmethod
    def retrieve_payment_intent(self, provider_payment_id: str) -> Dict[str, Any]:
        ...

    @abstractmethod
    def cancel_payment_intent(self, provider_payment_id: str) -> Optional[str]:
        ...

    @abstractmethod
    def create_refund(
        self,
        provider_payment_id: str,
        amount_cents: int,
        reason: str,
        idempotency_key: str,
    ) -> RefundResult:
        ...

    @abstractmethod
    def verify_webhook_event(self, payload: bytes, sig_header: str) -> Dict[str, Any]:
        ...


class StripePaymentProvider(PaymentProviderInterface):
    def __init__(self) -> None:
        self.settings = get_settings()
        if self.settings.STRIPE_SECRET_KEY:
            stripe.api_key = self.settings.STRIPE_SECRET_KEY

    def is_configured(self) -> bool:
        return self.settings.stripe_configured

    def _ensure_configured(self) -> None:
        if not self.settings.STRIPE_SECRET_KEY:
            raise BookingDisabledError(
                "Payment provider is not configured. Please configure Stripe credentials."
            )
        stripe.api_key = self.settings.STRIPE_SECRET_KEY

    def create_payment_intent(
        self,
        amount_cents: int,
        currency: str,
        idempotency_key: str,
        metadata: Dict[str, str],
    ) -> PaymentIntentResult:
        self._ensure_configured()
        if currency.upper() != "AUD":
            raise ValidationAppError("Only AUD currency is supported.")

        intent = stripe.PaymentIntent.create(
            amount=amount_cents,
            currency=currency.lower(),
            automatic_payment_methods={"enabled": True},
            metadata=metadata,
            idempotency_key=idempotency_key,
        )
        return PaymentIntentResult(
            provider="stripe",
            provider_payment_id=intent["id"],
            client_secret=intent["client_secret"],
            status=intent["status"],
        )

    def retrieve_payment_intent(self, provider_payment_id: str) -> Dict[str, Any]:
        self._ensure_configured()
        intent = stripe.PaymentIntent.retrieve(provider_payment_id)
        return intent.to_dict() if hasattr(intent, "to_dict") else dict(intent)

    def cancel_payment_intent(self, provider_payment_id: str) -> Optional[str]:
        self._ensure_configured()
        intent = stripe.PaymentIntent.retrieve(provider_payment_id)
        status = intent.get("status")
        if status in {
            "requires_payment_method",
            "requires_capture",
            "requires_confirmation",
            "requires_action",
        }:
            cancelled = stripe.PaymentIntent.cancel(provider_payment_id)
            return cancelled.get("status")
        return status

    def create_refund(
        self,
        provider_payment_id: str,
        amount_cents: int,
        reason: str,
        idempotency_key: str,
    ) -> RefundResult:
        self._ensure_configured()
        refund = stripe.Refund.create(
            payment_intent=provider_payment_id,
            amount=amount_cents,
            reason="requested_by_customer",
            metadata={"admin_reason": reason[:250]},
            idempotency_key=idempotency_key,
        )
        return RefundResult(
            provider_refund_id=refund["id"],
            status=refund["status"],
            amount_cents=refund["amount"],
        )

    def verify_webhook_event(self, payload: bytes, sig_header: str) -> Dict[str, Any]:
        if not self.settings.STRIPE_WEBHOOK_SECRET:
            raise BookingDisabledError("Stripe webhook signing secret is not configured.")
        if not sig_header:
            raise ValidationAppError("Missing Stripe-Signature header.", code="INVALID_SIGNATURE")
        try:
            event = stripe.Webhook.construct_event(
                payload=payload,
                sig_header=sig_header,
                secret=self.settings.STRIPE_WEBHOOK_SECRET,
            )
            return event.to_dict() if hasattr(event, "to_dict") else dict(event)
        except stripe.SignatureVerificationError as exc:
            raise ValidationAppError("Invalid Stripe webhook signature.", code="INVALID_SIGNATURE") from exc
        except ValueError as exc:
            raise ValidationAppError("Invalid webhook payload.", code="INVALID_PAYLOAD") from exc


def get_payment_provider() -> PaymentProviderInterface:
    return StripePaymentProvider()

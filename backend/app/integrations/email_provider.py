from abc import ABC, abstractmethod
from email.message import EmailMessage
import smtplib

import httpx

from app.core.config import get_settings
from app.core.logging import logger


class EmailProvider(ABC):
    @abstractmethod
    def send_email(self, to_email: str, subject: str, text_body: str, html_body: str) -> None:
        ...


class LogEmailProvider(EmailProvider):
    def send_email(self, to_email: str, subject: str, text_body: str, html_body: str) -> None:
        # Never log PHI or message body contents; log only operational dispatch metadata
        logger.info("Email queued via log provider | subject=%s", subject)


class SmtpEmailProvider(EmailProvider):
    def send_email(self, to_email: str, subject: str, text_body: str, html_body: str) -> None:
        settings = get_settings()
        if not settings.SMTP_HOST:
            raise RuntimeError("SMTP_HOST is not configured.")
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM_ADDRESS}>"
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USERNAME:
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(msg)


class ResendEmailProvider(EmailProvider):
    def send_email(self, to_email: str, subject: str, text_body: str, html_body: str) -> None:
        settings = get_settings()
        if not settings.RESEND_API_KEY:
            raise RuntimeError("RESEND_API_KEY is not configured.")
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            json={
                "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM_ADDRESS}>",
                "to": [to_email],
                "subject": subject,
                "text": text_body,
                "html": html_body,
            },
            timeout=15.0,
        )
        resp.raise_for_status()


def get_email_provider() -> EmailProvider:
    provider = get_settings().EMAIL_PROVIDER.lower().strip()
    if provider == "smtp":
        return SmtpEmailProvider()
    if provider == "resend":
        return ResendEmailProvider()
    return LogEmailProvider()

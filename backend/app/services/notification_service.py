import html
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.integrations.cloud_tasks import dispatch_cloud_task
from app.integrations.email_provider import get_email_provider
from app.models.outbox import OutboxTask


def enqueue_outbox_task(db: Session, task_type: str, payload: dict) -> OutboxTask:
    task = OutboxTask(task_type=task_type, payload_json=payload)
    db.add(task)
    db.flush()
    dispatch_cloud_task(task.id)
    return task


def send_client_confirmation_email(
    to_email: str,
    booking_reference: str,
    consultation_name: str,
    local_time_label: str,
    timezone_name: str,
    intake_url: str,
    management_url: str,
    meet_url: str | None = None,
) -> None:
    provider = get_email_provider()
    meet_line = (
        f"Google Meet Link: {meet_url}\n"
        if meet_url
        else "Google Meet Link: Your video link will be emailed shortly once generated.\n"
    )
    mgmt_line = (
        f"Manage / Reschedule / Cancel Booking: {management_url}\n\n"
        if management_url
        else "To reschedule or request a cancellation, please reply to this email or use the link shown on your booking confirmation screen.\n\n"
    )
    text_body = (
        f"Thank you for booking with JJ Nutrition.\n\n"
        f"Booking Reference: {booking_reference}\n"
        f"Consultation: {consultation_name}\n"
        f"Scheduled Time: {local_time_label} ({timezone_name})\n"
        f"{meet_line}"
        f"Complete Your Health Questionnaire (valid for 7 days): {intake_url}\n"
        f"{mgmt_line}"
        f"FaceTime is also available on request for iPhone users.\n"
        f"Warm regards,\nPractitioner Selvi — JJ Nutrition\n"
    )
    esc_ref = html.escape(booking_reference)
    esc_name = html.escape(consultation_name)
    esc_time = html.escape(local_time_label)
    esc_tz = html.escape(timezone_name)
    esc_intake = html.escape(intake_url, quote=True)
    esc_meet = html.escape(meet_url, quote=True) if meet_url else ""
    mgmt_html = (
        f"<p><a href='{html.escape(management_url, quote=True)}'>Manage, Reschedule, or Request Cancellation</a></p>"
        if management_url
        else "<p>To reschedule or request a cancellation, please reply to this email or use the link shown on your booking confirmation screen.</p>"
    )
    html_body = (
        f"<p>Thank you for booking with <strong>JJ Nutrition</strong>.</p>"
        f"<p><strong>Booking Reference:</strong> {esc_ref}<br/>"
        f"<strong>Consultation:</strong> {esc_name}<br/>"
        f"<strong>Scheduled Time:</strong> {esc_time} ({esc_tz})</p>"
        f"<p>{f'<strong>Google Meet Link:</strong> <a href=\"{esc_meet}\">{esc_meet}</a>' if meet_url else 'Your Google Meet link will be sent shortly once generated.'}</p>"
        f"<p><a href='{esc_intake}'>Complete Your Secure Health Questionnaire</a></p>"
        f"{mgmt_html}"
        f"<p>FaceTime is also available on request for iPhone users.</p>"
    )
    provider.send_email(
        to_email=to_email,
        subject=f"JJ Nutrition Consultation Confirmed — {booking_reference}",
        text_body=text_body,
        html_body=html_body,
    )


def send_practitioner_notification_email(subject: str, summary_lines: list[str]) -> None:
    settings = get_settings()
    provider = get_email_provider()
    # Strictly non-PHI operational metadata only
    text_body = "\n".join(summary_lines)
    html_body = "<br/>".join(html.escape(line) for line in summary_lines)
    provider.send_email(
        to_email=settings.PRACTITIONER_NOTIFICATION_EMAIL,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )

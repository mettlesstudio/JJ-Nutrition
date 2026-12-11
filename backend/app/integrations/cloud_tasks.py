import json
from typing import Optional

from app.core.config import get_settings
from app.core.logging import logger


def dispatch_cloud_task(task_id: str, relative_path: str = "/api/v1/workers/process-outbox-task") -> Optional[str]:
    """Dispatches an outbox task to Google Cloud Tasks in production.
    In local development without Cloud Tasks configured, tasks remain in the DB outbox
    and are processed by the worker endpoint or explicit local runner."""
    settings = get_settings()
    if not (
        settings.GCP_PROJECT_ID
        and settings.CLOUD_TASKS_QUEUE
        and settings.CLOUD_TASKS_SERVICE_URL
    ):
        logger.info("Cloud Tasks not configured; outbox task %s queued in database.", task_id)
        return None

    try:
        from google.cloud import tasks_v2  # type: ignore

        client = tasks_v2.CloudTasksClient()
        parent = client.queue_path(
            settings.GCP_PROJECT_ID,
            settings.GCP_REGION,
            settings.CLOUD_TASKS_QUEUE,
        )
        url = f"{settings.CLOUD_TASKS_SERVICE_URL.rstrip('/')}{relative_path}"
        task = {
            "http_request": {
                "http_method": tasks_v2.HttpMethod.POST,
                "url": url,
                "headers": {"Content-Type": "application/json"},
                "body": json.dumps({"task_id": task_id}).encode("utf-8"),
                "oidc_token": {
                    "service_account_email": settings.CLOUD_TASKS_INVOKER_SA_EMAIL,
                    "audience": settings.WORKER_OIDC_AUDIENCE or settings.CLOUD_TASKS_SERVICE_URL,
                },
            }
        }
        response = client.create_task(request={"parent": parent, "task": task})
        return response.name
    except Exception as exc:
        logger.error("Failed to enqueue Cloud Task %s: %s", task_id, str(exc))
        return None

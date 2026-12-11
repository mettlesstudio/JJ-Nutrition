from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.dependencies import require_worker_auth
from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.integrations.stripe_client import get_payment_provider
from app.models.outbox import OutboxTask
from app.services.payment_service import reconcile_expired_holds
from app.workers.outbox_worker import (
    process_pending_outbox_tasks,
    process_single_outbox_task,
    refresh_google_calendar_busy_cache,
)

router = APIRouter(
    prefix="/workers",
    tags=["workers"],
    dependencies=[Depends(require_worker_auth)],
)


class ProcessTaskIn(BaseModel):
    task_id: str


@router.post("/process-outbox-task")
def run_single_outbox_task(payload: ProcessTaskIn, db: Session = Depends(get_db)):
    task = db.get(OutboxTask, payload.task_id)
    if not task:
        raise NotFoundError("Outbox task not found.")
    process_single_outbox_task(db, task)
    return {"task_id": task.id, "status": task.status.value}


@router.post("/process-pending-outbox")
def run_pending_outbox(db: Session = Depends(get_db)):
    processed = process_pending_outbox_tasks(db)
    return {"processed": processed}


@router.post("/reconcile-holds")
def run_reconcile_holds(db: Session = Depends(get_db)):
    reconciled = reconcile_expired_holds(db, get_payment_provider())
    return {"reconciled": reconciled}


@router.post("/sync-calendar-busy")
def run_sync_calendar_busy(db: Session = Depends(get_db)):
    count = refresh_google_calendar_busy_cache(db)
    return {"busy_intervals_cached": count}

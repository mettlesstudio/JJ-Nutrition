-- =============================================================================
-- Migration 0010: Atomic Idempotency Guard for Outbox Notification Tasks
-- Do NOT apply to production until approved.
--
-- Why required:
--   A SELECT-then-INSERT check in enqueueNotificationOnce has a TOCTOU race
--   under concurrent webhook deliveries or duplicate admin refund clicks.
--   This partial unique index guarantees at the database level that at most
--   one outbox task can exist for a given (task_type, notification_key).
-- =============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS ux_outbox_tasks_notification_key
  ON public.outbox_tasks (task_type, ((payload_json->>'notification_key')))
  WHERE (payload_json->>'notification_key') IS NOT NULL
    AND (payload_json->>'notification_key') <> '';

-- Align persisted states with packages/agent domain policies.
ALTER TABLE notices DROP CONSTRAINT notices_status_check;
ALTER TABLE notices ADD CONSTRAINT notices_status_check
  CHECK (status IN ('draft','pending_approval','approved','queued','published','rejected','cancelled','expired'));

ALTER TABLE verification_tasks
  ADD COLUMN review_decision text CHECK (review_decision IN ('confirmed','not_confirmed','conflicting','unable_to_check')),
  ADD COLUMN review_reason text;

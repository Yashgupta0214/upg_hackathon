UPDATE notification_preferences
SET hazard_types = array_append(hazard_types, 'weather'), updated_at = now()
WHERE NOT ('weather' = ANY(hazard_types));

ALTER TABLE notification_deliveries ADD COLUMN next_attempt_at timestamptz;
CREATE INDEX notification_delivery_due_idx
  ON notification_deliveries(channel, next_attempt_at, created_at)
  WHERE status='queued';

-- Owner remains the leading column so an incident filter never replaces authorization.
CREATE INDEX IF NOT EXISTS notifications_recipient_incident_time_idx
  ON notifications (recipient_id, incident_id, occurred_at DESC, incident_version DESC, event_id DESC);

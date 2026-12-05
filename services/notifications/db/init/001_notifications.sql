CREATE TABLE IF NOT EXISTS notifications (
  event_id UUID PRIMARY KEY,
  recipient_id UUID NOT NULL,
  incident_id UUID NOT NULL,
  incident_version INTEGER NOT NULL CHECK (incident_version > 0),
  event_type VARCHAR(64) NOT NULL,
  status VARCHAR(20) NOT NULL,
  message TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivery_count INTEGER NOT NULL DEFAULT 1,
  last_delivery_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_recipient_time_idx ON notifications (recipient_id, occurred_at DESC);

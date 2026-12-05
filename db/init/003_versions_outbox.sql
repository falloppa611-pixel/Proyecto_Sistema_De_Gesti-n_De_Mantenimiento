BEGIN;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0);

CREATE TABLE IF NOT EXISTS event_outbox (
  event_id UUID PRIMARY KEY,
  event_type VARCHAR(64) NOT NULL CHECK (event_type IN ('IncidenteCreado', 'EstadoIncidenteActualizado')),
  aggregate_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  aggregate_version INTEGER NOT NULL CHECK (aggregate_version > 0),
  schema_version SMALLINT NOT NULL CHECK (schema_version = 1),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  publish_attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  UNIQUE (aggregate_id, aggregate_version)
);

CREATE INDEX IF NOT EXISTS event_outbox_pending_idx
  ON event_outbox (created_at, event_id) WHERE published_at IS NULL;
COMMIT;

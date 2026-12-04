-- SGM - Sistema de Gestión de Mantenimiento
-- Esquema inicial y datos semilla para el prototipo del Criterio 2 (semana 5).
-- Este archivo se ejecuta automáticamente cuando el volumen de PostgreSQL
-- se inicializa por primera vez (docker compose up -d db).

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  institutional_code VARCHAR(40) UNIQUE NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('estudiante', 'docente', 'personal', 'tecnico', 'admin')),
  specialty VARCHAR(80),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  subcategory VARCHAR(120) NOT NULL,
  specialty VARCHAR(80) NOT NULL,
  default_priority VARCHAR(10) NOT NULL CHECK (default_priority IN ('baja', 'media', 'alta', 'critica')),
  UNIQUE (name, subcategory)
);

CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY,
  reporter_id UUID NOT NULL REFERENCES users(id),
  location VARCHAR(160) NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  severity VARCHAR(10) NOT NULL CHECK (severity IN ('baja', 'media', 'alta', 'critica')),
  priority VARCHAR(10) NOT NULL CHECK (priority IN ('baja', 'media', 'alta', 'critica')),
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (
    status IN ('Asignado', 'En espera', 'En proceso', 'Pausado', 'Terminado', 'Cancelado')
  ),
  assigned_specialist_id UUID REFERENCES users(id),
  notification_message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incident_history (
  id SERIAL PRIMARY KEY,
  incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  changed_by UUID NOT NULL REFERENCES users(id),
  previous_status VARCHAR(20) NOT NULL,
  new_status VARCHAR(20) NOT NULL,
  justification TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_specialty_available
  ON users (specialty, is_available)
  WHERE role = 'tecnico';

CREATE INDEX IF NOT EXISTS idx_incidents_assigned_specialist
  ON incidents (assigned_specialist_id);

CREATE INDEX IF NOT EXISTS idx_incidents_category
  ON incidents (category_id);

CREATE INDEX IF NOT EXISTS idx_incident_history_incident
  ON incident_history (incident_id, changed_at);

-- Usuarios institucionales simulados (R-04).
-- Se incluyen dos técnicos disponibles y uno no disponible para probar
-- el estado "En espera" (QA-02).
INSERT INTO users (id, institutional_code, full_name, role, specialty, is_available)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'EST-001', 'Ana Torres', 'estudiante', NULL, TRUE),
  ('22222222-2222-4222-8222-222222222222', 'DOC-001', 'Carlos Mendoza', 'docente', NULL, TRUE),
  ('33333333-3333-4333-8333-333333333333', 'PER-001', 'María López', 'personal', NULL, TRUE),
  ('44444444-4444-4444-8444-444444444444', 'TEC-ELEC-01', 'Jorge Ramírez', 'tecnico', 'electricidad', TRUE),
  ('55555555-5555-4555-8555-555555555555', 'TEC-CLIM-01', 'Lucía Vega', 'tecnico', 'climatizacion', TRUE),
  ('66666666-6666-4666-8666-666666666666', 'TEC-HIG-01', 'Pedro Salas', 'tecnico', 'higiene', FALSE),
  ('77777777-7777-4777-8777-777777777777', 'ADM-001', 'Administrador SGM', 'admin', NULL, TRUE)
ON CONFLICT (institutional_code) DO NOTHING;

-- Catálogo configurable de categorías, subcategorías y especialidades (QA-04).
INSERT INTO categories (name, subcategory, specialty, default_priority)
VALUES
  ('Electricidad', 'Iluminación', 'electricidad', 'alta'),
  ('Electricidad', 'Tomas y cableado', 'electricidad', 'alta'),
  ('Climatización', 'Aire acondicionado', 'climatizacion', 'media'),
  ('Climatización', 'Ventilación', 'climatizacion', 'media'),
  ('Higiene', 'Baños y limpieza', 'higiene', 'baja'),
  ('Higiene', 'Aulas y áreas comunes', 'higiene', 'baja'),
  ('Infraestructura', 'Paredes y techos', 'infraestructura', 'media'),
  ('Infraestructura', 'Mobiliario', 'infraestructura', 'baja')
ON CONFLICT (name, subcategory) DO NOTHING;

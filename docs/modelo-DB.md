# Modelo de la Base de Datos — SGM

El esquema se define en `db/init/001_create_sgm.sql` y se ejecuta automáticamente la primera vez que se inicializa el volumen de PostgreSQL.

## Tablas

### `users`

Almacena a los reportantes institucionales, técnicos y administradores.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | Identificador interno. Los usuarios semilla usan UUID fijos. |
| `institutional_code` | `VARCHAR(40)` | `UNIQUE NOT NULL` | Código institucional (ej. `EST-001`, `TEC-ELEC-01`). |
| `full_name` | `VARCHAR(160)` | `NOT NULL` | Nombre completo del usuario. |
| `role` | `VARCHAR(20)` | `NOT NULL`, `CHECK` | `estudiante`, `docente`, `personal`, `tecnico`, `admin`. |
| `specialty` | `VARCHAR(80)` | `NULL` | Especialidad del técnico. |
| `is_available` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Disponibilidad para recibir asignaciones (`CU-03`). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Fecha de alta. |

### `categories`

Catálogo configurable de categorías, subcategorías y especialidades.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador de la categoría. |
| `name` | `VARCHAR(120)` | `NOT NULL` | Categoría principal (ej. `Electricidad`). |
| `subcategory` | `VARCHAR(120)` | `NOT NULL` | Subcategoría (ej. `Iluminación`). |
| `specialty` | `VARCHAR(80)` | `NOT NULL` | Especialidad requerida para atenderla. |
| `default_priority` | `VARCHAR(10)` | `NOT NULL`, `CHECK` | `baja`, `media`, `alta`, `critica`. |

Restricción adicional: `UNIQUE (name, subcategory)`.

### `incidents`

Registro de los reportes.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | Identificador del incidente; lo genera la aplicación con `randomUUID()`. |
| `reporter_id` | `UUID` | `NOT NULL`, FK → `users(id)` | Usuario institucional que originó el reporte. |
| `location` | `VARCHAR(160)` | `NOT NULL` | Ubicación física exacta. |
| `category_id` | `INTEGER` | `NOT NULL`, FK → `categories(id)` | Categoría seleccionada del catálogo. |
| `severity` | `VARCHAR(10)` | `NOT NULL`, `CHECK` | Gravedad reportada. |
| `priority` | `VARCHAR(10)` | `NOT NULL`, `CHECK` | Prioridad final calculada. |
| `description` | `TEXT` | `NOT NULL` | Detalle descriptivo de la incidencia. |
| `status` | `VARCHAR(20)` | `NOT NULL`, `CHECK` | Estado actual del incidente. |
| `assigned_specialist_id` | `UUID` | `NULL`, FK → `users(id)` | Técnico asignado; `NULL` cuando el estado es `En espera`. |
| `notification_message` | `TEXT` | `NOT NULL` | Notificación interna (`R-05`). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Marca de la última actualización. |

Estados permitidos en `status`: `Asignado`, `En espera`, `En proceso`, `Pausado`, `Terminado`, `Cancelado`.

### `incident_history`

Historial de cada cambio de estado.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador del evento de auditoría. |
| `incident_id` | `UUID` | `NOT NULL`, FK → `incidents(id)` `ON DELETE CASCADE` | Incidente asociado al cambio. |
| `changed_by` | `UUID` | `NOT NULL`, FK → `users(id)` | Técnico que ejecutó la transición. |
| `previous_status` | `VARCHAR(20)` | `NOT NULL` | Estado anterior. |
| `new_status` | `VARCHAR(20)` | `NOT NULL` | Estado nuevo. |
| `justification` | `TEXT` | `NULL` | Obligatoria cuando el estado es `Pausado` o `Cancelado`. |
| `changed_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Fecha y hora exactas del cambio. |

## Relaciones

- `incidents.reporter_id` → `users.id`
- `incidents.category_id` → `categories.id`
- `incidents.assigned_specialist_id` → `users.id`
- `incident_history.incident_id` → `incidents.id`
- `incident_history.changed_by` → `users.id`

## Índices

| Índice | Tabla | Columnas | Uso |
|---|---|---|---|
| `idx_users_specialty_available` | `users` | `(specialty, is_available)` con `WHERE role = 'tecnico'` | Búsqueda de técnicos disponibles. |
| `idx_incidents_assigned_specialist` | `incidents` | `(assigned_specialist_id)` | Filtro por técnico asignado. |
| `idx_incidents_category` | `incidents` | `(category_id)` | Filtro por categoría. |
| `idx_incident_history_incident` | `incident_history` | `(incident_id, changed_at)` | Historial ordenado por fecha. |

# Modelo de Datos Relacional — SGM

El esquema de persistencia está implementado en **PostgreSQL 16** mediante el script de inicialización `db/init/001_create_sgm.sql` y consta de cuatro tablas normalizadas con integridad referencial estricta.

## 1. Diagrama Entidad-Relación (Resumen)

users (1) ────────< (N) incidents (N) >──────── (1) categories
│                       │
│ (changed_by)          │ (1)
▼                       ▼
incident_history (N) >────┘

## 2. Diccionario de Tablas

### Tabla `users`
Almacena tanto a los reportantes institucionales como a los especialistas técnicos y administradores.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador interno autoincremental. |
| `institutional_code` | `VARCHAR(30)` | `UNIQUE NOT NULL` | Código único institucional (ej. `EST-001`, `TEC-ELEC-01`). |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | Nombre completo del usuario. |
| `role` | `VARCHAR(20)` | `CHECK (...) NOT NULL` | Valores permitidos: `estudiante`, `docente`, `personal`, `tecnico`, `admin`. |
| `specialty` | `VARCHAR(60)` | `NULL` | Área técnica asignada (solo aplicable cuando `role = 'tecnico'`). |
| `is_available` | `BOOLEAN` | `DEFAULT TRUE` | Indica disponibilidad operativa para recibir nuevas asignaciones (`CU-03`). |

### Tabla `categories`
Catálogo maestro de tipos de falla y su prioridad base institucional.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador único de la categoría. |
| `name` | `VARCHAR(100)` | `UNIQUE NOT NULL` | Descripción corta de la categoría de mantenimiento. |
| `specialty` | `VARCHAR(60)` | `NOT NULL` | Especialidad técnica requerida para atenderla. |
| `default_priority` | `VARCHAR(20)` | `CHECK (...) NOT NULL` | Nivel mínimo de atención: `baja`, `media`, `alta`, `critica`. |

### Tabla `incidents`
Registro transaccional de los reportes de mantenimiento generados en el campus.

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Número único de ticket del incidente. |
| `reporter_id` | `INTEGER` | `FK -> users(id)` | Usuario institucional que originó el reporte. |
| `category_id` | `INTEGER` | `FK -> categories(id)` | Categoría seleccionada del catálogo. |
| `assigned_specialist_id` | `INTEGER` | `FK -> users(id) NULL` | Técnico asignado (`NULL` cuando el estado es `En espera`). |
| `location` | `VARCHAR(150)` | `NOT NULL` | Ubicación física exacta dentro de la institución. |
| `description` | `TEXT` | `NOT NULL` | Detalle descriptivo de la incidencia reportada. |
| `priority` | `VARCHAR(20)` | `CHECK (...) NOT NULL` | Prioridad final calculada (`MAX(gravedad_reportada, prioridad_categoria)`). |
| `status` | `VARCHAR(20)` | `CHECK (...) NOT NULL` | Estado actual: `Asignado`, `En espera`, `En proceso`, `Pausado`, `Terminado`, `Cancelado`. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo de creación del reporte. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo de la última actualización de estado. |

### Tabla `incident_history`
Bitácora inmutable de auditoría para cada cambio de estado (`CU-04`).

| Columna | Tipo PostgreSQL | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador del evento de auditoría. |
| `incident_id` | `INTEGER` | `FK -> incidents(id)` | Incidente asociado al cambio de estado. |
| `previous_status` | `VARCHAR(20)` | `NOT NULL` | Estado anterior a la transición. |
| `new_status` | `VARCHAR(20)` | `NOT NULL` | Nuevo estado aplicado al incidente. |
| `justification` | `TEXT` | `NULL` | Motivo obligatorio cuando `new_status` es `Pausado` o `Cancelado`. |
| `changed_by` | `INTEGER` | `FK -> users(id)` | Identificador del especialista que ejecutó la transición. |
| `changed_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo exacta del cambio registrado. |
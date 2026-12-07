# SGM — Sistema de Gestión de Mantenimiento

Monolito en capas para gestionar reportes de fallas de infraestructura y equipos dentro de una institución educativa. El sistema valida usuarios institucionales, registra incidentes, calcula su prioridad, asigna automáticamente un técnico disponible y permite actualizar el estado con historial auditable.

Proyecto del **Criterio 2 del RdA 1 — Semana 5** de Arquitectura de Software.

## Qué incluye esta versión

- **CU-01:** validación de usuarios institucionales con base de datos simulada.
- **CU-02:** creación de reportes con ubicación, categoría, gravedad y descripción.
- **CU-03:** clasificación, cálculo de prioridad y asignación automática de técnicos; estado `En espera` cuando no hay disponibilidad.
- **CU-04:** actualización de estado por parte del técnico asignado, con justificación obligatoria para `Pausado` y `Cancelado`.
- Historial auditable de cambios de estado con fecha, hora y usuario.
- Contrato **OpenAPI 3.0.3** publicado en `docs/openapi.yaml` y servido en `GET /openapi.yaml`.
- Pruebas automatizadas con **Vitest**: dominio, servicios de aplicación, repositorios y flujos HTTP.
- Bitácora de incrementos y trazabilidad con los drivers del proyecto.

## Arquitectura

```text
Cliente HTTP / Postman
        │
        ▼
src/presentation/   Rutas, controladores y traducción de errores a HTTP
        │
        ▼
src/application/    Casos de uso CU-01 a CU-04 y validaciones de aplicación
        │
        ▼
src/domain/         Entidades, reglas puras, errores y contratos de repositorio
        ▲
        │
src/persistence/    Repositorios PostgreSQL con SQL parametrizado
        │
        ▼
PostgreSQL (Docker)
```

Las dependencias son descendentes: presentación → aplicación → dominio. La persistencia implementa las interfaces de repositorio definidas en el dominio. `src/app.ts` es el punto de composición que conecta las implementaciones concretas.

| Capa | Responsabilidad | No debe contener |
|---|---|---|
| `presentation` | Recibir HTTP, llamar a aplicación y responder códigos/JSON. | Reglas de negocio ni SQL. |
| `application` | Orquestar casos de uso, validar entrada y aplicar reglas de aplicación. | Express ni consultas SQL. |
| `domain` | Entidades, enums, errores y reglas puras. | Express, `pg` ni detalles de infraestructura. |
| `persistence` | Consultas SQL parametrizadas y mapeo de filas. | Reglas de negocio. |

## Stack

- Node.js 24 o superior
- TypeScript
- Express 5
- PostgreSQL 16 (`pg`)
- OpenAPI 3.0.3
- Vitest
- Docker Compose

## Requisitos

- Node.js 24+ y npm.
- Docker Desktop con Docker Compose.
- Git, si se trabajará con el repositorio del equipo.

## Puesta en marcha

Desde la raíz del repositorio:

```powershell
Copy-Item .env.example .env
npm ci
docker compose up -d db
npm run dev
```

La API queda disponible en `http://localhost:3000`.

### Si ya existía una base de datos de la plantilla anterior

El script `db/init/001_create_sgm.sql` solo se ejecuta cuando el volumen de PostgreSQL está vacío. Si antes se probó la plantilla de reservas, hay que reiniciar el volumen:

```powershell
docker compose down -v
docker compose up -d db
```

> `docker compose down -v` elimina los datos locales del contenedor. Es seguro en este prototipo, pero no debe usarse si ya hay información que se quiera conservar.

### Variables de entorno

`.env.example` contiene valores locales de demostración:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=arquitectura
DB_USER=postgres
DB_PASSWORD=postgres
```

`.env` está excluido de Git. No agregues contraseñas reales, tokens ni datos personales reales al repositorio.

## Comandos

| Comando | Descripción |
|---|---|
| `npm run dev` | Inicia la API con `tsx` y recarga en desarrollo. |
| `npm run build` | Compila TypeScript en `dist/`. |
| `npm start` | Ejecuta la versión compilada (`dist/src/server.js`). |
| `npm test` | Ejecuta todas las pruebas con Vitest. |
| `npm run test:watch` | Ejecuta Vitest en modo interactivo. |

Comprobación rápida:

```powershell
Invoke-RestMethod http://localhost:3000/health
# { status = ok }
```

## Endpoints

| Método | Ruta | Caso de uso / driver | Respuestas principales |
|---|---|---|---|
| `GET` | `/health` | Disponibilidad básica | `200` |
| `GET` | `/openapi.yaml` | Contrato de API | `200`, `500` |
| `POST` | `/api/auth/validate` | CU-01, R-02, R-04 | `200`, `400`, `401`, `404`, `500` |
| `GET` | `/api/catalog` | QA-04 | `200`, `500` |
| `POST` | `/api/incidents` | CU-02, CU-03, R-01, R-05, QA-01, QA-02 | `201`, `400`, `404`, `500` |
| `GET` | `/api/incidents` | R-03 | `200`, `403`, `404`, `500` |
| `PATCH` | `/api/incidents/:id/status` | CU-04, R-03, QA-03 | `200`, `400`, `403`, `404`, `500` |
| `GET` | `/api/incidents/:id/history` | QA-03 | `200`, `400`, `404`, `500` |

El contrato completo, con esquemas y ejemplos, está en [`docs/openapi.yaml`](docs/openapi.yaml). También puedes importarlo en Swagger Editor o abrirlo desde `http://localhost:3000/openapi.yaml`.

## Datos semilla

### Usuarios

| Código | Nombre | Rol | Especialidad | Disponible |
|---|---|---|---|---|
| `EST-001` | Ana Torres | estudiante | — | — |
| `DOC-001` | Carlos Mendoza | docente | — | — |
| `PER-001` | María López | personal | — | — |
| `TEC-ELEC-01` | Jorge Ramírez | técnico | electricidad | Sí |
| `TEC-CLIM-01` | Lucía Vega | técnico | climatizacion | Sí |
| `TEC-HIG-01` | Pedro Salas | técnico | higiene | No |
| `ADM-001` | Administrador SGM | admin | — | — |

### Catálogo de categorías

| Categoría | Subcategoría | Especialidad | Prioridad por defecto |
|---|---|---|---|
| Electricidad | Iluminación | electricidad | alta |
| Electricidad | Tomas y cableado | electricidad | alta |
| Climatización | Aire acondicionado | climatizacion | media |
| Climatización | Ventilación | climatizacion | media |
| Higiene | Baños y limpieza | higiene | baja |
| Higiene | Aulas y áreas comunes | higiene | baja |
| Infraestructura | Paredes y techos | infraestructura | media |
| Infraestructura | Mobiliario | infraestructura | baja |

La prioridad final se calcula como el mayor valor entre la gravedad reportada y la prioridad por defecto de la categoría.

## Pruebas manuales con Postman

La colección [`docs/postman/SGM.postman_collection.json`](docs/postman/SGM.postman_collection.json) reproduce los flujos CU-01 a CU-04 sin escribir comandos. Está pensada para ejecutarse en orden.

### 1. Importar la colección

1. Abre Postman y pulsa **Import**.
2. Selecciona el archivo `docs/postman/SGM.postman_collection.json`.
3. Comprueba que aparece la colección **SGM - Sistema de Gestión de Mantenimiento**.

### 2. Configurar la URL

La colección usa la variable `baseUrl`, inicializada en `http://localhost:3000`. Si cambiaste `PORT` en `.env`, actualízala:

1. Selecciona la colección en la barra lateral.
2. Abre la pestaña **Variables**.
3. Cambia el valor de `baseUrl` por el puerto que uses.

### 3. Ejecutar las peticiones en orden

| # | Petición | Qué demuestra |
|---|---|---|
| 01 | Health | La API está en línea. |
| 02 | Validar estudiante | CU-01 con `EST-001`. |
| 03 | Validar docente | CU-01 con `DOC-001`. |
| 04 | Catálogo | QA-04: categorías y especialidades configurables. |
| 05 | Crear incidente de electricidad | CU-02/CU-03: queda `Asignado` a `TEC-ELEC-01`. |
| 06 | Crear incidente de higiene | QA-02: queda `En espera` porque `TEC-HIG-01` no está disponible. |
| 07 | Listar incidentes | Listado general. |
| 08 | Listar incidentes de TEC-ELEC-01 | R-03: filtro por especialidad y asignación. |
| 09 | Pasar incidente a En proceso | CU-04. |
| 10 | Pausar incidente con justificación | Justificación obligatoria para `Pausado`. |
| 11 | Consultar historial | QA-03: auditoría de los cambios de estado. |
| 12 | Contrato OpenAPI | `GET /openapi.yaml`. |

La petición **05** guarda automáticamente el `id` del incidente creado en la variable de colección `incidentId`, que usan las peticiones **09**, **10** y **11**. Por eso conviene ejecutarlas en orden la primera vez.

### 4. Ejecutar toda la colección de una vez

1. Pulsa los tres puntos junto al nombre de la colección y elige **Run collection**.
2. Deja todas las peticiones seleccionadas y pulsa **Run**.
3. Revisa la pestaña **Test Results**: la petición 05 valida el código `201` y que el estado sea `Asignado`.

### 5. Mantener la colección alineada con el contrato

Si cambia `docs/openapi.yaml`, puedes importar el contrato directamente en Postman (**Import → File**) o generar una colección nueva desde `http://localhost:3000/openapi.yaml`. La colección incluida sigue siendo la referencia de los flujos manuales.

## Pruebas manuales con PowerShell

### 1. Validar un usuario institucional

```powershell
$body = @{
  institutionalCode = "EST-001"
  role = "estudiante"
} | ConvertTo-Json

Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/api/auth/validate `
  -ContentType "application/json" `
  -Body $body
```

### 2. Consultar el catálogo

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/catalog
```

### 3. Crear un reporte que se asigna automáticamente

```powershell
$body = @{
  reporterCode = "EST-001"
  location = "Aula 204"
  categoryId = 1
  severity = "media"
  description = "Las luces del aula no encienden."
} | ConvertTo-Json

$response = Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/api/incidents `
  -ContentType "application/json" `
  -Body $body

$response
$incidentId = $response.data.id
```

La respuesta debe tener `status = "Asignado"`, `assignedSpecialistCode = "TEC-ELEC-01"` y una `notificationMessage` interna.

### 4. Crear un reporte que queda En espera

```powershell
$body = @{
  reporterCode = "EST-001"
  location = "Baño del bloque B"
  categoryId = 5
  severity = "media"
  description = "No hay papel higiénico ni jabón."
} | ConvertTo-Json

Invoke-RestMethod -Method Post `
  -Uri http://localhost:3000/api/incidents `
  -ContentType "application/json" `
  -Body $body
```

Como `TEC-HIG-01` no está disponible, el incidente queda `En espera` y sin especialista asignado.

### 5. Listar y filtrar incidentes

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/incidents
Invoke-RestMethod -Uri "http://localhost:3000/api/incidents?specialistCode=TEC-ELEC-01"
```

### 6. Actualizar el estado

```powershell
$body = @{
  specialistCode = "TEC-ELEC-01"
  status = "En proceso"
} | ConvertTo-Json

Invoke-RestMethod -Method Patch `
  -Uri "http://localhost:3000/api/incidents/$incidentId/status" `
  -ContentType "application/json" `
  -Body $body
```

Para pausar o cancelar se exige `justification`:

```powershell
$body = @{
  specialistCode = "TEC-ELEC-01"
  status = "Pausado"
  justification = "Falta un repuesto para completar la reparación."
} | ConvertTo-Json

Invoke-RestMethod -Method Patch `
  -Uri "http://localhost:3000/api/incidents/$incidentId/status" `
  -ContentType "application/json" `
  -Body $body
```

Un técnico de otra especialidad, o que no sea el asignado, recibe `403 Forbidden`.

### 7. Consultar el historial

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/incidents/$incidentId/history"
```

También puedes hacer estas mismas pruebas con Postman siguiendo la sección [Pruebas manuales con Postman](#pruebas-manuales-con-postman).

## Pruebas automatizadas

```powershell
npm test
npm run build
```

Las pruebas se organizan por nivel:

| Nivel | Archivos | Qué comprueba |
|---|---|---|
| Dominio | `tests/domain/` | Cálculo de prioridad, justificación, transiciones y enums. |
| Aplicación | `tests/application/` | CU-01 a CU-04, éxitos y errores, sin Express ni PostgreSQL real. |
| Persistencia | `tests/persistence/` | SQL parametrizado y mapeo de filas con `Pool` simulado. |
| HTTP | `tests/SgmApi.test.ts` | Flujos completos, códigos `200`, `201`, `400`, `401`, `403`, `404` y publicación de `/openapi.yaml`. |

Las pruebas HTTP usan repositorios en memoria para ejecutarse sin Docker. La comprobación con PostgreSQL real se realiza con los ejemplos de PowerShell o la colección Postman.

## Reglas y trazabilidad

| Driver | Implementación | Evidencia |
|---|---|---|
| R-01: respuesta < 3 s | Flujo síncrono con pocas consultas; sin servicios externos. | Pruebas HTTP funcionales; medición de carga pendiente. |
| R-02: solo usuarios validados reportan | `ValidateUserService` y verificación del reportante en `CreateIncidentService`. | `tests/application/ValidateUserService.test.ts`, `CreateIncidentService.test.ts`. |
| R-03: técnico solo ve/actualiza su especialidad | Filtro en `ListIncidentsService` y control de permisos en `UpdateIncidentStatusService`. | Pruebas de aplicación y HTTP con `403`. |
| R-04: base de datos simulada | Datos semilla en `db/init/001_create_sgm.sql`. | Usuarios `EST-001`, `DOC-001`, técnicos y admin. |
| R-05: notificaciones internas | `notificationMessage` dentro de la respuesta JSON. | `POST /api/incidents`. |
| R-06: opciones suficientes para clasificar | Catálogo de categorías/subcategorías y cálculo de prioridad. | `GET /api/catalog`, `calculatePriority`. |
| R-07: técnicos actualizan estados | `PATCH /api/incidents/:id/status` e historial. | `UpdateIncidentStatusService`, `incident_history`. |
| QA-01: rendimiento | Flujo de creación y asignación en una sola operación. | Prueba funcional; prueba de carga de 40 usuarios pendiente. |
| QA-02: disponibilidad | Estado `En espera` cuando no hay técnico disponible. | `TEC-HIG-01` con `is_available = false`. |
| QA-03: seguridad y auditoría | `403` para técnicos ajenos y registro en `incident_history`. | Pruebas de `403` e historial. |
| QA-04: modificabilidad del catálogo | Categorías y especialidades en base de datos. | `GET /api/catalog`, tabla `categories`. |
| QA-05: usabilidad | Contrato claro y validaciones con mensajes descriptivos. | `docs/openapi.yaml`; prueba con usuarios pendiente. |

## Estructura del proyecto

```text
SGM/
├─ src/
│  ├─ domain/          Entidades, reglas, errores y contratos de repositorio
│  ├─ application/     Servicios de casos de uso y validaciones
│  ├─ persistence/     Repositorios PostgreSQL
│  ├─ presentation/    Rutas, controladores y manejo de errores HTTP
│  ├─ app.ts           Composición de dependencias y rutas
│  └─ server.ts        Arranque del servidor y pool de PostgreSQL
├─ tests/
│  ├─ domain/
│  ├─ application/
│  ├─ persistence/
│  ├─ helpers/         Repositorios en memoria para pruebas HTTP
│  └─ SgmApi.test.ts
├─ db/init/001_create_sgm.sql
├─ docs/
│  ├─ openapi.yaml
│  ├─ bitacora.md
│  ├─ contexto.md
│  ├─ semana-5.md
│  ├─ github.md
│  └─ postman/SGM.postman_collection.json
├─ compose.yaml
├─ package.json
└─ tsconfig.json
```

## Documentación adicional

- [`docs/contexto.md`](docs/contexto.md): problema, interesados, alcance y restricciones.
- [`docs/semana-5.md`](docs/semana-5.md): recorrido de implementación y estrategia de pruebas.
- [`docs/bitacora.md`](docs/bitacora.md): incrementos, drivers, archivos y pendientes.
- [`docs/openapi.yaml`](docs/openapi.yaml): contrato de la API.
- [`docs/github.md`](docs/github.md): publicación y trabajo con el repositorio.

## Solución de problemas

| Problema | Causa probable | Solución |
|---|---|---|
| `ECONNREFUSED` al iniciar la API | PostgreSQL no está levantado. | `docker compose up -d db` y revisar `docker compose ps`. |
| Las tablas del SGM no aparecen | El volumen conserva la base anterior. | `docker compose down -v` y `docker compose up -d db`. |
| Puerto 3000 ocupado | Otro proceso usa el puerto. | Cambiar `PORT` en `.env`. |
| Puerto 5432 ocupado por el contenedor anterior | La plantilla de reservas dejó `arquitectura-semana5-db` en ejecución. | `docker rm -f arquitectura-semana5-db` y luego `docker compose up -d db`. |
| `npm ci` falla | `package-lock.json` desactualizado. | Ejecutar `npm install` y volver a `npm ci`. |
| `403` al actualizar un incidente | El técnico no es el asignado o no coincide la especialidad. | Usar el `assignedSpecialistCode` que devolvió la creación. |

## Equipo

- Emily Estefanía Buñay Pérez
- Patricio Alexander Vélez Rodríguez
- Luis Alfredo Marcillo Cedeño

Docente: Jorge Francois Fernández Rivadeneira.

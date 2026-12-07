# Bitácora del proyecto — SGM

## Datos del equipo

- **Proyecto:** Sistema de Gestión de Mantenimiento (SGM).
- **Asignatura:** Arquitectura de Software — Paralelo A.
- **Integrantes:** Emily Estefanía Buñay Pérez, Patricio Alexander Vélez Rodríguez, Luis Alfredo Marcillo Cedeño.
- **Docente:** Jorge Francois Fernández Rivadeneira.
- **Repositorio:** https://github.com/falloppa611-pixel/Proyecto_Sistema_De_Gesti-n_De_Mantenimiento.git

---

## Criterio 1 — Contexto, drivers y escenarios de calidad

### Parte 1 — Identificación del contexto y drivers iniciales
- **Fecha:** 15-11-2026
- **Integrantes presentes:** Emily Buñay, Patricio Vélez, Luis Marcillo.
- **Actividad realizada:** Definición del problema, alcance del prototipo, restricciones (`R-01` a `R-07`) y casos de uso primarios (`CU-01` a `CU-04`).
- **Decisiones tomadas:**
  - Usar una base de datos simulada para validar usuarios institucionales (**R-04**).
  - Mostrar notificaciones solo dentro de la respuesta del sistema, sin envío de correos ni SMS (**R-05**).
  - Exigir respuesta menor a 3 segundos al registrar y asignar un reporte (**R-01**).
- **Dudas pendientes en esa etapa:** Validar con el personal de mantenimiento (`F-04`) el catálogo real de fallas, prioridades y manejo de casos sin técnico disponible.

### Parte 2 — Escenarios de calidad, árbol de utilidad y priorización
- **Fecha:** 22-11-2026
- **Integrantes presentes:** Emily Buñay, Patricio Vélez, Luis Marcillo.
- **Actividad realizada:** Se completó la consulta al personal de la institución (`F-04`), se construyó el árbol de utilidad y se especificaron los 5 escenarios de calidad (`QA-01` a `QA-05`).
- **Decisiones tomadas:**
  - Priorizar **Seguridad (`QA-03`)** y **Rendimiento (`QA-01`)** como críticos.
  - Exigir registro de fecha/hora en cada cambio de estado y justificación obligatoria al pausar o cancelar un incidente (**CU-04**).
  - Mantener el catálogo de categorías separado del código de asignación para poder ampliarlo sin reprogramar (**QA-04**).

---

## Semana 5 (Criterio 2) — Implementación del monolito en capas, OpenAPI y pruebas

### Resumen de estado actual

| Elemento | Estado |
|---|---|
| CU-01 Validar usuario institucional | Implementado y probado |
| CU-02 Crear y enviar reporte | Implementado y probado |
| CU-03 Asignar especialista automáticamente | Implementado y probado |
| CU-04 Actualizar estado del incidente | Implementado y probado |
| Contrato OpenAPI 3.0.3 (`docs/openapi.yaml`) | Implementado y publicado en `/openapi.yaml` |
| Pruebas automatizadas (Vitest) | 64 pruebas en 11 archivos pasando |
| Compilación TypeScript (`npm run build`) | Sin errores |

### Incremento 1 — Base de datos y capa de dominio
- **Fecha:** 04-12-2026
- **Drivers atendidos:** `R-04`, `QA-04`, `CU-01` a `CU-04`.
- **Cambios realizados:**
  - Se reemplazó el esquema de reservas por las tablas `users`, `categories`, `incidents` e `incident_history` en `db/init/001_create_sgm.sql` con datos semilla.
  - Se definieron las entidades, errores de dominio y reglas puras en `src/domain/` (`user.ts`, `category.ts`, `incident.ts`, `errors.ts`, `repositories.ts`).
- **Pruebas ejecutadas:** `npm run build` y `tests/domain/incident.test.ts` (5 pruebas).
- **Resultado:** Modelo de dominio y base de datos listos sin dependencias hacia Express o PostgreSQL.

### Incremento 2 — CU-01: Validación de usuario institucional
- **Fecha:** 04-12-2026
- **Drivers atendidos:** `CU-01`, `R-02`, `R-04`.
- **Cambios realizados:** Se implementaron `ValidateUserService`, `PostgresUserRepository`, `AuthController` y `authRoutes` para exponer `POST /api/auth/validate` (`200` si coincide código y rol, `401` si el rol no coincide, `404` si no existe).
- **Pruebas ejecutadas:** `tests/application/ValidateUserService.test.ts` (5 pruebas) y pruebas HTTP en `tests/SgmApi.test.ts`.
- **Resultado:** Flujo operativo y documentado en OpenAPI.

### Incremento 3 — CU-02 y CU-03: Creación de reportes y asignación automática
- **Fecha:** 04-12-2026
- **Drivers atendidos:** `CU-02`, `CU-03`, `R-01`, `R-05`, `QA-01`, `QA-02`, `QA-04`.
- **Cambios realizados:**
  - Se implementaron `CreateIncidentService`, `ListCatalogService`, `ListIncidentsService`, `PostgresCategoryRepository`, `PostgresIncidentRepository` y sus controladores/rutas (`GET /api/catalog`, `POST /api/incidents`, `GET /api/incidents`).
  - Se calcula la prioridad final y se asigna automáticamente un técnico disponible; si no hay ninguno (`TEC-HIG-01` con `is_available = false`), el reporte queda en estado `En espera` con notificación interna en el JSON.
- **Pruebas ejecutadas:** `tests/application/CreateIncidentService.test.ts`, `ListCatalogService.test.ts`, `ListIncidentsService.test.ts` y `tests/persistence/`.
- **Resultado:** Creación, clasificación, asignación automática y cola de espera funcionando.

### Incremento 4 — CU-04: Actualización de estado e historial auditable
- **Fecha:** 04-12-2026
- **Drivers atendidos:** `CU-04`, `R-03`, `R-07`, `QA-03`.
- **Cambios realizados:**
  - Se implementaron `UpdateIncidentStatusService` y `GetIncidentHistoryService` (`PATCH /api/incidents/:id/status` y `GET /api/incidents/:id/history`).
  - Se valida que solo el técnico asignado y de la misma especialidad pueda cambiar el estado (`403` si no cumple), se exige `justification` para `Pausado` y `Cancelado`, y se registra el historial con fecha, hora y usuario mediante CTE en PostgreSQL.
- **Pruebas ejecutadas:** `tests/application/UpdateIncidentStatusService.test.ts` (13 pruebas), `GetIncidentHistoryService.test.ts` (3 pruebas) y `tests/SgmApi.test.ts`.
- **Resultado:** Control de acceso por especialidad y auditoría verificados.

### Incremento 5 — Contrato OpenAPI y pruebas HTTP completas
- **Fecha:** 04-12-2026
- **Drivers atendidos:** Contrato de API y verificación integral.
- **Cambios realizados:** Se completó `docs/openapi.yaml` (OpenAPI 3.0.3) alineado con los 8 endpoints implementados y se publicó en `GET /openapi.yaml`. Se completó `tests/SgmApi.test.ts` con repositorios en memoria (`tests/helpers/fakes.ts`).
- **Pruebas ejecutadas:** `npm test` (64 pruebas en 11 archivos aprobadas) y `npm run build`.
- **Resultado:** Contrato y pruebas alineados con la implementación.

### Incremento 6 — Ajustes finales, datos semilla y documentación para Postman
- **Fecha:** 06-12-2026
- **Drivers atendidos:** `R-04`, `QA-04`, reproducibilidad y entrega en GitHub.
- **Cambios realizados:**
  - Se agregó el técnico `TEC-ELEC-02` (Alfonso Velez, especialidad `infraestructura`) en `db/init/001_create_sgm.sql` y se validó el reinicio limpio del volumen Docker.
  - Se verificaron los flujos completos en Postman con `docs/postman/SGM.postman_collection.json` (incluyendo errores `400` sin justificación y `403` por técnico ajeno).
  - Se actualizó `README.md` con el índice de pruebas, la guía detallada de importación/uso de Postman y la descripción simplificada de la arquitectura.
- **Pruebas ejecutadas:** Pruebas manuales en Postman (peticiones `01` a `12`), `npm test` y `npm run build`.
- **Resultado:** Sistema listo para publicar en la rama `main` del repositorio del equipo.

---

## Trazabilidad rápida con drivers

| Driver | Dónde está implementado | Evidencia |
|---|---|---|
| `CU-01`, `R-02`, `R-04` | `ValidateUserService` + tabla `users` | `POST /api/auth/validate` y pruebas unitarias/HTTP |
| `CU-02`, `CU-03`, `R-01`, `R-05`, `QA-02` | `CreateIncidentService` + `notificationMessage` | `POST /api/incidents` (estados `Asignado` y `En espera`) |
| `CU-04`, `R-03`, `R-07`, `QA-03` | `UpdateIncidentStatusService` + `incident_history` | `PATCH /api/incidents/:id/status` (`403` y auditoría) |
| `QA-04`, `R-06` | Tabla `categories` + `ListCatalogService` | `GET /api/catalog` |

## Pendientes para etapas posteriores

| Driver | Incremento | Archivos / evidencia |
|---|---|---|
| CU-01, R-02, R-04 | 2 | `ValidateUserService`, `PostgresUserRepository`, `POST /api/auth/validate`. |
| CU-02, CU-03, R-01, R-05, QA-01, QA-02 | 3 | `CreateIncidentService`, `POST /api/incidents`, `notificationMessage`, estado `En espera`. |
| CU-04, R-03, R-07, QA-03 | 4 | `UpdateIncidentStatusService`, `PATCH /api/incidents/:id/status`, `incident_history`. |
| R-06 | 1 y 3 | Catálogo de categorías y cálculo de prioridad. |
| QA-04 | 1 y 3 | Tabla `categories`, `GET /api/catalog`. |
| QA-05 | 6 | Contrato claro, validaciones descriptivas y ejemplos de uso. |
| Contrato OpenAPI | 5 | `docs/openapi.yaml`, `GET /openapi.yaml`. |
| Pruebas automatizadas | 2–5 | `tests/` con 64 pruebas. |

## Pendientes generales

1. Ejecutar la prueba de carga de QA-01 y la prueba de estrés de QA-02.
2. Ejecutar la prueba de seguridad de QA-03 con 100 intentos no autorizados.
3. Realizar la prueba de usabilidad de QA-05 con usuarios representativos.
4. Validar el catálogo definitivo y los motivos de pausa/cancelación con el responsable de mantenimiento.
5. Definir la política de disponibilidad y reasignación de técnicos.


## Verificación local — 2026-12-04

- Se instaló y ejecutó el proyecto en una computadora del equipo.
- Se configuró la conexión local a PostgreSQL mediante Docker,
  usando el host 127.0.0.1 y el puerto 5433.
- Se consultaron correctamente las 8 categorías del catálogo.
- Se validó el usuario de prueba EST-001.
- Se creó un reporte eléctrico y se asignó a TEC-ELEC-01.
- Se probaron los estados En proceso, Pausado y Terminado.
- Se consultó el historial del cambio a En proceso.
- Se comprobó que un reporte de higiene queda En espera
  cuando no hay un técnico disponible.
- npm test: 64 pruebas aprobadas en 11 archivos.
- npm run build: compilación completada sin errores.


## Incremento 4 – Verificación integral en entorno local y colección Postman

- **Fecha:** 2026-12-07
- **Responsable:** Patricio Alexander Vélez Rodríguez
- **Actividades realizadas:**
  - Levantamiento de base de datos PostgreSQL 16 mediante Docker Compose (`docker compose up -d db`) con ejecución automática del esquema relacional y datos semilla (`db/init/001_create_sgm.sql`).
  - Ejecución completa de la suite automatizada con Vitest (`npm test`), confirmando **64 pruebas aprobadas en 11 archivos** sin errores de compilación TypeScript.
  - Verificación funcional de las **12 peticiones de la colección Postman** (`docs/postman/SGM.postman_collection.json`) cubriendo `CU-01` (validación institucional), `CU-02` (creación con cálculo de prioridad), `CU-03` (asignación automática y escenario `En espera`), `CU-04` (transiciones de estado con justificación) y consulta de auditoría (`GET /api/incidents/:id/history`).
  - Validación de publicación en vivo del contrato OpenAPI 3.0.3 en `GET /openapi.yaml`
1. Ejecutar pruebas formales de carga y estrés (`QA-01` con 40 usuarios simultáneos y `QA-02` con 120 envíos en 2 minutos).
2. Ejecutar pruebas de usabilidad con usuarios representativos (`QA-05`).
3. Validar con mantenimiento si un técnico pasa a no disponible automáticamente al recibir un caso o puede atender varios en paralelo.

# Bitácora de incrementos y cambios — SGM

## Datos del equipo

- **Proyecto:** Sistema de Gestión de Mantenimiento (SGM).
- **Asignatura:** Arquitectura de Software — Paralelo A.
- **Integrantes:** Emily Estefanía Buñay Pérez, Patricio Alexander Vélez Rodríguez, Luis Alfredo Marcillo Cedeño.
- **Docente:** Jorge Francois Fernández Rivadeneira.
- **Repositorio del equipo:** https://github.com/falloppa611-pixel/Proyecto_Sistema_De_Gesti-n_De_Mantenimiento.git
- **Fecha de este incremento:** 2026-12-04.

> Nota de estado: la carpeta local de trabajo no contiene historial Git. Antes de la entrega, este incremento debe publicarse en el repositorio del equipo y registrarse el commit o etiqueta evaluado.

## Resumen del incremento

Se transformó la plantilla de reservas en un monolito en capas para el SGM. Se implementaron los cuatro casos de uso primarios, el contrato OpenAPI, la base de datos PostgreSQL con datos semilla, las pruebas automatizadas y la documentación de trazabilidad.

| Elemento | Estado |
|---|---|
| CU-01 Validar usuario institucional | Implementado y probado. |
| CU-02 Crear y enviar reporte | Implementado y probado. |
| CU-03 Asignar especialista automáticamente | Implementado y probado. |
| CU-04 Actualizar estado del incidente | Implementado y probado. |
| Contrato OpenAPI 3.0.3 | Implementado y publicado en `/openapi.yaml`. |
| Pruebas Vitest | 64 pruebas en 11 archivos, todas en verde. |
| Compilación TypeScript | `npm run build` sin errores. |
| Pruebas de carga y usabilidad | Pendientes de ejecución formal. |

## Incremento 1 — Modelo de dominio, base de datos y composición

- **Fecha:** 2026-12-04.
- **Drivers atendidos:** R-04 (base simulada), QA-04 (catálogo configurable).
- **Objetivo:** sustituir el modelo de reservas por el modelo del SGM y dejar preparada la arquitectura en capas.

### Cambios realizados

- Se reemplazó la tabla `reservations` por `users`, `categories`, `incidents` e `incident_history` en `db/init/001_create_sgm.sql`.
- Se agregaron datos semilla: estudiante, docente, personal, dos técnicos disponibles, un técnico no disponible y un administrador.
- Se agregaron categorías de Electricidad, Climatización, Higiene e Infraestructura con sus subcategorías, especialidades y prioridad por defecto.
- Se crearon las entidades y reglas puras en `src/domain/`:
  - `user.ts`: roles institucionales.
  - `category.ts`: categorías y prioridad por defecto.
  - `incident.ts`: gravedad, prioridad, estados, transiciones, justificación y cálculo de prioridad.
  - `errors.ts`: errores de dominio con código HTTP.
  - `repositories.ts`: contratos de persistencia.
- Se definieron las interfaces de repositorio en el dominio para mantener dependencias descendentes.
- Se actualizaron `package.json`, `compose.yaml` y el nombre del workspace.

### Archivos principales

`db/init/001_create_sgm.sql`, `src/domain/*.ts`, `compose.yaml`, `package.json`, `sgm.code-workspace`.

### Pruebas ejecutadas

- `npm run build`: correcto.
- `tests/domain/incident.test.ts`: 5 pruebas de reglas de prioridad, justificación y transiciones.
- `tests/persistence/PostgresUserRepository.test.ts`, `PostgresCategoryRepository.test.ts`: SQL parametrizado y mapeo de filas.

### Resultado

Modelo de datos y dominio listos para conectar los casos de uso.

### Pendientes

- Reiniciar el volumen de Docker si existía la base anterior (`docker compose down -v`).
- Validar el catálogo definitivo con el responsable de mantenimiento (F-04).

## Incremento 2 — CU-01: validación de usuarios institucionales

- **Fecha:** 2026-12-04.
- **Drivers atendidos:** CU-01, R-02, R-04.
- **Objetivo:** validar que el código institucional existe y que el rol declarado coincide con el registrado.

### Cambios realizados

- `ValidateUserService`: valida cuerpo, código y rol; consulta el repositorio y distingue entre usuario inexistente (`404`) y rol incorrecto (`401`).
- `PostgresUserRepository`: búsqueda por código institucional con SQL parametrizado.
- `AuthController` y `authRoutes`: exponen `POST /api/auth/validate`.
- Se documentó la operación en OpenAPI.

### Archivos principales

`src/application/ValidateUserService.ts`, `src/application/validation.ts`, `src/persistence/PostgresUserRepository.ts`, `src/presentation/AuthController.ts`, `src/presentation/authRoutes.ts`, `docs/openapi.yaml`.

### Pruebas ejecutadas

- `tests/application/ValidateUserService.test.ts`: 5 pruebas (éxito, 404, 401, rol inválido, campos inválidos).
- `tests/SgmApi.test.ts`: validación HTTP con `200`, `404` y `401`.

### Resultado

CU-01 operativo y trazado en el contrato.

### Pendientes

- Ninguno funcional para el alcance del prototipo.

## Incremento 3 — CU-02 y CU-03: creación de reportes y asignación automática

- **Fecha:** 2026-12-04.
- **Drivers atendidos:** CU-02, CU-03, R-01, R-05, QA-01, QA-02.
- **Objetivo:** registrar un incidente, clasificarlo y asignar automáticamente un técnico disponible o dejarlo en espera.

### Cambios realizados

- `CreateIncidentService`: valida campos obligatorios, verifica reportante y categoría, calcula la prioridad final y busca un técnico disponible por especialidad.
- Se implementó `calculatePriority` en el dominio: la prioridad final es el mayor valor entre la gravedad reportada y la prioridad por defecto de la categoría.
- Si hay técnico: estado `Asignado`, especialista y `notificationMessage` con el nombre del técnico.
- Si no hay técnico: estado `En espera`, `assignedSpecialistId = null` y notificación interna.
- `PostgresCategoryRepository`: lectura del catálogo.
- `PostgresIncidentRepository`: inserción de incidentes con SQL parametrizado.
- `CatalogController` y `catalogRoutes`: exponen `GET /api/catalog`.
- `IncidentController` y `incidentRoutes`: exponen `POST /api/incidents` y `GET /api/incidents`.

### Archivos principales

`src/application/CreateIncidentService.ts`, `src/application/ListCatalogService.ts`, `src/application/ListIncidentsService.ts`, `src/persistence/PostgresCategoryRepository.ts`, `src/persistence/PostgresIncidentRepository.ts`, `src/presentation/CatalogController.ts`, `src/presentation/IncidentController.ts`, `src/presentation/incidentRoutes.ts`.

### Pruebas ejecutadas

- `tests/application/CreateIncidentService.test.ts`: 7 pruebas (asignación, espera, prioridad por gravedad, campos inválidos, campos adicionales, reportante inexistente, categoría inexistente).
- `tests/application/ListCatalogService.test.ts`: 1 prueba.
- `tests/application/ListIncidentsService.test.ts`: 5 pruebas de filtro por especialidad y permisos.
- `tests/persistence/PostgresCategoryRepository.test.ts` y `PostgresIncidentRepository.test.ts`.
- `tests/SgmApi.test.ts`: creación asignada, creación en espera, `400`, `404` y flujo completo.

### Resultado

CU-02 y CU-03 operativos. La rama de espera se verificó con la categoría Higiene y el técnico `TEC-HIG-01` no disponible.

### Pendientes

- Ejecutar la prueba de carga de QA-01 (40 solicitudes simultáneas) y la prueba de estrés de QA-02 (120 reportes en 2 minutos).
- Definir si un técnico debe marcarse como no disponible al recibir un caso o si puede tener varios incidentes asignados.

## Incremento 4 — CU-04: actualización de estado e historial auditable

- **Fecha:** 2026-12-04.
- **Drivers atendidos:** CU-04, R-03, R-07, QA-03.
- **Objetivo:** permitir que solo el técnico asignado y de la especialidad actualice el estado, exigiendo justificación en pausa/cancelación y registrando auditoría.

### Cambios realizados

- `UpdateIncidentStatusService`: valida UUID, especialista, estado, justificación y transición; verifica asignación y especialidad; responde `403` cuando corresponde.
- Regla de justificación obligatoria para `Pausado` y `Cancelado`.
- `PostgresIncidentRepository.updateStatus`: actualiza el incidente e inserta el historial en una sola sentencia SQL con CTE.
- `GetIncidentHistoryService`: devuelve el historial con usuario, fecha, hora y estados.
- `PATCH /api/incidents/:id/status` y `GET /api/incidents/:id/history`.

### Archivos principales

`src/application/UpdateIncidentStatusService.ts`, `src/application/GetIncidentHistoryService.ts`, `src/domain/incident.ts`, `src/persistence/PostgresIncidentRepository.ts`, `src/presentation/IncidentController.ts`, `src/presentation/incidentRoutes.ts`.

### Pruebas ejecutadas

- `tests/application/UpdateIncidentStatusService.test.ts`: 13 pruebas (éxito, pausa con justificación, cierre directo, falta de justificación, estados inválidos, UUID inválido, campos adicionales, 404, 403 por técnico inexistente/no técnico/ajeno/especialidad, estado terminal, transición sin efecto).
- `tests/application/GetIncidentHistoryService.test.ts`: 3 pruebas.
- `tests/persistence/PostgresIncidentRepository.test.ts`: actualización con historial y consulta de historial.
- `tests/SgmApi.test.ts`: flujo completo, `403`, `400`, `404` e historial.

### Resultado

CU-04 operativo con control de acceso y auditoría.

### Pendientes

- Ejecutar la prueba automatizada de seguridad de QA-03 con 100 intentos no autorizados.
- Validar con mantenimiento los motivos de pausa/cancelación más frecuentes.

## Incremento 5 — Contrato OpenAPI y pruebas HTTP

- **Fecha:** 2026-12-04.
- **Drivers atendidos:** todos los flujos, requisito de contrato de API.
- **Objetivo:** alinear el contrato con la implementación y verificar los códigos de respuesta.

### Cambios realizados

- `docs/openapi.yaml` describe las 7 rutas, parámetros, cuerpos, esquemas, ejemplos y respuestas `200`, `201`, `400`, `401`, `403`, `404` y `500`.
- `GET /openapi.yaml` publica el contrato desde la API.
- `tests/SgmApi.test.ts` levanta Express con repositorios en memoria y prueba los flujos de extremo a extremo.

### Archivos principales

`docs/openapi.yaml`, `src/app.ts`, `tests/SgmApi.test.ts`, `tests/helpers/fakes.ts`.

### Pruebas ejecutadas

- `tests/SgmApi.test.ts`: 12 pruebas.
- Verificación de sintaxis YAML con `yaml.safe_load`: correcta.
- `npm test`: 64 pruebas en 11 archivos, todas en verde.

### Resultado

Contrato publicado y alineado con la implementación.

### Pendientes

- Importar el contrato en Swagger Editor y revisar visualmente los ejemplos antes de la entrega.

## Incremento 6 — Documentación, Postman y cierre

- **Fecha:** 2026-12-04.
- **Drivers atendidos:** entregables de documentación y reproducibilidad.
- **Objetivo:** dejar instrucciones claras de instalación, ejecución, pruebas y ejemplos de uso.

### Cambios realizados

- README con arquitectura, puesta en marcha, endpoints, datos semilla, ejemplos PowerShell, pruebas y solución de problemas.
- `docs/contexto.md` con problema, interesados, alcance, restricciones y casos de uso.
- `docs/semana-5.md` con el recorrido de implementación y la estrategia de pruebas.
- `docs/github.md` adaptado al proyecto SGM.
- Colección Postman en `docs/postman/SGM.postman_collection.json`.

### Pruebas ejecutadas

- `npm run build`: correcto.
- `npm test`: 64/64 pruebas en verde.

### Resultado

Documentación reproducible y ejemplos para la revisión del docente.

### Publicación

- Proyecto publicado en GitHub: rama `main`, commit `58583b5`.

### Pendientes

- Ejecutar las pruebas de carga, estrés y usabilidad pendientes.
- Validar el catálogo y los flujos con el personal de mantenimiento (F-04).

## Registro de pruebas

| Fecha | Comando | Resultado |
|---|---|---|
| 2026-12-04 | `npm run build` | Compilación TypeScript sin errores. |
| 2026-12-04 | `npm test` | 11 archivos, 64 pruebas aprobadas. |
| 2026-12-04 | `python -c "import yaml; yaml.safe_load(...)"` | `docs/openapi.yaml` es YAML válido. |

## Trazabilidad con drivers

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

## Incremento modular — 2026-12-04

- Drivers: QA-04, ADR-0001 y primera iteración ADD.
- Se organizaron usuarios, catálogo e incidentes con dominio, aplicación
  y adaptadores; se separaron sus puertos de persistencia.
- Se actualizaron las importaciones y las pruebas existentes.
- Se añadieron interfaces públicas y reglas de dependency-cruiser,
  incluyendo su ejecución en GitHub Actions.
- Se introdujeron dependencias inválidas en pruebas temporales para
  comprobar que la verificación de arquitectura las rechaza.
- Se incorporó un adaptador de incidentes en memoria seleccionable
  desde la composición, conservando PostgreSQL como valor predeterminado.
- Se documentó la estructura actual en `docs/views/modulos.md`.
- Verificación en el entorno de preparación: 69 pruebas aprobadas,
  compilación correcta y 0 violaciones en 37 archivos y 96 dependencias.
- Alcance pendiente: identidad de sesión, concurrencia, eventos, servicios
  distribuidos y experimentos de calidad. Las pruebas de este incremento
  no acreditan todavía las metas cuantitativas de calidad.


## Incremento de identidad y permisos — 2026-12-04

- Drivers: R-02, R-03, QA-03 y ADR-0004.
- Se incorporaron credenciales scrypt con sales diferentes, sesiones Bearer
  persistidas, caducidad y revocación.
- La identidad validada determina los permisos de creación, listado,
  actualización e historial; los códigos enviados no permiten suplantación.
- Los técnicos se filtran por asignación y especialidad conjuntamente.
- Los rechazos 401/403 se registran con usuario de sesión y tiempo.
- Se añadió una migración para instalaciones existentes y se actualizaron
  el contrato OpenAPI, Postman y las instrucciones.
- Resultado de preparación: 81 pruebas en verde, compilación correcta y
  0 violaciones en 46 archivos y 124 dependencias.
- La prueba HTTP con repositorios en memoria bloquea y audita cien intentos
  no autorizados sin cambiar estado ni historial.
- El experimento real se ejecuta con npm run security:e2e y genera
  reports/security.json. No se registra como aprobado antes de ejecutarlo
  con la API activa y PostgreSQL real.


## Verificación real de seguridad — 2026-12-04

El informe reports/security.json registra el experimento realizado contra
la API y PostgreSQL real a las 23:50:00.535Z: cien cambios no autorizados
bloqueados con 403 y auditados, estado intacto y cuatro transiciones
válidas registradas con usuario y tiempo.

## Incremento de versiones y outbox — 2026-12-04

- Drivers: QA-02, QA-03, ADR-0002 y ADR-0003.
- Se añadió versión al reporte y expectedVersion al contrato de actualización.
- Un conflicto devuelve 409 y no genera historial ni evento adicional.
- La creación y actualización PostgreSQL guardan un evento pendiente
  atómicamente; la migración 003 incorpora versiones y event_outbox.
- Contrato de evento versión 1 en docs/events; Postman conserva la versión
  recibida para enviarla en la siguiente actualización.
- Resultado de preparación: 87 pruebas aprobadas, compilación correcta y
  0 violaciones en 48 archivos y 132 dependencias.
- Comprobación SQL complementaria en PostgreSQL embebido: migraciones,
  control de versión y rollback ante fallos de historial y outbox.
- El experimento multiconexión se ejecuta con npm run concurrency:e2e y
  genera reports/concurrency.json; todavía no se registra un resultado.
- Quedan publicación RabbitMQ, consumidor idempotente, gateway y evaluación
  de carga/fallos. Los eventos pendientes no equivalen aún a entrega procesada.
# Incremento: protocolo de recuperación de servicios

- La integración distribuida del commit 5cc23a6 pasó los trabajos verificar
  e integracion de GitHub Actions; la captura compartida muestra 114 pruebas.
- La ejecución local reports/services.json del 2026-12-05T01:22:43.060Z
  confirma tres entregas del mismo evento y una sola notificación.
- Se añade recovery:e2e para comprobar aceptación durante interrupciones,
  almacenamiento pendiente, entrega posterior y tiempos de recuperación.
- Se conservan los resultados reales de carga, estrés y recuperación como
  mediciones separadas. Este incremento no añade resultados ficticios.


## Evaluación completa de la versión base y mejora de consulta

- Se publicaron en 76cd87c los informes locales completos de carga y estrés.
- QA-01: 17.912 reportes persistidos, p95 de ciclo de 413 ms, p99 de 783,89 ms,
  error de ciclo aproximado de 0,095%; disponibilidad de sondeo de 94%.
- QA-02: 120 reportes En espera, sin errores; disponibilidad de sondeo 100%
  y recuperación de estabilidad de 2.034 ms. Son escenarios diferentes.
- Se implementa filtro de avisos por incidente y usuario, con índice compuesto.
- La comparación antes/después se ejecuta por CI durante quince segundos por
  versión, manteniendo sus limitaciones y sin sobrecargar el equipo local.


## Comparación de la mejora conservada — 2026-12-05

- Ejecución GitHub 47573894326, candidata 856b372, tres trabajos aprobados.
- Misma máquina y generador, 40 usuarios virtuales y 15 segundos por fase;
  480 reportes aceptados, persistidos y publicados en cada versión.
- Transferencia por reporte: 59.252,65 a 2.051,18 bytes; reducción 96,54%.
- En notificaciones, CPU máxima muestreada 33,35% a 29,45% y memoria máxima
  muestreada 109,80 a 65,54 MiB.
- El p95 de ciclo aumentó de 608,25 a 644 ms: se conserva este resultado y
  no se afirma mejora uniforme de latencia ni revalidación de diez minutos.
- Se incorporan los archivos originales y su procedencia a
  reports/performance/comparison-ci-2026-12-05 para conservar la evidencia.

# Semana 5 — Arquitectura, implementación, API y pruebas del SGM

## Propósito

Relacionar las decisiones arquitectónicas del SGM con los archivos que las implementan, describir la interfaz HTTP mediante un contrato OpenAPI y comprobar con Vitest que los flujos y las respuestas se comportan como se documentaron.

## Trazabilidad de una decisión

| Elemento | Ejemplo del proyecto | Ubicación |
|---|---|---|
| Necesidad funcional | Un usuario institucional reporta una falla y recibe confirmación. | `POST /api/incidents` |
| Decisión arquitectónica | Presentación recibe HTTP; aplicación coordina; dominio aplica reglas; persistencia accede a datos. | `src/presentation/`, `src/application/`, `src/domain/`, `src/persistence/` |
| Restricción de datos | Un técnico solo actualiza incidentes de su especialidad y asignados a él. | `UpdateIncidentStatusService` y consultas de `incidents` |
| Contrato público | Campos de entrada, formatos, respuestas y errores. | `docs/openapi.yaml` |
| Verificación | Casos válidos, inválidos, permisos, historial y publicación del contrato. | `tests/` |

La arquitectura expresa límites y responsabilidades. La implementación realiza esos límites con módulos y llamadas. Las pruebas aportan evidencia de que la implementación conserva las reglas observables.

## Recorrido de implementación

### CU-01: validar al usuario institucional

1. `src/presentation/authRoutes.ts` registra `POST /api/auth/validate`.
2. `src/presentation/AuthController.ts` llama al caso de uso y responde `200`.
3. `src/application/ValidateUserService.ts` valida el cuerpo, consulta el usuario y compara el rol.
4. `src/persistence/PostgresUserRepository.ts` ejecuta `SELECT ... WHERE institutional_code = $1`.
5. `db/init/001_create_sgm.sql` define la tabla `users` y los datos simulados (R-04).

Errores: `400` si faltan campos o el rol es inválido; `404` si el código no existe; `401` si el rol no coincide.

### CU-02 y CU-03: crear reporte y asignar especialista

1. `src/presentation/incidentRoutes.ts` registra `POST /api/incidents`.
2. `src/presentation/IncidentController.ts` llama a `CreateIncidentService`.
3. `src/application/CreateIncidentService.ts` valida `reporterCode`, `location`, `categoryId`, `severity` y `description`.
4. Verifica que el reportante exista (R-02) y consulta la categoría.
5. `src/domain/incident.ts` calcula la prioridad final con `calculatePriority`.
6. `PostgresUserRepository.findAvailableSpecialistBySpecialty` busca un técnico con `role = 'tecnico'`, especialidad coincidente e `is_available = true`.
7. Si hay técnico: estado `Asignado` y `notificationMessage` con su nombre. Si no: estado `En espera` y sin asignación (QA-02).
8. `PostgresIncidentRepository.create` inserta el incidente con SQL parametrizado.

La notificación se devuelve dentro del JSON (R-05). El flujo no depende de servicios externos y se resuelve con pocas consultas, lo que sostiene el objetivo de R-01.

### CU-04: actualizar estado e historial

1. `src/presentation/incidentRoutes.ts` registra `PATCH /api/incidents/:id/status` y `GET /api/incidents/:id/history`.
2. `UpdateIncidentStatusService` valida UUID, estado y justificación.
3. Solo acepta `En proceso`, `Pausado`, `Terminado` o `Cancelado`.
4. `Pausado` y `Cancelado` exigen `justification`.
5. Verifica que el técnico exista, sea técnico, esté asignado y coincida con la especialidad del incidente; si no, responde `403` (R-03 / QA-03).
6. Valida que la transición esté permitida y que el incidente no esté en estado terminal.
7. `PostgresIncidentRepository.updateStatus` actualiza el incidente e inserta `incident_history` en una sola sentencia SQL con CTE.
8. `GetIncidentHistoryService` devuelve el historial con usuario, fecha, hora y estados.

## API y contrato OpenAPI

`docs/openapi.yaml` usa OpenAPI 3.0.3 y describe:

- `GET /health`
- `GET /openapi.yaml`
- `POST /api/auth/validate`
- `GET /api/catalog`
- `GET /api/incidents`
- `POST /api/incidents`
- `PATCH /api/incidents/:id/status`
- `GET /api/incidents/:id/history`

Incluye esquemas de solicitud y respuesta, ejemplos, parámetros, códigos `200`, `201`, `400`, `401`, `403`, `404` y `500`, y las reglas de negocio relevantes. La aplicación sirve el mismo archivo en `GET /openapi.yaml`.

Puntos que se pueden revisar en clase:

- `CreateIncidentRequest` tiene cinco campos obligatorios y `additionalProperties: false`.
- `Incident` agrega id, datos de categoría, prioridad, estado, especialista y notificación.
- `UpdateIncidentStatusRequest` exige `specialistCode` y `status`; `justification` es obligatoria para pausa/cancelación.
- `IncidentHistoryEntry` demuestra la auditoría con usuario, fecha y hora.
- El contrato y las pruebas HTTP comparten los mismos códigos y estructuras.

## Estrategia de pruebas automatizadas

| Nivel | Qué comprueba | Ejemplos |
|---|---|---|
| Dominio | Reglas puras aisladas. | Prioridad final, justificación obligatoria, transiciones válidas y terminales. |
| Aplicación | Casos de uso con repositorios simulados. | CU-01 a CU-04, éxitos, `400`, `401`, `403`, `404`. |
| Persistencia | SQL parametrizado y mapeo de filas. | `WHERE institutional_code = $1`, inserción de 12 parámetros, actualización con historial. |
| HTTP de integración | Colaboración entre Express, rutas, controladores, aplicación y repositorios en memoria. | Flujo completo crear → listar → actualizar → historial; `403` de técnico ajeno; publicación de OpenAPI. |
| Manual con PostgreSQL | Sistema completo con Docker. | Ejemplos de PowerShell o colección Postman. |

Comandos de ejecución desde `SGM`:

```powershell
npm test
npm run build
```

Resultado actual: **64 pruebas en 11 archivos, todas en verde**.

Las pruebas HTTP levantan un servidor Express real y usan `fetch` nativo; cumplen el mismo propósito que Supertest sin agregar una dependencia adicional. Usan repositorios en memoria para ejecutarse sin Docker. No demuestran el comportamiento real de PostgreSQL; por eso se complementan con la comprobación manual del flujo conectado a la base de datos.

## Actividad sugerida para la clase

1. Abrir `docs/openapi.yaml` y localizar `POST /api/incidents`.
2. Seguir una petición por ruta, controlador, aplicación, repositorio y tablas `incidents`/`incident_history`.
3. Comparar el esquema de entrada con las validaciones de `CreateIncidentService`.
4. Ejecutar las pruebas y relacionar cada resultado con su nivel y archivo.
5. Provocar un `403` con un técnico de otra especialidad y revisar el historial.
6. Levantar PostgreSQL y repetir los flujos HTTP para distinguir las pruebas con dobles de la prueba contra infraestructura real.

## Alcance de esta versión

La implementación mantiene el monolito en capas. No se reorganiza como arquitectura hexagonal, no se agrega API Gateway y no se descompone en microservicios; esos temas corresponden a etapas posteriores del sílabo.

Quedan pendientes las pruebas formales de carga, estrés y usabilidad (QA-01, QA-02 y QA-05), además de la validación del catálogo con el personal de mantenimiento.

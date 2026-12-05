# SGM — Sistema de Gestión de Mantenimiento

Prototipo de Arquitectura de Software con usuarios sintéticos. Implementa
registro, clasificación, asignación y seguimiento de incidentes mediante
módulos hexagonales, PostgreSQL y una API Express.

## Estado actual

- Módulos: usuarios, catálogo e incidentes, con puertos y adaptadores.
- Sesiones Bearer con caducidad y revocación; permisos derivados del usuario
  de la sesión, no de un código elegido en el cuerpo de una petición.
- Reportantes: acceso a sus propios incidentes e historial.
- Técnicos: acceso a incidentes asignados a ellos y de su especialidad.
- Administrador: consulta general; los cambios de estado siguen reservados
  al técnico asignado.
- Auditoría de rechazos 401/403 con usuario de sesión, ruta y fecha.
- Historial de transiciones válidas y justificación para pausa/cancelación.
- Versionado optimista: una actualización obsoleta responde 409.
- Outbox transaccional: eventos de creación y cambio de estado versión 1.
- Adaptador alternativo de incidentes en memoria para demostrar sustitución.
- Contrato OpenAPI, colección Postman, pruebas y reglas de dependencias en CI.

Se incorporan notificaciones con base propia, RabbitMQ, publicador de outbox
y gateway NGINX. La versión base cuenta con informes completos de carga,
estrés y recuperación en reports/. La consulta de avisos incorpora un filtro
por incidente cuya comparación corta se ejecuta en GitHub Actions.
Los documentos históricos de semana 5 describen la versión anterior.

## Requisitos

Node.js 24+, npm, Git y Docker Desktop con Docker Compose.

## Arrancar el despliegue completo

Desde la raíz, con Docker Desktop activo. Si tienes `npm run dev` abierto,
detenlo con Ctrl+C y espera a que reaparezca el prompt antes de continuar.
Solo en una instalación nueva copia `.env.example` a `.env`.

```powershell
npm ci
docker compose up --build -d --wait --wait-timeout 180
docker compose ps
```

Entrada HTTP: http://localhost:3000. Consola local de RabbitMQ:
http://localhost:15672 (usuario `sgm`, contraseña de ejemplo `SgmRabbitDemo2026`).
El arranque conserva el volumen `sgm_postgres_data` existente. El núcleo aplica
las migraciones SQL idempotentes al iniciar, incluidas sesiones, versiones y
arrendamientos del outbox. Las notificaciones tienen otro volumen y otra base.
No es necesario ejecutar manualmente la migración 004 con este arranque.

`/health` comprueba el proceso; `/ready` también comprueba PostgreSQL.
La disponibilidad del consumidor se comprueba dentro del servicio de notificaciones.

```powershell
npm run security:e2e
npm run concurrency:e2e
npm run services:e2e
```

Los resultados se escriben en `reports/`. GitHub Actions repite estos experimentos
con Docker real y permite descargar el artefacto `resultados-integracion`.
Un trabajo verde de pruebas unitarias no sustituye el trabajo de integración.

Para detener conservando los datos:

```powershell
docker compose down
```

### Desarrollo de la API sin los demás servicios

```powershell
docker compose up -d db
npm run dev
```

Esta modalidad solo ofrece el núcleo HTTP. Para probar notificaciones usa el
despliegue completo; el servidor de desarrollo y el gateway usan el mismo
puerto 3000 y deben ejecutarse por separado. Los valores de ejemplo usan
`127.0.0.1:5433` para PostgreSQL desde el equipo; dentro de Docker se usa `db:5432`.

## Cuentas de demostración

Contraseña de las cuentas sintéticas: **SgmDemo!2026**.
Es una credencial pública de este prototipo local, destinada a datos de prueba.
No representa una integración institucional ni una configuración de producción.
Cada cuenta guarda un hash scrypt con una sal diferente; el token de sesión
se guarda únicamente como digest SHA-256 en PostgreSQL.

| Código | Rol | Especialidad |
|---|---|---|
| EST-001 | estudiante | — |
| DOC-001 | docente | — |
| PER-001 | personal | — |
| TEC-ELEC-01 | tecnico | electricidad |
| TEC-CLIM-01 | tecnico | climatizacion |
| TEC-HIG-01 | tecnico | higiene; no disponible |
| ADM-001 | admin | — |

## Probar desde PowerShell

Mantener la API activa y usar otra terminal.

### Iniciar sesión del estudiante

```powershell
$datos = @{ institutionalCode = "EST-001"; role = "estudiante"; password = "SgmDemo!2026" } | ConvertTo-Json
$sesion = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/validate -ContentType "application/json" -Body $datos
$headersEstudiante = @{ Authorization = "Bearer $($sesion.accessToken)" }
```

### Consultar el catálogo y crear un incidente

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/catalog -Headers $headersEstudiante
$reporte = @{ location = "Aula 204"; categoryId = 1; severity = "media"; description = "Las luces no encienden." } | ConvertTo-Json
$creado = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/incidents -Headers $headersEstudiante -ContentType "application/json" -Body $reporte
$incidentId = $creado.data.id
```

`reporterCode` es opcional. Si se envía, debe coincidir con la sesión.

### Iniciar sesión del técnico y actualizar el estado

```powershell
$datosTecnico = @{ institutionalCode = "TEC-ELEC-01"; role = "tecnico"; password = "SgmDemo!2026" } | ConvertTo-Json
$sesionTecnico = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/validate -ContentType "application/json" -Body $datosTecnico
$headersTecnico = @{ Authorization = "Bearer $($sesionTecnico.accessToken)" }
$cambio = @{ status = "En proceso"; expectedVersion = $creado.data.version } | ConvertTo-Json
Invoke-RestMethod -Method Patch -Uri "http://localhost:3000/api/incidents/$incidentId/status" -Headers $headersTecnico -ContentType "application/json" -Body $cambio
Invoke-RestMethod -Uri "http://localhost:3000/api/incidents/$incidentId/history" -Headers $headersEstudiante
```

`specialistCode` también es opcional y no permite suplantar a otro técnico.
Cada cambio de estado requiere `expectedVersion`, obtenida de la última
respuesta del reporte. Si responde `409`, consultar el estado actual antes
de reintentar. La sesión dura dos horas. Para revocarla:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/logout -Headers $headersEstudiante
```

## Rutas

| Método | Ruta | Acceso |
|---|---|---|
| GET | /health | Público |
| GET | /openapi.yaml | Público |
| POST | /api/auth/validate | Código, rol y contraseña |
| POST | /api/auth/logout | Sesión válida |
| GET | /api/catalog | Sesión válida |
| POST | /api/incidents | Reportante de la sesión |
| GET | /api/incidents | Limitado por identidad y rol |
| PATCH | /api/incidents/:id/status | Técnico asignado de la especialidad |
| GET | /api/incidents/:id/history | Reportante, técnico asignado o administrador |

Sesión ausente, inválida o caducada: `401`. Sesión válida sin permiso: `403`.
Los rechazos se guardan en `security_audit`, sin contraseñas ni tokens.

## Postman y OpenAPI

Importar `docs/postman/SGM.postman_collection.json` y ejecutar las peticiones
en orden. Las peticiones de autenticación guardan `studentToken`,
`teacherToken` y `technicianToken`. Cada operación usa la identidad necesaria.
`baseUrl` y `demoPassword` están en las variables de la colección.
La creación y cada actualización guardan `incidentVersion` para la siguiente operación.

El contrato está en `docs/openapi.yaml` y `GET /openapi.yaml`. Incluye
el esquema Bearer y los errores de autenticación y autorización.

## Pruebas y arquitectura

```powershell
npm test
npm run architecture
npm run build
```

Las pruebas unitarias, HTTP y de persistencia usan repositorios en memoria o
un `Pool` simulado. Incluyen 100 intentos HTTP no autorizados, caducidad,
revocación, suplantación de códigos y permisos sobre listados e historial.

### Experimento contra PostgreSQL real

Con la API y Docker activos, desde otra terminal:

```powershell
npm run security:e2e
```

El script crea un incidente sintético, intenta 100 cambios no autorizados,
consulta la auditoría en PostgreSQL y comprueba cuatro transiciones válidas
con su historial. Guarda el resultado real en `reports/security.json` y falla
si alguna comprobación no se cumple. Este experimento se ejecuta por separado
de las pruebas con dobles; no se da por aprobado antes de ejecutarlo.

### Experimento de concurrencia y eventos pendientes

Con API y PostgreSQL activos:

```powershell
npm run concurrency:e2e
```

Dos peticiones usan la misma versión: una debe responder 200 y otra 409.
El script comprueba una sola entrada de historial, dos eventos (creación y
cambio aceptado), contrato versión 1 y rechazo de un reintento obsoleto.
Guarda la evidencia real en `reports/concurrency.json`.

El publicador entrega los eventos del outbox con confirmación del broker.
`npm run services:e2e` verifica entrega, repetición idempotente, permisos y
rechazo de una versión desconocida contra los componentes reales. Consulta
[el protocolo y la vista distribuida](docs/views/distribucion.md).

## Recuperación de mensajería y consumidor

Con el despliegue completo activo y sin otras pruebas en paralelo:

```powershell
npm run recovery:e2e
```

El experimento detiene temporalmente RabbitMQ y después notificaciones, uno
por vez. Crea dos reportes durante cada interrupción, verifica el outbox o
la cola, reinicia el componente y mide hasta recuperar los avisos y confirmar
las publicaciones. Conserva los datos y restaura el componente al terminar,
también cuando detecta un error. Genera `reports/recovery.json` con tiempos
medidos y falla si hay pérdida, duplicados o si supera 30 segundos.

Es una prueba acotada de fallos de mensajería; no equivale al escenario de
estrés QA-02 de 15 minutos. Ver [alcance y protocolo](docs/recuperacion.md).

## Mediciones de carga y recursos

Las mediciones formales de QA-01 y QA-02 están descritas en
[docs/rendimiento.md](docs/rendimiento.md). Con el despliegue activo:

```powershell
npm run load:smoke
npm run load:e2e -- --label baseline
npm run stress:e2e -- --label baseline
```

La comprobación corta valida el protocolo; las siguientes duran diez y quince
minutos respectivamente. Guardan resultados reales y CPU/memoria en
reports/performance, sin sustituir las duraciones formales por la prueba corta.
El trabajo comparacion de GitHub Actions ejecuta dos mediciones de quince
segundos, antes y después del filtro por incidente, en el mismo servidor.
No requiere mantener Docker activo en la computadora del equipo. El artefacto
comparacion-rendimiento contiene comparison.json, comparison.md y las medidas.
Consulta [la evaluación y sus límites](docs/evaluacion.md). La comparación
aprobada del 5 de diciembre está conservada en
[el informe original](reports/performance/comparison-ci-2026-12-05/comparison.md):
96,54% menos bytes recibidos por reporte. Las latencias no mejoraron de forma
uniforme; sus valores y las limitaciones están documentados.

## Sustitución de adaptador

`INCIDENT_STORAGE=postgres` es el valor predeterminado. Para demostrar el
cambio, configurar `INCIDENT_STORAGE=memory` y reiniciar la API.

Los incidentes e historial de la opción memory son temporales y se pierden
al reiniciar. Usuarios, credenciales, sesiones y catálogo siguen usando
PostgreSQL. La selección se realiza en `src/app.ts`, sin cambiar las reglas.
Para el experimento de seguridad con base real usar `postgres`.

## Estructura y decisiones

| Ruta | Contenido |
|---|---|
| src/modules/users | Usuarios, sesiones y sus adaptadores |
| src/modules/catalog | Catálogo y sus adaptadores |
| src/modules/incidents | Casos de uso, permisos y adaptadores |
| src/shared | Identidad, errores, prioridades y validación compartida |
| docs/adr | Decisiones arquitectónicas |
| docs/add | Registro de iteraciones ADD |
| docs/views/modulos.md | Vista de módulos actual |
| docs/concurrencia.md | Versiones, atomicidad y protocolo de prueba |
| docs/events | Contrato versionado de eventos |
| docs/seguridad.md | Alcance de autenticación, migración y pruebas |
| scripts/security-smoke.cjs | Experimento reproducible QA-03 |

## Variables y datos

`.env` está excluido de Git. `.env.example` contiene valores locales de
muestra. Los scripts y cuentas de demostración utilizan datos sintéticos.

## Equipo

- Emily Estefanía Buñay Pérez
- Patricio Alexander Vélez Rodríguez
- Luis Alfredo Marcillo Cedeño

Docente: Jorge Francois Fernández Rivadeneira.

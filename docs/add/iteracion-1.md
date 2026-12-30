# Criterio 3 · Registro de la primera iteración ADD

## Datos del equipo

- **Proyecto:** Sistema de Gestión de Mantenimiento (SGM).
- **Integrantes:** Equipo 1, E. B., P. V. y L. M. ([equipo del proyecto](../../README.md#equipo)).
- **Repositorio y rama/commit:** [SGM en GitHub](https://github.com/falloppa611-pixel/Proyecto_Sistema_De_Gesti-n_De_Mantenimiento), rama `docs/criterio-3-semana-7`. Base analizada en [`main` · ccd23b04](https://github.com/falloppa611-pixel/Proyecto_Sistema_De_Gesti-n_De_Mantenimiento/tree/ccd23b0479dedbac3f37cd5d70a407229deffe5a).
- **Fecha:** 2026-12-30
- **Iteración:** 1
- **Módulo o elemento seleccionado:** Autorización y seguimiento de incidentes.

## 1. Propósito y alcance de esta iteración

Dos técnicos de la misma especialidad pueden ver un reporte, pero solo quien lo tiene asignado puede cerrarlo.
Esta iteración define cómo identificar al solicitante, decidir qué puede consultar o cambiar y dejar constancia de cada resultado.
Se refinan el listado de incidentes, la consulta de historial y el cambio de estado desde el perfil técnico.
Quedan fuera la creación, la asignación automática, la administración de usuarios y la implementación del diseño.

## 2. Driver arquitectónico que guiará la iteración

- **ID y nombre del driver:** [QA-03 · Seguridad y control de acceso](../contexto.md#escenarios-de-calidad).
- **Tipo:** atributo de calidad.
- **Fuente:** Criterio 1, Parte 2 del SGM, escenario QA-03 (p. 4), árbol de utilidad (p. 6), priorización (p. 7) y validación (p. 9). El equipo relacionó el proceso operativo (F-02) y la consulta al personal (F-04) con la necesidad de evitar cierres indebidos. La [bitácora del 22 de noviembre](../bitacora.md#parte-2--escenarios-de-calidad-árbol-de-utilidad-y-priorización) recoge la priorización.
- **Prioridad e importancia:** crítica. La matriz asigna importancia de negocio muy alta y riesgo técnico alto. QA-03 ocupa el primer lugar por el criterio de desempate de integridad y seguridad.
- **Riesgo o incertidumbre:** el sistema podría aceptar como autor a quien figura en la solicitud aunque otra persona la haya enviado. El administrador perdería la posibilidad de reconstruir quién cerró el reporte.

### 2.1 Escenario del atributo de calidad

| Parte | Descripción del equipo |
|---|---|
| Fuente del estímulo | Técnico identificado o usuario institucional sin privilegios administrativos. |
| Estímulo | Intenta consultar un caso ajeno, terminarlo o cancelarlo sin permiso, o manipular la identidad o la especialidad enviada para obtener acceso. |
| Artefacto | Autorización de incidentes, estado del reporte, historial y registro de intentos. |
| Entorno | Operación normal, con sesión iniciada y solicitudes directas a la API sobre datos simulados. |
| Respuesta | El sistema excluye los casos que no se pueden consultar, deniega las operaciones individuales prohibidas, informa la falta de permiso y registra el intento con usuario, fecha y hora. Conserva el estado y el historial de negocio. Cada cambio permitido queda asociado a su autor. |
| Medida de respuesta | Bloquear 100 de 100 intentos no autorizados, con cero cambios indebidos. Registrar el 100 % de las transiciones válidas con fecha, hora y usuario. |

### 2.2 Requerimiento funcional o restricción como driver principal

No aplica. El driver principal es QA-03. Los casos de uso y las restricciones de apoyo se detallan en el paso 3.

### 2.3 ¿Por qué se toma este driver ahora?

QA-01 y QA-03 comparten la misma valoración. Un cierre indebido puede sacar de atención una falla que aún afecta a un aula. Antes de optimizar tiempos, el equipo necesita definir quién puede cerrar el caso y cómo comprobar la autoría. Esta decisión condiciona las entradas de la API, las consultas y la escritura del historial. Posponerla obligaría a revisar los tres puntos.

## 3. Elemento que se va a descomponer

- **Elemento elegido:** los servicios de consulta y actualización de incidentes del monolito en capas.
- **Responsabilidad actual:** en la versión base, [el listado](../../src/application/ListIncidentsService.ts) devuelve todos los casos si se omite el código del técnico. [El historial](../../src/application/GetIncidentHistoryService.ts) solo recibe el identificador del incidente. [La actualización](../../src/application/UpdateIncidentStatusService.ts) verifica rol, asignación y especialidad a partir de `specialistCode`, proporcionado por el cliente. [El repositorio](../../src/persistence/PostgresIncidentRepository.ts) ya escribe el cambio y su historial en una sentencia SQL.
- **Motivo de selección:** las tres operaciones identifican al solicitante de forma distinta. El control de una actualización pierde eficacia si el cliente puede elegir la identidad que se evalúa.
- **Drivers asociados:** [CU-01 y CU-04](../contexto.md#casos-de-uso-primarios) vinculan la identidad validada con el cambio de estado. [R-03 y R-04](../contexto.md#restricciones-y-reglas-conocidas) delimitan los permisos del técnico y el uso de una base institucional simulada.

**Precisiones sobre R-03.** La Parte 2 resume la regla por especialidad. Para distinguir lectura de escritura se toma la formulación detallada de `docs/contexto.md` de la rama base. Consultar requiere coincidencia de especialidad **o** asignación. Modificar requiere ambas. Se propone aplicar al historial el mismo alcance de lectura del incidente. Se conservan las medidas de QA-03.

## 4. Concepto de diseño seleccionado

- **Patrón, táctica o principio:** separar la identificación, la autorización por recurso y la persistencia mediante puertos y adaptadores. Denegar por defecto las operaciones sin permiso explícito.
- **Cómo responde al driver:** la sesión identifica al actor ([ADR-001](../adr/ADR-001-identidad-de-sesion.md)). Una política común compara sus atributos con el caso y la operación ([ADR-002](../adr/ADR-002-permisos-por-incidente.md)). La persistencia confirma el cambio junto con su evidencia ([ADR-003](../adr/ADR-003-historial-atomico.md)).
- **Alternativa considerada:** verificar los permisos en cada controlador HTTP. Acorta el flujo inicial, pero obliga a repetir las reglas y deja sin protección a un consumidor que invoque directamente el servicio.
- **Compromiso aceptado:** resolver la sesión y comprobar los datos vigentes añade consultas. A cambio, el permiso puede probarse sin Express y el historial conserva la autoría incluso si cambia el cliente.

## 5. Diseño propuesto del módulo

- **Nombre del módulo:** Autorización y seguimiento de incidentes.
- **Responsabilidad principal:** controlar las consultas y transiciones de cada incidente para preservar la confidencialidad y la autoría de los cambios.
- **Límites:** Usuarios valida la identidad y administra sesiones. El módulo de incidentes conserva la asignación y define las reglas de transición. La presentación traduce solicitudes y errores HTTP.
- **Información interna que oculta:** combinación de permisos, criterios de filtrado, comprobación del estado vigente y estrategia para guardar evidencias.
- **Elementos internos propuestos:**

| Elemento interno | Responsabilidad | Colabora con / depende de |
|---|---|---|
| Servicio de acceso a incidentes | Coordinar las tres operaciones y solicitar la identidad vigente. | Puerto de sesión de Usuarios, política de acceso y repositorios. |
| Política de acceso | Calcular el alcance de lectura y decidir si el actor puede modificar el caso. | Rol, identificador, especialidad, asignación y operación. |
| Coordinador de transiciones | Comprobar estado de origen, destino y justificación después de autorizar. | Reglas de [dominio](../../src/domain/incident.ts) y puerto de escritura. |
| Puerto de incidentes y adaptador PostgreSQL | Filtrar consultas y confirmar el cambio con su historial en una unidad atómica. | Contrato de incidentes y tablas de incidentes e historial. |
| Puerto de auditoría de acceso | Guardar los rechazos separados de las transiciones reales. | Adaptador de auditoría con identificador interno del actor, operación, recurso, motivo y fecha/hora. |

### 5.1 Interfaz y colaboración

**Entradas y salidas propuestas.** Las tres operaciones reciben un contexto de sesión que el servidor resuelve. El cuerpo de la petición deja de determinar la identidad. Se mantienen las rutas del [contrato base](../openapi.yaml).

| Operación expuesta | Entrada adicional | Salida correcta |
|---|---|---|
| `listarVisibles` · `GET /api/incidents` | Ninguna. El servidor deriva el filtro del técnico. | 200 y lista de incidentes permitidos, posiblemente vacía. |
| `consultarHistorial` · `GET /api/incidents/{id}/history` | Identificador UUID del incidente. | 200 y secuencia de cambios autorizada, ordenada por fecha y hora. |
| `cambiarEstado` · `PATCH /api/incidents/{id}/status` | UUID, estado destino y justificación de texto cuando corresponda. | 200 e incidente actualizado después de confirmar la escritura. |

- **Dependencias permitidas:** contratos de identidad, incidentes y auditoría, junto con las reglas puras del dominio. El adaptador SQL implementa los contratos de persistencia.
- **Dependencias que deben evitarse:** el dominio desconoce Express y PostgreSQL. Los controladores no consultan tablas ni deciden permisos. La política no administra sesiones.
- **Flujo principal de colaboración:**

1. El controlador recibe la petición y entrega al servicio el contexto de sesión y los datos de la operación. Usuarios resuelve el actor. Una sesión ausente, vencida o revocada produce 401. Si el cuerpo intenta indicar la identidad del técnico, el servicio rechaza ese campo con 400.
2. Para listar, la política deriva el filtro de R-03 y el repositorio devuelve únicamente los casos visibles. En las operaciones individuales, el servicio carga el incidente por UUID. Si no existe, devuelve 404.
3. La política comprueba el permiso concreto. Si lo deniega, el servicio registra el intento y responde 403. Si autoriza la lectura, devuelve el historial.
4. Para una actualización autorizada, el coordinador valida la transición. Exige motivo para `Pausado` y `Cancelado` e impide salir de `Terminado` o `Cancelado`. Una transición inválida produce 400.
5. El adaptador comprueba que el estado, la asignación y la especialidad siguen vigentes al escribir. Si cambiaron, descarta la escritura y devuelve un conflicto (409). Si falla el historial, revierte el cambio.
6. Tras confirmar ambos registros, el servicio entrega al controlador el incidente actualizado. El autor procede de la sesión.

## 6. Verificación del driver y refinamiento

**Método propuesto.** Ampliar las [pruebas HTTP existentes](../../tests/SgmApi.test.ts) y contrastar sus resultados con PostgreSQL usando datos ficticios. Las siguientes cifras son criterios de aceptación pendientes de ejecución.

| Prueba | Procedimiento | Evidencia y resultado esperado |
|---|---|---|
| Permisos de escritura | Preparar 100 solicitudes válidas en formato, 25 por perfil: usuario sin rol técnico, técnico de la misma especialidad sin asignación, técnico asignado con especialidad discordante y técnico sin ninguna coincidencia. Usar casos en `Asignado` y solicitar `Terminado`. | 100 respuestas 403, 100 rechazos auditados con actor y momento, ningún cambio de estado y ninguna fila nueva en el historial de transiciones. |
| Autoría de cambios válidos | Con el titular correcto, pasar un caso de `Asignado` a `En proceso`, luego a `Pausado`, reanudarlo y terminarlo. Cancelar un segundo caso asignado. Incluir los dos motivos. | 5 cambios confirmados y 5 filas, una por cambio, con origen, destino, fecha, hora y autor correctos. Cobertura de auditoría de 5/5, equivalente al 100 %. |
| Consulta y manipulación | Comparar listado e historial con la misma matriz de permisos. Repetir sin sesión y con un código de tercero en el cuerpo de una actualización con sesión válida. | Cero casos fuera del alcance. Historial ajeno denegado con 403, sesión ausente con 401 y campo de identidad no admitido con 400. |
| Integridad | Omitir el motivo de pausa o cancelación, simular un fallo al insertar el historial y enviar dos cambios incompatibles sobre el mismo estado inicial. | Rechazar los motivos ausentes. Ante el fallo, conservar el estado inicial. De los cambios concurrentes, confirmar solo uno con su única entrada de historial. |

- **Reglas derivadas:** aplicar R-03 en cada operación, usar únicamente identidades simuladas (R-04) y exigir que todo cambio de CU-04 tenga su registro correspondiente.
- **Riesgos abiertos:** confirmar con mantenimiento cómo tratar asignaciones cuya especialidad cambie y acordar qué hacer si el registro de rechazos no está disponible. En ningún caso se concede acceso por ese fallo.
- **Próximo refinamiento:** revisar la reasignación de técnicos porque puede alterar el permiso entre la consulta del incidente y el intento de cierre.

## 7. Resumen de la iteración

El equipo priorizó QA-03 porque un cierre indebido puede ocultar una falla que todavía afecta a estudiantes y docentes. Al revisar los servicios de incidentes encontramos que el listado y la actualización aceptan un código del cliente, mientras que el historial se consulta solo con el identificador del caso. Proponemos reunir la autorización de estas operaciones en un módulo que reciba la identidad de una sesión validada y aplique una política común. El técnico podrá consultar los casos de su especialidad o los que tenga asignados. Para modificarlos deberá cumplir ambas condiciones. El módulo comprobará las transiciones y guardará cada cambio junto con su historial. Los intentos rechazados se registrarán por separado para distinguirlos de las acciones que modificaron el reporte. La verificación combinará cien solicitudes sin permiso con una secuencia de cambios válidos. Se contrastarán las respuestas de la API con el estado almacenado y los registros de auditoría para comprobar el bloqueo y la autoría.

## 8. Trazabilidad

| Driver (ID) | Decisión de diseño | Módulo / interfaz afectada | ADR que la registra | Evidencia de verificación |
|---|---|---|---|---|
| QA-03, CU-01, R-04 | Resolver la identidad en el servidor. | Usuarios y puerto de sesión | [ADR-001](../adr/ADR-001-identidad-de-sesion.md) | Rechazo de sesión vencida y de identidad enviada en el cuerpo. |
| QA-03, R-03, CU-04 | Distinguir lectura y escritura por incidente. | Política de acceso y tres operaciones | [ADR-002](../adr/ADR-002-permisos-por-incidente.md) | 100/100 denegaciones y consultas limitadas al alcance permitido. |
| QA-03, CU-04 | Confirmar estado e historial juntos y separar rechazos. | Escritura de incidentes y auditoría | [ADR-003](../adr/ADR-003-historial-atomico.md) | 5/5 transiciones trazables, 100 rechazos registrados y reversión ante fallo. |

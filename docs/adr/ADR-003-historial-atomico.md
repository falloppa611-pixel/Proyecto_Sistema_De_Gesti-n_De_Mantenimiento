# Registro de decisión arquitectónica (ADR)

## ADR-003 · Confirmar cada transición junto con su historial

- **Estado:** Propuesta
- **Fecha:** 2026-12-30
- **Responsables:** Equipo 1 del SGM
- **Iteración ADD relacionada:** [Iteración 1](../add/iteracion-1.md)
- **Módulos relacionados:** Autorización y seguimiento de incidentes y persistencia PostgreSQL.
- **Drivers relacionados:** QA-03 y CU-04.

## 1. Contexto

### Problema que requiere una decisión

Si un técnico pausa un reporte, el administrador necesita saber quién lo hizo, cuándo y por qué. La versión base ya actualiza el estado e inserta su historial en una sentencia. Sin embargo, la actualización localiza la fila solo por identificador y recibe el estado anterior desde la aplicación. Dos solicitudes que leyeron el mismo estado podrían dejar una secuencia incoherente. Un intento rechazado tampoco constituye una transición.

### Drivers y restricciones

- **QA-03:** conservar fecha, hora y autor para el 100 % de los cambios válidos y registrar los intentos sin permiso.
- **CU-04:** guardar estado anterior, estado nuevo y justificación obligatoria al pausar o cancelar.
- **Supuesto:** incidentes e historial permanecen en la misma base PostgreSQL del prototipo, por lo que pueden participar en una transacción local.

### Consecuencia de no decidir

El historial podría atribuir dos cambios al mismo estado de origen o mezclar una denegación con un cambio real. En ambos casos resultaría difícil reconstruir la secuencia de atención.

## 2. Alternativas consideradas

| Alternativa | Cómo funcionaría | Ventajas respecto a los drivers | Costos, riesgos o límites |
|---|---|---|---|
| A. Escritura atómica condicionada | Comprobar la vigencia de los datos y escribir estado e historial dentro de la misma transacción. Registrar los rechazos por separado. | CU-04 queda documentado al responder. Si falta la evidencia, el cambio se revierte. | Mantiene recursos ocupados durante la escritura y exige resolver conflictos entre cambios simultáneos. |
| B. Historial diferido | Guardar el cambio y un evento pendiente en una transacción. Otro proceso genera el historial a partir del evento. | Permite reintentar la generación del historial y reduce el trabajo inmediato si hay varios consumidores. | El historial puede estar incompleto al consultar tras el cierre. Para acreditar QA-03 habría que controlar retrasos, duplicados y eventos pendientes. |

## 3. Decisión

**Se decide:** proponer la opción A. El adaptador comprobará el estado de origen, la asignación y la especialidad vigentes en la transacción. Solo una actualización efectiva producirá una fila de historial. Esta incluirá incidente, autor resuelto por la [ADR-001](ADR-001-identidad-de-sesion.md), ambos estados, marca temporal de la base y motivo cuando corresponda.

Los rechazos de la [política de acceso](ADR-002-permisos-por-incidente.md) se guardarán en un registro independiente con actor, recurso, operación, motivo y momento del intento. Una denegación no modifica el historial del incidente.

**Justificación:** la lectura inmediata del historial permite confirmar la trazabilidad de CU-04 con la misma base que ya utiliza el equipo. Se acepta que una solicitud en conflicto tenga que volver a consultar el caso antes de intentar otro cambio.

## 4. Consecuencias

### Positivas

- Cada transición confirmada tiene una única evidencia consultable. El administrador puede distinguir un cierre autorizado de un intento rechazado.

### Costos o consecuencias negativas

- Una falla al guardar el historial impide confirmar el cambio. El registro de rechazos exige almacenamiento y permisos de consulta separados.

### Riesgos y mitigaciones

| Riesgo | Mitigación / responsable |
|---|---|
| Dos técnicos o dos solicitudes intentan modificar la misma versión del caso. | Persistencia comprobará los datos bajo control transaccional y devolverá un conflicto si dejaron de coincidir. |
| Un fallo en la auditoría de acceso oculta una denegación. | El equipo de aplicación mantendrá el bloqueo y notificará el fallo operativo. La prueba de auditoría quedará incumplida si falta el registro. |

## 5. Verificación y condiciones para revisar la decisión

- **Evidencia para comprobarla:** comparar las filas de incidentes e historial antes y después de las cinco transiciones del paso 6. Simular un fallo de inserción y dos cambios concurrentes desde el mismo estado. Contrastar los rechazos con la auditoría de acceso.
- **Resultado esperado:** 5 de 5 cambios con autor, fecha, hora y estados correctos, incluidos los dos motivos exigidos. Cero cambios parciales al provocar el fallo. En concurrencia, un cambio confirmado y un conflicto 409. Los 100 rechazos generan 100 registros de acceso y cero transiciones.
- **Se revisará esta ADR si:** el historial migra a otro almacenamiento, se exige auditoría externa o la contención observada impide procesar los cambios durante la operación habitual.

## 6. Trazabilidad y referencias

- **Drivers:** [QA-03](../contexto.md#escenarios-de-calidad) y [CU-04](../contexto.md#casos-de-uso-primarios).
- **Sección de la iteración ADD:** [paso 5.1, confirmación de la transición](../add/iteracion-1.md#51-interfaz-y-colaboración) y [paso 6, pruebas de integridad](../add/iteracion-1.md#6-verificación-del-driver-y-refinamiento).
- **Archivos afectados o previstos:** [PostgresIncidentRepository.ts](../../src/persistence/PostgresIncidentRepository.ts), [contratos de repositorio](../../src/domain/repositories.ts) y [esquema de datos](../../db/init/001_create_sgm.sql).
- **Fuentes consultadas:** Criterio 1, Parte 2 del SGM, pp. 4 y 9, y [bitácora del incremento 4](../bitacora.md#incremento-4--cu-04-actualización-de-estado-e-historial-auditable).

# Eventos de incidente, contrato versión 1

Tipos: `IncidenteCreado` y `EstadoIncidenteActualizado`.

| Campo | Significado |
|---|---|
| eventId | Identificador estable del evento; debe conservarse en reintentos. |
| type | Tipo de evento. |
| schemaVersion | Versión del contrato, actualmente 1. |
| occurredAt | Fecha y hora con zona horaria. |
| data.incidentId | Reporte propietario del evento. |
| data.reporterId | Usuario destinatario de la futura notificación. |
| data.assignedSpecialistId | Técnico asignado o null. |
| data.status | Estado del reporte al producirse el evento. |
| data.incidentVersion | Versión del reporte correspondiente al evento. |

El JSON Schema está en `incident-event.v1.schema.json`. El validador puro
está en `src/shared/domain/incident-events.ts`. Los formatos no soportados
deberán rechazarse por el consumidor, sin confirmar un procesamiento exitoso.

El publicador futuro enviará el payload guardado, conservando eventId.
No generará un identificador nuevo al reintentar una publicación. El consumidor
deberá evitar duplicar efectos al recibir de nuevo un eventId.

La fila del outbox y su creación atómica ya existen. La publicación,
confirmación, reentrega y deduplicación del consumidor siguen pendientes.

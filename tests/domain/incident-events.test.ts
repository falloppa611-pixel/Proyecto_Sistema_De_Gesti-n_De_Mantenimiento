import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseIncidentEvent, IncidentEvent } from '../../src/shared/domain/incident-events';

function valid(): IncidentEvent {
  return { eventId: randomUUID(), type: 'IncidenteCreado', schemaVersion: 1,
    occurredAt: new Date().toISOString(), data: { incidentId: randomUUID(), reporterId: randomUUID(),
      assignedSpecialistId: null, status: 'En espera', incidentVersion: 1 } };
}

describe('Contrato de eventos versión 1', () => {
  it('acepta la creación y el cambio de estado y conserva el identificador', () => {
    const event = valid();
    expect(parseIncidentEvent(event).eventId).toBe(event.eventId);
    expect(parseIncidentEvent({ ...event, type: 'EstadoIncidenteActualizado' }).schemaVersion).toBe(1);
  });

  it('rechaza versiones desconocidas, campos inesperados y datos incompletos', () => {
    const event = valid();
    for (const malformed of [
      null, { ...event, schemaVersion: 2 }, { ...event, type: 'OtroEvento' },
      { ...event, password: 'unexpected' }, { ...event, eventId: 'invalid' },
      { ...event, occurredAt: 'invalid' }, { ...event, data: { ...event.data, incidentVersion: 0 } },
      { ...event, data: { ...event.data, reporterId: '' } }, { ...event, data: { ...event.data, status: 'Resuelto' } },
    ]) expect(() => parseIncidentEvent(malformed)).toThrow();
  });
});

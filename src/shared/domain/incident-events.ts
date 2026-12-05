import { ValidationError } from './errors';

export const EVENT_TYPES = ['IncidenteCreado', 'EstadoIncidenteActualizado'] as const;
export type IncidentEventType = (typeof EVENT_TYPES)[number];
export const EVENT_STATUSES = ['Asignado', 'En espera', 'En proceso', 'Pausado', 'Terminado', 'Cancelado'] as const;

export interface IncidentEvent {
  eventId: string;
  type: IncidentEventType;
  schemaVersion: 1;
  occurredAt: string;
  data: {
    incidentId: string;
    reporterId: string;
    assignedSpecialistId: string | null;
    status: (typeof EVENT_STATUSES)[number];
    incidentVersion: number;
  };
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function exactKeys(value: Record<string, unknown>, keys: string[]) {
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

/** Pure validation shared with the future event consumer. */
export function parseIncidentEvent(value: unknown): IncidentEvent {
  if (!object(value) || !exactKeys(value, ['eventId', 'type', 'schemaVersion', 'occurredAt', 'data']) ||
    typeof value.eventId !== 'string' || !uuid.test(value.eventId) ||
    !EVENT_TYPES.includes(value.type as IncidentEventType) || value.schemaVersion !== 1 ||
    typeof value.occurredAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value.occurredAt) ||
    !Number.isFinite(Date.parse(value.occurredAt)) || !object(value.data)) {
    throw new ValidationError('Evento de incidente no válido o de versión no soportada.', 'INVALID_EVENT');
  }
  const data = value.data;
  if (!exactKeys(data, ['incidentId', 'reporterId', 'assignedSpecialistId', 'status', 'incidentVersion']) ||
    typeof data.incidentId !== 'string' || !uuid.test(data.incidentId) ||
    typeof data.reporterId !== 'string' || !uuid.test(data.reporterId) ||
    !(data.assignedSpecialistId === null || typeof data.assignedSpecialistId === 'string' && uuid.test(data.assignedSpecialistId)) ||
    !EVENT_STATUSES.includes(data.status as any) || !Number.isSafeInteger(data.incidentVersion) ||
    (data.incidentVersion as number) < 1 || (data.incidentVersion as number) > 2147483647) {
    throw new ValidationError('Datos de evento no válidos.', 'INVALID_EVENT');
  }
  return value as unknown as IncidentEvent;
}

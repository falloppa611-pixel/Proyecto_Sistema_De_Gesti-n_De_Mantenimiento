import type { Priority } from '../../../shared/domain/priority';
export type { Priority } from '../../../shared/domain/priority';

export const SEVERITIES = ['baja', 'media', 'alta', 'critica'] as const;

export type Severity = (typeof SEVERITIES)[number];

/** La prioridad usa la misma escala que la gravedad del incidente. */
// Priority is shared with the catalog through a pure domain type.

export const INCIDENT_STATUSES = [
  'Asignado',
  'En espera',
  'En proceso',
  'Pausado',
  'Terminado',
  'Cancelado',
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** Estados que un técnico puede fijar mediante CU-04. */
export const UPDATABLE_INCIDENT_STATUSES = [
  'En proceso',
  'Pausado',
  'Terminado',
  'Cancelado',
] as const;

export type UpdatableIncidentStatus = (typeof UPDATABLE_INCIDENT_STATUSES)[number];

export const TERMINAL_STATUSES: readonly IncidentStatus[] = ['Terminado', 'Cancelado'];

const PRIORITY_RANK: Record<Priority, number> = {
  baja: 1,
  media: 2,
  alta: 3,
  critica: 4,
};

const ALLOWED_TRANSITIONS: Record<IncidentStatus, readonly IncidentStatus[]> = {
  Asignado: ['En proceso', 'Pausado', 'Terminado', 'Cancelado'],
  'En espera': ['En proceso', 'Pausado', 'Terminado', 'Cancelado'],
  'En proceso': ['Pausado', 'Terminado', 'Cancelado'],
  Pausado: ['En proceso', 'Terminado', 'Cancelado'],
  Terminado: [],
  Cancelado: [],
};

export function isSeverity(value: unknown): value is Severity {
  return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value);
}

export function isIncidentStatus(value: unknown): value is IncidentStatus {
  return typeof value === 'string' && (INCIDENT_STATUSES as readonly string[]).includes(value);
}

export function isUpdatableIncidentStatus(value: unknown): value is UpdatableIncidentStatus {
  return (
    typeof value === 'string' &&
    (UPDATABLE_INCIDENT_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Regla de clasificación del SGM: la prioridad final nunca es menor que la
 * prioridad por defecto de la categoría ni que la gravedad reportada.
 */
export function calculatePriority(severity: Severity, defaultPriority: Priority): Priority {
  return PRIORITY_RANK[severity] >= PRIORITY_RANK[defaultPriority] ? severity : defaultPriority;
}

export function requiresJustification(status: IncidentStatus): boolean {
  return status === 'Pausado' || status === 'Cancelado';
}

export function isTerminalStatus(status: IncidentStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function canTransition(from: IncidentStatus, to: IncidentStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface Incident {
  id: string;
  version: number;
  reporterId: string;
  reporterCode: string;
  reporterName: string;
  location: string;
  categoryId: number;
  categoryName: string;
  categorySubcategory: string;
  categorySpecialty: string;
  severity: Severity;
  priority: Priority;
  description: string;
  status: IncidentStatus;
  assignedSpecialistId: string | null;
  assignedSpecialistCode: string | null;
  assignedSpecialistName: string | null;
  notificationMessage: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IncidentHistoryEntry {
  id: number;
  incidentId: string;
  changedById: string;
  changedByCode: string;
  changedByName: string;
  previousStatus: IncidentStatus;
  newStatus: IncidentStatus;
  justification: string | null;
  changedAt: Date;
}

export type IncidentListFilter =
  | { specialty: string; specialistId: string; reporterId?: never }
  | { reporterId: string; specialty?: never; specialistId?: never };

export interface UpdateIncidentStatusRecord {
  incidentId: string;
  expectedVersion: number;
  newStatus: IncidentStatus;
  changedBy: string;
  previousStatus: IncidentStatus;
  justification: string | null;
}

export interface CreateIncidentInput {
  reporterCode: unknown;
  location: unknown;
  categoryId: unknown;
  severity: unknown;
  description: unknown;
}

export interface UpdateIncidentStatusInput {
  expectedVersion: unknown;
  specialistCode: unknown;
  status: unknown;
  justification: unknown;
}

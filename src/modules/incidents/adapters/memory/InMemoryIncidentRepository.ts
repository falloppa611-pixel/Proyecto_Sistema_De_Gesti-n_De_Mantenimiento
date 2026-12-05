import { randomUUID } from 'node:crypto';
import { incidentEvent } from '../../domain/events';
import type { IncidentEvent } from '../../../../shared/domain/incident-events';
import type { UserRepository } from '../../../users';
import type {
  Incident,
  IncidentHistoryEntry,
  IncidentListFilter,
  UpdateIncidentStatusRecord,
} from '../../domain/incident';
import type { IncidentRepository } from '../../domain/IncidentRepository';

/** Alternative adapter for demonstrations. Its incident data is ephemeral. */
export class InMemoryIncidentRepository implements IncidentRepository {
  private readonly incidents = new Map<string, Incident>();
  private readonly history: IncidentHistoryEntry[] = [];
  private readonly events: IncidentEvent[] = [];

  constructor(private readonly users: UserRepository) {}

  async create(incident: Incident): Promise<Incident> {
    this.incidents.set(incident.id, structuredClone(incident));
    this.events.push(incidentEvent(incident, randomUUID(), 'IncidenteCreado'));
    return structuredClone(incident);
  }

  async findById(id: string): Promise<Incident | null> {
    const incident = this.incidents.get(id);
    return incident ? structuredClone(incident) : null;
  }

  async findAll(filter?: IncidentListFilter): Promise<Incident[]> {
    return [...this.incidents.values()]
      .filter((incident) => !filter || (filter.reporterId ? incident.reporterId === filter.reporterId :
        incident.categorySpecialty === filter.specialty && incident.assignedSpecialistId === filter.specialistId))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
      .map((incident) => structuredClone(incident));
  }

  async updateStatus(record: UpdateIncidentStatusRecord): Promise<Incident | null> {
    // Resolve the external reference before mutating either collection.
    const changedBy = await this.users.findById(record.changedBy);
    const incident = this.incidents.get(record.incidentId);
    if (!incident || incident.version !== record.expectedVersion || incident.status !== record.previousStatus) return null;

    const now = new Date();
    const updated: Incident = { ...incident, status: record.newStatus, version: incident.version + 1, updatedAt: now };
    this.incidents.set(incident.id, updated);
    this.history.push({
      id: this.history.length + 1,
      incidentId: incident.id,
      changedById: record.changedBy,
      changedByCode: changedBy?.institutionalCode ?? '',
      changedByName: changedBy?.fullName ?? '',
      previousStatus: record.previousStatus,
      newStatus: record.newStatus,
      justification: record.justification,
      changedAt: now,
    });
    this.events.push(incidentEvent(updated, randomUUID(), 'EstadoIncidenteActualizado'));
    return structuredClone(updated);
  }

  async pendingEvents(): Promise<IncidentEvent[]> {
    return structuredClone(this.events);
  }

  async findHistory(incidentId: string): Promise<IncidentHistoryEntry[]> {
    return structuredClone(this.history.filter((entry) => entry.incidentId === incidentId));
  }
}

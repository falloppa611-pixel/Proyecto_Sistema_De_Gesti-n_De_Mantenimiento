import type { Incident, IncidentHistoryEntry, IncidentListFilter, UpdateIncidentStatusRecord } from './incident';

export interface IncidentRepository {
  create(incident: Incident): Promise<Incident>;
  findById(id: string): Promise<Incident | null>;
  findAll(filter?: IncidentListFilter): Promise<Incident[]>;
  updateStatus(record: UpdateIncidentStatusRecord): Promise<Incident | null>;
  findHistory(incidentId: string): Promise<IncidentHistoryEntry[]>;
}

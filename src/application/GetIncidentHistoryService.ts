import { NotFoundError } from '../domain/errors';
import { IncidentHistoryEntry } from '../domain/incident';
import { IncidentRepository } from '../domain/repositories';
import { requiredUuid } from './validation';

export class GetIncidentHistoryService {
  constructor(private readonly incidents: IncidentRepository) {}

  async execute(incidentId: unknown): Promise<IncidentHistoryEntry[]> {
    const id = requiredUuid(incidentId, 'id');
    const incident = await this.incidents.findById(id);
    if (!incident) {
      throw new NotFoundError(`No existe el incidente ${id}.`);
    }
    return this.incidents.findHistory(id);
  }
}

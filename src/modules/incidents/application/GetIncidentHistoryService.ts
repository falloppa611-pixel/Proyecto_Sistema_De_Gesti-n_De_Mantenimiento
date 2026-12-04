import { NotFoundError } from '../../../shared/domain/errors';
import { IncidentHistoryEntry } from '../domain/incident';
import type { IncidentRepository } from '../domain/IncidentRepository';
import { requiredUuid } from '../../../shared/application/validation';

/**
 * QA-03: devuelve el historial auditable de cambios de estado con fecha, hora
 * y usuario que realizó el cambio.
 */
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

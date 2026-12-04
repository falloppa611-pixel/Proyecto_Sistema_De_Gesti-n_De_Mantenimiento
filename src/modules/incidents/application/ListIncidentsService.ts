import { ForbiddenError, NotFoundError } from '../../../shared/domain/errors';
import { Incident } from '../domain/incident';
import type { IncidentRepository } from '../domain/IncidentRepository';
import type { UserRepository } from '../../users/index';
import { requiredText } from '../../../shared/application/validation';

/**
 * Lista incidentes. Cuando se recibe `specialistCode`, aplica la regla R-03:
 * el técnico solo ve los incidentes de su especialidad o los asignados a él.
 */
export class ListIncidentsService {
  constructor(
    private readonly users: UserRepository,
    private readonly incidents: IncidentRepository,
  ) {}

  async execute(specialistCode?: unknown): Promise<Incident[]> {
    if (specialistCode === undefined || specialistCode === null || specialistCode === '') {
      return this.incidents.findAll();
    }

    const code = requiredText(specialistCode, 'specialistCode', 40);
    const specialist = await this.users.findByInstitutionalCode(code);
    if (!specialist) {
      throw new NotFoundError(`No existe un usuario institucional con el código ${code}.`);
    }
    if (specialist.role !== 'tecnico') {
      throw new ForbiddenError(`El usuario ${code} no es un técnico.`);
    }
    if (!specialist.specialty) {
      throw new ForbiddenError(`El técnico ${code} no tiene una especialidad configurada.`);
    }

    return this.incidents.findAll({
      specialty: specialist.specialty,
      specialistId: specialist.id,
    });
  }
}

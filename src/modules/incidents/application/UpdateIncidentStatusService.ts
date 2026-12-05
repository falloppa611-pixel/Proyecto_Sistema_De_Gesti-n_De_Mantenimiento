import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../shared/domain/errors';
import {
  canTransition,
  isTerminalStatus,
  isUpdatableIncidentStatus,
  requiresJustification,
  UPDATABLE_INCIDENT_STATUSES,
  Incident,
} from '../domain/incident';
import type { IncidentRepository } from '../domain/IncidentRepository';
import type { UserRepository } from '../../users/index';
import {
  ensureObject,
  optionalText,
  rejectUnexpectedFields,
  requiredText,
  requiredUuid,
  requiredPositiveInteger,
} from '../../../shared/application/validation';

/**
 * CU-04: actualizar el estado de un incidente. Solo el técnico asignado y de
 * la especialidad correspondiente puede hacerlo (R-03 / QA-03). Los estados
 * Pausado y Cancelado exigen justificación y toda transición queda auditada.
 */
export class UpdateIncidentStatusService {
  constructor(
    private readonly users: UserRepository,
    private readonly incidents: IncidentRepository,
  ) {}

  async execute(incidentId: unknown, input: unknown): Promise<Incident> {
    const id = requiredUuid(incidentId, 'id');

    const body = ensureObject(input);
    rejectUnexpectedFields(body, ['specialistCode', 'status', 'justification', 'expectedVersion']);

    const expectedVersion = requiredPositiveInteger(body.expectedVersion, 'expectedVersion');
    const specialistCode = requiredText(body.specialistCode, 'specialistCode', 40);

    if (!isUpdatableIncidentStatus(body.status)) {
      throw new ValidationError(
        `status debe ser uno de: ${UPDATABLE_INCIDENT_STATUSES.join(', ')}.`,
      );
    }
    const newStatus = body.status;

    const justification = optionalText(body.justification, 'justification', 1000);
    if (requiresJustification(newStatus) && !justification) {
      throw new ValidationError(
        `justification es obligatoria cuando el estado es ${newStatus}.`,
      );
    }

    const incident = await this.incidents.findById(id);
    if (!incident) {
      throw new NotFoundError(`No existe el incidente ${id}.`);
    }

    const specialist = await this.users.findByInstitutionalCode(specialistCode);
    if (!specialist || specialist.role !== 'tecnico') {
      throw new ForbiddenError(`El usuario ${specialistCode} no es un técnico autorizado.`);
    }

    const isAssignedSpecialist = incident.assignedSpecialistId === specialist.id;
    const matchesSpecialty = incident.categorySpecialty === specialist.specialty;
    if (!isAssignedSpecialist || !matchesSpecialty) {
      throw new ForbiddenError(
        'Solo el técnico asignado y de la especialidad del incidente puede actualizar su estado.',
      );
    }

    if (incident.version !== expectedVersion) throw new ConflictError();

    if (isTerminalStatus(incident.status)) {
      throw new ValidationError(
        `El incidente ya está en estado ${incident.status} y no admite más cambios.`,
      );
    }

    if (!canTransition(incident.status, newStatus)) {
      throw new ValidationError(
        `No se permite cambiar de ${incident.status} a ${newStatus}.`,
      );
    }

    const updated = await this.incidents.updateStatus({
      incidentId: id,
      expectedVersion,
      newStatus,
      changedBy: specialist.id,
      previousStatus: incident.status,
      justification,
    });

    if (!updated) throw new ConflictError();

    return updated;
  }
}

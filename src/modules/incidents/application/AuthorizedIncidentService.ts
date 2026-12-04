import type { AuthenticatedIdentity } from '../../../shared/domain/identity';
import { ForbiddenError, NotFoundError } from '../../../shared/domain/errors';
import { ensureObject, requiredText, requiredUuid } from '../../../shared/application/validation';
import type { IncidentRepository } from '../domain/IncidentRepository';
import { canReadIncident } from '../domain/access';
import type { CreateIncidentService } from './CreateIncidentService';
import type { UpdateIncidentStatusService } from './UpdateIncidentStatusService';
import type { ListIncidentsService } from './ListIncidentsService';

/** Application entry point for authenticated HTTP operations. */
export class AuthorizedIncidentService {
  constructor(
    private readonly incidents: IncidentRepository,
    private readonly createIncident: CreateIncidentService,
    private readonly updateIncident: UpdateIncidentStatusService,
    private readonly listIncidents: ListIncidentsService,
  ) {}

  async create(input: unknown, actor: AuthenticatedIdentity) {
    const body = ensureObject(input);
    if (body.reporterCode !== undefined && requiredText(body.reporterCode, 'reporterCode', 40) !== actor.institutionalCode) {
      throw new ForbiddenError('El reportante debe coincidir con el usuario de la sesión.');
    }
    return this.createIncident.execute({ ...body, reporterCode: actor.institutionalCode });
  }

  async list(actor: AuthenticatedIdentity, specialistCode?: unknown) {
    if (actor.role === 'admin') return this.listIncidents.execute(specialistCode);
    if (specialistCode !== undefined && specialistCode !== '' &&
      (actor.role !== 'tecnico' || specialistCode !== actor.institutionalCode)) {
      throw new ForbiddenError('No se permite seleccionar la identidad de otro usuario.');
    }
    if (actor.role === 'tecnico') {
      if (!actor.specialty) throw new ForbiddenError('El técnico no tiene especialidad configurada.');
      return this.incidents.findAll({ specialty: actor.specialty, specialistId: actor.id });
    }
    return this.incidents.findAll({ reporterId: actor.id });
  }

  async update(id: unknown, input: unknown, actor: AuthenticatedIdentity) {
    if (actor.role !== 'tecnico') throw new ForbiddenError('Solo un técnico asignado puede cambiar el estado.');
    const body = ensureObject(input);
    if (body.specialistCode !== undefined && requiredText(body.specialistCode, 'specialistCode', 40) !== actor.institutionalCode) {
      throw new ForbiddenError('El especialista debe coincidir con el usuario de la sesión.');
    }
    return this.updateIncident.execute(id, { ...body, specialistCode: actor.institutionalCode });
  }

  async history(id: unknown, actor: AuthenticatedIdentity) {
    const incidentId = requiredUuid(id, 'id');
    const incident = await this.incidents.findById(incidentId);
    if (!incident) throw new NotFoundError(`No existe el incidente ${incidentId}.`);
    if (!canReadIncident(incident, actor)) throw new ForbiddenError('No tienes permiso para consultar este historial.');
    return this.incidents.findHistory(incidentId);
  }
}

import type { AuthenticatedIdentity } from '../../../shared/domain/identity';
import type { Incident } from './incident';

export function canReadIncident(incident: Incident, actor: AuthenticatedIdentity): boolean {
  if (actor.role === 'admin') return true;
  if (actor.role === 'tecnico') {
    return incident.assignedSpecialistId === actor.id && incident.categorySpecialty === actor.specialty;
  }
  return incident.reporterId === actor.id;
}

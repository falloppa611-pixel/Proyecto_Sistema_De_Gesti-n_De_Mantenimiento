import type { IncidentEvent, IncidentEventType } from '../../../shared/domain/incident-events';
import type { Incident } from './incident';

export function incidentEvent(incident: Incident, eventId: string, type: IncidentEventType): IncidentEvent {
  return {
    eventId, type, schemaVersion: 1,
    occurredAt: (type === 'IncidenteCreado' ? incident.createdAt : incident.updatedAt).toISOString(),
    data: {
      incidentId: incident.id,
      reporterId: incident.reporterId,
      assignedSpecialistId: incident.assignedSpecialistId,
      status: incident.status,
      incidentVersion: incident.version,
    },
  };
}

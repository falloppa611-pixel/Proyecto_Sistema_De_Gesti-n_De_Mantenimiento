import type { IncidentEvent } from '../../../src/shared/domain/incident-events';
import type { NotificationStore } from '../domain/NotificationStore';
export class ReceiveNotificationService {
  constructor(private readonly store: NotificationStore) {}
  async execute(event: IncidentEvent): Promise<void> {
    await this.store.save({ id: event.eventId, recipientId: event.data.reporterId,
      incidentId: event.data.incidentId, incidentVersion: event.data.incidentVersion,
      eventType: event.type, status: event.data.status,
      message: event.type === 'IncidenteCreado' ? `Tu reporte fue registrado. Estado: ${event.data.status}.`
        : `Tu reporte cambió a ${event.data.status}.`,
      occurredAt: new Date(event.occurredAt), createdAt: new Date() });
  }
}

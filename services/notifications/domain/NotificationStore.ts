import type { IncidentEvent } from '../../../src/shared/domain/incident-events';
export interface Notification {
  id: string; recipientId: string; incidentId: string; incidentVersion: number;
  eventType: IncidentEvent['type']; status: IncidentEvent['data']['status'];
  message: string; occurredAt: Date; createdAt: Date;
}
export interface DeliveryDiagnostic { eventId: string; deliveryCount: number; lastDeliveryAt: Date }
export interface NotificationStore {
  save(notification: Notification): Promise<void>;
  listForUser(userId: string, limit?: number, incidentId?: string): Promise<Notification[]>;
  diagnostic(eventId: string): Promise<DeliveryDiagnostic | null>;
}

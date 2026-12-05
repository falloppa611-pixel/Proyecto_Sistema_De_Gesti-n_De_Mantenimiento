import type { Pool } from 'pg';
import type { NotificationStore, Notification, DeliveryDiagnostic } from '../domain/NotificationStore';
interface Row {
  event_id: string; recipient_id: string; incident_id: string; incident_version: number;
  event_type: Notification['eventType']; status: Notification['status']; message: string;
  occurred_at: Date; created_at: Date;
}
export class PostgresNotificationStore implements NotificationStore {
  constructor(private readonly pool: Pool) {}
  async save(notification: Notification): Promise<void> {
    await this.pool.query(`INSERT INTO notifications (event_id, recipient_id, incident_id, incident_version,
      event_type, status, message, occurred_at, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (event_id) DO UPDATE SET delivery_count = notifications.delivery_count + 1,
        last_delivery_at = NOW()`,
    [notification.id, notification.recipientId, notification.incidentId, notification.incidentVersion,
      notification.eventType, notification.status, notification.message, notification.occurredAt, notification.createdAt]);
  }
  async listForUser(userId: string, limit = 100, incidentId?: string): Promise<Notification[]> {
    const result = await this.pool.query<Row>(`SELECT event_id, recipient_id, incident_id, incident_version,
      event_type, status, message, occurred_at, created_at FROM notifications WHERE recipient_id = $1
      ${incidentId === undefined ? '' : 'AND incident_id = $3'}
      ORDER BY occurred_at DESC, incident_version DESC, event_id DESC LIMIT $2`,
    incidentId === undefined ? [userId, limit] : [userId, limit, incidentId]);
    return result.rows.map(row => ({ id: row.event_id, recipientId: row.recipient_id, incidentId: row.incident_id,
      incidentVersion: row.incident_version, eventType: row.event_type, status: row.status, message: row.message,
      occurredAt: row.occurred_at, createdAt: row.created_at }));
  }
  async diagnostic(eventId: string): Promise<DeliveryDiagnostic | null> {
    const result = await this.pool.query<{ event_id: string; delivery_count: number; last_delivery_at: Date }>(
      'SELECT event_id, delivery_count, last_delivery_at FROM notifications WHERE event_id = $1', [eventId]);
    const row = result.rows[0];
    return row ? { eventId: row.event_id, deliveryCount: row.delivery_count, lastDeliveryAt: row.last_delivery_at } : null;
  }
}

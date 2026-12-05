import type { ConfirmChannel } from 'amqplib';
import type { IncidentEvent } from '../../../../shared/domain/incident-events';
import type { EventPublisher } from '../../domain/publishing';
import { declareTopology, EVENT_EXCHANGE, openBroker, type BrokerConnection } from '../../../../shared/adapters/amqp/topology';

export function publishConfirmed(channel: ConfirmChannel, event: IncidentEvent, timeoutMs = 5000): Promise<void> {
  return new Promise((resolve, reject) => {
    let confirmed = false, drained = false, drainSeen = false, called = false, returned = false, settled = false;
    const cleanup = () => {
      clearTimeout(timer); channel.off('return', onReturn); channel.off('close', onClose); channel.off('drain', onDrain);
    };
    const fail = (error: Error) => { if (!settled) { settled = true; cleanup(); reject(error); } };
    const finish = () => {
      if (called && confirmed && drained && !settled) {
        if (returned) fail(new Error('Unrouted event'));
        else { settled = true; cleanup(); resolve(); }
      }
    };
    const onReturn = (message: { properties: { messageId?: string } }) => { if (message.properties.messageId === event.eventId) returned = true; };
    const onClose = () => fail(new Error('Publish channel closed'));
    const onDrain = () => { drainSeen = true; drained = true; finish(); };
    const timer = setTimeout(() => fail(new Error('Publish confirmation timeout')), timeoutMs);
    channel.on('return', onReturn); channel.on('close', onClose); channel.on('drain', onDrain);
    try {
      const writable = channel.publish(EVENT_EXCHANGE,
        event.type === 'IncidenteCreado' ? 'incident.created.v1' : 'incident.status.v1', Buffer.from(JSON.stringify(event)),
        { persistent: true, mandatory: true, contentType: 'application/json', messageId: event.eventId, type: event.type },
        (error: unknown) => { if (error) fail(new Error('Publish not confirmed')); else { confirmed = true; finish(); } });
      drained = writable || drainSeen; called = true; finish();
    } catch { fail(new Error('Publish failed')); }
  });
}

export class RabbitEventPublisher implements EventPublisher {
  private connection?: BrokerConnection;
  private channel?: ConfirmChannel;
  async ensureConnected(): Promise<void> {
    if (this.channel) return;
    const connection = await openBroker();
    connection.on('error', () => undefined);
    connection.on('close', () => { if (this.connection === connection) { this.connection = undefined; this.channel = undefined; } });
    try {
      const channel = await connection.createConfirmChannel();
      channel.on('error', () => undefined);
      channel.on('close', () => { if (this.channel === channel) this.channel = undefined; });
      await declareTopology(channel);
      this.connection = connection; this.channel = channel;
    } catch (error) { await connection.close().catch(() => undefined); throw error; }
  }
  async send(event: IncidentEvent): Promise<void> {
    await this.ensureConnected();
    try { await publishConfirmed(this.channel!, event); }
    catch (error) { await this.close(); throw error; }
  }
  async close(): Promise<void> {
    const connection = this.connection; this.connection = undefined; this.channel = undefined;
    if (connection) await connection.close().catch(() => undefined);
  }
}

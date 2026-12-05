import type { Channel, ConsumeMessage } from 'amqplib';
import { setTimeout as delay } from 'node:timers/promises';
import { declareTopology, NOTIFICATION_QUEUE, openBroker, type BrokerConnection } from '../../../src/shared/adapters/amqp/topology';
import { decodeIncidentEvent } from './eventDecoder';
import type { ReceiveNotificationService } from '../application/ReceiveNotificationService';

export async function handleDelivery(channel: Channel, message: ConsumeMessage,
  receiver: Pick<ReceiveNotificationService, 'execute'>): Promise<'saved' | 'invalid' | 'retry'> {
  let event;
  try { event = decodeIncidentEvent(message.content); }
  catch { channel.reject(message, false); return 'invalid'; }
  try { await receiver.execute(event); }
  catch {
    try { channel.nack(message, false, true); } finally { await channel.close().catch(() => undefined); }
    return 'retry';
  }
  channel.ack(message);
  return 'saved';
}

export class RabbitNotificationConsumer {
  connected = false;
  private stopping = false;
  private running?: Promise<void>;
  private current?: { connection: BrokerConnection; channel: Channel; tag: string };
  private readonly active = new Set<Promise<unknown>>();
  constructor(private readonly receiver: ReceiveNotificationService) {}
  start(): void { this.running ??= this.loop(); }
  private async loop(): Promise<void> {
    let failed = false;
    while (!this.stopping) {
      let connection: BrokerConnection | undefined;
      try {
        connection = await openBroker();
        const currentConnection = connection;
        currentConnection.on('error', () => undefined);
        const closed = new Promise<void>(resolve => currentConnection.once('close', resolve));
        if (this.stopping) { await currentConnection.close(); break; }
        const channel = await currentConnection.createChannel();
        channel.on('error', () => undefined);
        channel.once('close', () => { this.connected = false; void currentConnection.close().catch(() => undefined); });
        await declareTopology(channel); await channel.prefetch(1);
        const { consumerTag } = await channel.consume(NOTIFICATION_QUEUE, message => {
          if (!message) { void channel.close().catch(() => undefined); return; }
          const task = handleDelivery(channel, message, this.receiver)
            .catch(() => currentConnection.close().catch(() => undefined));
          this.active.add(task); void task.finally(() => this.active.delete(task));
        }, { noAck: false });
        this.current = { connection: currentConnection, channel, tag: consumerTag };
        this.connected = true;
        if (failed) console.log('Consumidor de notificaciones recuperado.');
        failed = false;
        await closed;
      } catch {
        if (!failed && !this.stopping) console.error('Consumidor no disponible; se reintentará la conexión.');
        failed = true;
      } finally {
        this.connected = false; this.current = undefined;
        if (connection) await connection.close().catch(() => undefined);
      }
      if (!this.stopping) await delay(500);
    }
  }
  async stop(): Promise<void> {
    if (this.stopping) return; this.stopping = true;
    const current = this.current;
    if (current) {
      await current.channel.cancel(current.tag).catch(() => undefined);
      await Promise.allSettled([...this.active]);
      await current.connection.close().catch(() => undefined);
    }
    await this.running;
  }
}

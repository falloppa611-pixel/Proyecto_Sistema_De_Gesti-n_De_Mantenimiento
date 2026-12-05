import { connect, type Channel } from 'amqplib';
export const EVENT_EXCHANGE = 'sgm.events';
export const NOTIFICATION_QUEUE = 'sgm.notifications.v1';
export const DEAD_EXCHANGE = 'sgm.dead';
export const DEAD_QUEUE = 'sgm.notifications.dead';
export type BrokerConnection = Awaited<ReturnType<typeof connect>>;
export function brokerOptions() {
  return { protocol: 'amqp', hostname: process.env.RABBIT_HOST || '127.0.0.1',
    port: Number(process.env.RABBIT_PORT || 5672), username: process.env.RABBIT_USER || 'sgm',
    password: process.env.RABBIT_PASSWORD || 'SgmRabbitDemo2026', heartbeat: 5 };
}
export async function openBroker(): Promise<BrokerConnection> {
  return connect(brokerOptions(), { timeout: 5000 });
}
export async function declareTopology(channel: Channel): Promise<void> {
  await channel.assertExchange(EVENT_EXCHANGE, 'topic', { durable: true });
  await channel.assertExchange(DEAD_EXCHANGE, 'direct', { durable: true });
  await channel.assertQueue(DEAD_QUEUE, { durable: true });
  await channel.bindQueue(DEAD_QUEUE, DEAD_EXCHANGE, 'dead');
  await channel.assertQueue(NOTIFICATION_QUEUE, { durable: true, arguments: {
    'x-queue-type': 'classic', 'x-dead-letter-exchange': DEAD_EXCHANGE,
    'x-dead-letter-routing-key': 'dead',
  } });
  await channel.bindQueue(NOTIFICATION_QUEUE, EVENT_EXCHANGE, 'incident.#');
}

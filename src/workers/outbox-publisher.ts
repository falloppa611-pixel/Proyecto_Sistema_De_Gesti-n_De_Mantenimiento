import 'dotenv/config';
import { setTimeout as delay } from 'node:timers/promises';
import { createCorePool } from '../shared/adapters/postgres/corePool';
import { PostgresOutboxStore } from '../modules/incidents/adapters/postgres/PostgresOutboxStore';
import { RabbitEventPublisher } from '../modules/incidents/adapters/amqp/RabbitEventPublisher';
import { PublishOutboxService } from '../modules/incidents/application/PublishOutboxService';

const pool = createCorePool();
const publisher = new RabbitEventPublisher();
const service = new PublishOutboxService(new PostgresOutboxStore(pool), publisher);
let stopping = false;
async function run() {
  let failed = false;
  while (!stopping) {
    try {
      await publisher.ensureConnected();
      const sent = await service.publishOnce();
      if (failed) { console.log('Publicador de outbox recuperado.'); failed = false; }
      if (!sent) await delay(200);
    } catch {
      if (!failed) { console.error('Publicador no disponible; eventos conservados para reintento.'); failed = true; }
      await delay(500);
    }
  }
}
const running = run();
async function shutdown() {
  if (stopping) return; stopping = true;
  await publisher.close(); await running; await pool.end();
}
process.on('SIGINT', () => { void shutdown(); });
process.on('SIGTERM', () => { void shutdown(); });

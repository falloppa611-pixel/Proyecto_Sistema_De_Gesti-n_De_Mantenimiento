import 'dotenv/config';
import { Pool } from 'pg';
import { resolve } from 'node:path';
import { migrate } from '../../src/shared/adapters/postgres/migrate';
import { ReceiveNotificationService } from './application/ReceiveNotificationService';
import { PostgresNotificationStore } from './adapters/PostgresNotificationStore';
import { RabbitNotificationConsumer } from './adapters/RabbitNotificationConsumer';
import { CoreIdentityClient } from './adapters/CoreIdentityClient';
import { createNotificationApp } from './app';
async function main() {
  const pool = new Pool({ host: process.env.NOTIFICATIONS_DB_HOST || '127.0.0.1',
    port: Number(process.env.NOTIFICATIONS_DB_PORT || 5432), database: process.env.NOTIFICATIONS_DB_NAME || 'sgm_notifications',
    user: process.env.NOTIFICATIONS_DB_USER || 'notifications', password: process.env.NOTIFICATIONS_DB_PASSWORD || 'NotificationsDemo2026',
    connectionTimeoutMillis: 5000, query_timeout: 5000 });
  try {
    await migrate(pool, resolve('services/notifications/db/init'), 'sgm-notifications-migrations');
    const store = new PostgresNotificationStore(pool);
    const consumer = new RabbitNotificationConsumer(new ReceiveNotificationService(store));
    consumer.start();
    const app = createNotificationApp(store, new CoreIdentityClient(process.env.CORE_API_URL || 'http://127.0.0.1:3000'), async () => {
      await pool.query('SELECT 1'); return consumer.connected;
    });
    const server = app.listen(Number(process.env.NOTIFICATIONS_PORT || 3001), () => console.log('Servicio de notificaciones iniciado.'));
    let stopping = false;
    const shutdown = async () => {
      if (stopping) return; stopping = true;
      const closed = new Promise<void>(resolve => server.close(() => resolve()));
      await consumer.stop(); await closed; await pool.end();
    };
    process.on('SIGINT', () => { void shutdown(); }); process.on('SIGTERM', () => { void shutdown(); });
  } catch (error) {
    console.error('No se pudo preparar notificaciones:', error instanceof Error ? error.message : 'error');
    await pool.end(); process.exitCode = 1;
  }
}
void main();

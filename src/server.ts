import 'dotenv/config';
import { resolve } from 'node:path';
import { createApp } from './app';
import { migrate } from './shared/adapters/postgres/migrate';
import { createCorePool } from './shared/adapters/postgres/corePool';

async function main() {
  const pool = createCorePool();
  try {
    await migrate(pool, resolve('db/init'), 'sgm-core-migrations');
    const storage = process.env.INCIDENT_STORAGE || 'postgres';
    if (storage !== 'postgres' && storage !== 'memory') throw new Error('INCIDENT_STORAGE debe ser postgres o memory.');
    const port = Number(process.env.PORT || 3000);
    const app = createApp(pool, storage);
    app.get('/ready', async (_request, response) => {
      try { await pool.query('SELECT 1'); response.json({ status: 'ready' }); }
      catch { response.status(503).json({ status: 'unavailable' }); }
    });
    const server = app.listen(port, () => console.log(`SGM API disponible en http://localhost:${port}`));
    let closing = false;
    const shutdown = () => {
      if (closing) return; closing = true;
      console.log('Cerrando SGM API y conexiones.');
      server.close(() => { void pool.end().then(() => { process.exitCode = 0; }); });
    };
    process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('No se pudo preparar el núcleo:', error instanceof Error ? error.message : 'error');
    await pool.end(); process.exitCode = 1;
  }
}
void main();

import 'dotenv/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Pool } from 'pg';
import { openBroker, NOTIFICATION_QUEUE } from '../src/shared/adapters/amqp/topology';
import { exerciseRecovery, type FaultTarget, type RecoveryResult } from './experiments/recovery';

const runFile = promisify(execFile);
const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const pool = new Pool({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'arquitectura', user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres', connectionTimeoutMillis: 5000, query_timeout: 5000 });
const report: Record<string, unknown> = { scenario: 'Recuperación de mensajería y consumidor',
  executedAt: new Date().toISOString(), platform: process.platform, ci: Boolean(process.env.CI),
  passed: false, scenarios: [] as RecoveryResult[], faultMode: 'Parada controlada de un contenedor a la vez' };
let token: string | undefined;
let interrupted = false;
const interrupt = () => { interrupted = true; console.error('Interrupción recibida: se restaurará el servicio detenido.'); };
process.on('SIGINT', interrupt); process.on('SIGTERM', interrupt);
function ensure(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
function checkInterrupted() { if (interrupted) throw new Error('Experimento interrumpido'); }
async function docker(...args: string[]): Promise<string> {
  const result = await runFile('docker', ['compose', ...args], { timeout: 45000, maxBuffer: 1024 * 1024 });
  return result.stdout;
}
async function send(method: string, path: string, body?: unknown) {
  const response = await fetch(base + path, { method, signal: AbortSignal.timeout(5000),
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await response.text(); let data: any;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { status: response.status, body: data };
}
async function until<T>(read: () => Promise<T>, accept: (value: T) => boolean, timeoutMs = 60000): Promise<T> {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    checkInterrupted();
    try { const result = await read(); if (accept(result)) return result; } catch { /* bounded retries */ }
    await delay(250);
  }
  throw new Error('La recuperación no se completó dentro de 60 segundos.');
}
async function verifyBuffered(ids: string[], target: FaultTarget) {
  const read = async () => (await pool.query<{ aggregate_id: string; published_at: Date | null }>(
    `SELECT aggregate_id, published_at FROM event_outbox WHERE aggregate_id = ANY($1::uuid[]) AND aggregate_version = 1`, [ids])).rows;
  const rows = target === 'notifications' ? await until(read, rows => rows.length === ids.length && rows.every(row => row.published_at !== null)) : await read();
  ensure(rows.length === ids.length, 'Falta un evento transaccional durante la interrupción.');
  if (target === 'rabbitmq') ensure(rows.every(row => row.published_at === null), 'Se marcó un evento como publicado con RabbitMQ detenido.');
  else {
    const connection = await openBroker(); connection.on('error', () => undefined);
    try {
      const channel = await connection.createChannel(); channel.on('error', () => undefined);
      const queue = await channel.checkQueue(NOTIFICATION_QUEUE);
      ensure(queue.consumerCount === 0 && queue.messageCount >= ids.length, 'La cola no conserva los mensajes con el consumidor detenido.');
      await channel.close();
    } finally { await connection.close(); }
  }
}
async function waitForDelivery(ids: string[]) {
  await until(async () => {
    const result = await send('GET', '/api/notifications?limit=500');
    if (result.status !== 200 || !Array.isArray(result.body?.data)) return false;
    return ids.every(id => result.body.data.filter((row: any) => row.incidentId === id && row.incidentVersion === 1).length === 1);
  }, value => value);
  await until(async () => (await pool.query<{ n: string }>(
    'SELECT COUNT(*) AS n FROM event_outbox WHERE aggregate_id = ANY($1::uuid[]) AND published_at IS NOT NULL', [ids])).rows[0], row => Number(row.n) === ids.length);
}
async function run() {
  ensure(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname), 'La prueba de fallos requiere BASE_URL local.');
  const running = (await docker('ps', '--status', 'running', '--services')).trim().split(/\r?\n/);
  for (const service of ['core', 'publisher', 'notifications', 'rabbitmq', 'gateway', 'db', 'notifications-db'])
    ensure(running.includes(service), `Debe estar activo el servicio ${service} antes de la prueba.`);
  ensure((await send('GET', '/ready')).status === 200, 'El núcleo no está preparado.');
  const login = await send('POST', '/api/auth/validate', { institutionalCode: 'EST-001', role: 'estudiante',
    password: process.env.SGM_DEMO_PASSWORD || 'SgmDemo!2026' });
  ensure(login.status === 200 && typeof login.body?.accessToken === 'string', 'No se pudo iniciar sesión.');
  token = login.body.accessToken;
  // Check that both databases and the consumer work before injecting any fault.
  ensure((await send('GET', '/api/notifications?limit=1')).status === 200, 'El servicio de notificaciones no está disponible.');
  const broker = await openBroker(); broker.on('error', () => undefined);
  try { const channel = await broker.createChannel(); channel.on('error', () => undefined); const queue = await channel.checkQueue(NOTIFICATION_QUEUE);
    ensure(queue.consumerCount === 1, 'La prueba requiere exactamente un consumidor.'); await channel.close(); }
  finally { await broker.close(); }
  for (const target of ['rabbitmq', 'notifications'] as const) {
    console.log(`Comprobando interrupción de ${target}; el núcleo debe seguir aceptando reportes.`);
    const result = await exerciseRecovery({
      stop: async service => { await docker('stop', '-t', '10', service); },
      start: async service => { await docker('start', service); },
      now: () => performance.now(), checkInterrupted, verifyBuffered, waitForDelivery,
      create: async label => {
        const result = await send('POST', '/api/incidents', { categoryId: 1, severity: 'media', location: label,
          description: 'Reporte sintético creado durante la prueba de recuperación.' });
        ensure(result.status === 201 && typeof result.body?.data?.id === 'string', 'El núcleo rechazó un reporte durante la interrupción.');
        return result.body.data.id as string;
      },
      verifyPersisted: async ids => {
        const result = await pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM incidents WHERE id = ANY($1::uuid[])', [ids]);
        ensure(Number(result.rows[0].n) === ids.length, 'Se perdió un reporte aceptado.');
      },
    }, target);
    (report.scenarios as RecoveryResult[]).push(result);
    console.log(`${target}: ${result.recoveryMs} ms, ${result.notificationsRecovered} avisos recuperados.`);
  }
  const scenarios = report.scenarios as RecoveryResult[];
  Object.assign(report, { reportsAcceptedDuringOutages: scenarios.reduce((n, s) => n + s.reportsAcceptedDuringOutage, 0),
    reportsLost: 0, duplicateNotifications: 0, withinRecoveryTarget: scenarios.every(s => s.withinRecoveryTarget) });
  ensure(report.withinRecoveryTarget, 'Los datos se recuperaron, pero se superó el objetivo de 30 segundos.');
  report.passed = true;
}
run().catch(error => { report.error = error.message; process.exitCode = interrupted ? 130 : 1; }).finally(async () => {
  if (token) { try { await send('POST', '/api/auth/logout'); } catch { /* cleanup */ } }
  await pool.end(); process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt);
  mkdirSync('reports', { recursive: true }); writeFileSync('reports/recovery.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2)); console.log('Resultado guardado en reports/recovery.json');
});

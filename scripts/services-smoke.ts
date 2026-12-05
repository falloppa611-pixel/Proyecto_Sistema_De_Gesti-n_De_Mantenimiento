import 'dotenv/config';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { GetMessage } from 'amqplib';
import { openBroker, declareTopology, DEAD_QUEUE, type BrokerConnection } from '../src/shared/adapters/amqp/topology';
import { publishConfirmed } from '../src/modules/incidents/adapters/amqp/RabbitEventPublisher';
import { parseIncidentEvent } from '../src/shared/domain/incident-events';

const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const pool = new Pool({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'arquitectura', user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres', connectionTimeoutMillis: 5000 });
const report: Record<string, unknown> = { scenario: 'Servicios, eventos e idempotencia',
  executedAt: new Date().toISOString(), platform: process.platform, ci: Boolean(process.env.CI), passed: false };
const tokens: string[] = [];
let connection: BrokerConnection | undefined;
function ensure(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
async function send(method: string, path: string, body?: unknown, token?: string) {
  const response = await fetch(base + path, { method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(5000) });
  const text = await response.text(); let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* upstream unavailable */ }
  return { status: response.status, body: data };
}
async function until<T>(read: () => Promise<T>, accept: (value: T) => boolean, timeoutMs = 15000): Promise<T> {
  const deadline = Date.now() + timeoutMs; let last: T | undefined;
  while (Date.now() < deadline) {
    try { last = await read(); if (accept(last)) return last; } catch { /* bounded polling */ }
    await delay(200);
  }
  throw new Error('No se cumplio la condicion de entrega dentro del plazo.');
}
async function login(code: string, role: string) {
  const result = await send('POST', '/api/auth/validate', { institutionalCode: code, role,
    password: process.env.SGM_DEMO_PASSWORD || 'SgmDemo!2026' });
  ensure(result.status === 200, `Inicio de sesion fallido: ${code}`);
  tokens.push(result.body.accessToken); return result.body.accessToken as string;
}
async function run() {
  await until(() => send('GET', '/health'), result => result.status === 200, 60000);
  const student = await login('EST-001', 'estudiante');
  const teacher = await login('DOC-001', 'docente');
  const technician = await login('TEC-ELEC-01', 'tecnico');
  const admin = await login('ADM-001', 'admin');
  const created = await send('POST', '/api/incidents', { categoryId: 1, severity: 'media', location: 'Prueba de eventos',
    description: 'Incidente sintetico del experimento de servicios.' }, student);
  ensure(created.status === 201, 'No se pudo crear el incidente por el gateway.');
  const incident = created.body.data;
  const first = await until(() => send('GET', '/api/notifications', undefined, student), result =>
    result.status === 200 && result.body.data.some((item: any) => item.incidentId === incident.id && item.incidentVersion === 1));
  const notice = first.body.data.find((item: any) => item.incidentId === incident.id && item.incidentVersion === 1);
  const source = await pool.query<{ payload: unknown }>('SELECT payload FROM event_outbox WHERE event_id = $1', [notice.id]);
  ensure(source.rows.length === 1, 'La notificacion no corresponde a un evento del productor.');
  const event = parseIncidentEvent(source.rows[0].payload);
  connection = await openBroker(); connection.on('error', () => undefined);
  const publish = await connection.createConfirmChannel(); publish.on('error', () => undefined);
  await declareTopology(publish);
  await publishConfirmed(publish, event); await publishConfirmed(publish, event);
  const diagnostic = await until(() => send('GET', `/api/notifications/diagnostics/${event.eventId}`, undefined, admin), result =>
    result.status === 200 && result.body.data.deliveryCount >= 3);
  const afterDuplicate = await send('GET', '/api/notifications', undefined, student);
  ensure(afterDuplicate.body.data.filter((item: any) => item.id === event.eventId).length === 1, 'La entrega repetida duplico la notificacion.');
  const foreign = await send('GET', '/api/notifications', undefined, teacher);
  ensure(foreign.status === 200 && !foreign.body.data.some((item: any) => item.incidentId === incident.id), 'Otro usuario accedio a una notificacion ajena.');
  ensure((await send('GET', `/api/notifications/diagnostics/${event.eventId}`, undefined, student)).status === 403,
    'Un usuario sin privilegios accedio al diagnostico.');
  ensure((await send('GET', '/api/notifications')).status === 401, 'Las notificaciones no exigen sesion.');
  const invalidId = randomUUID();
  await publishConfirmed(publish, { ...event, eventId: invalidId, schemaVersion: 999 } as any);
  const dead = await connection.createChannel(); dead.on('error', () => undefined);
  let rejected: GetMessage | undefined;
  await until(async () => {
    const message = await dead.get(DEAD_QUEUE, { noAck: false });
    if (message && message.properties.messageId === invalidId) { rejected = message; return true; }
    // Unrelated messages remain unacknowledged and are requeued when this channel closes.
    return false;
  }, value => value);
  ensure(rejected, 'El contrato no soportado no llego a la cola de errores.');
  dead.ack(rejected); await dead.close();
  const changed = await send('PATCH', `/api/incidents/${incident.id}/status`, { status: 'En proceso', expectedVersion: 1 }, technician);
  ensure(changed.status === 200 && changed.body.data.version === 2, 'Fallo el cambio de estado del productor.');
  const final = await until(() => send('GET', '/api/notifications', undefined, student), result => result.status === 200 &&
    result.body.data.some((item: any) => item.incidentId === incident.id && item.incidentVersion === 2));
  ensure(final.body.data.filter((item: any) => item.incidentId === incident.id).length === 2, 'Numero de efectos por version incorrecto.');
  const published = await until(async () => (await pool.query<{ count: string }>(
    'SELECT COUNT(*) FROM event_outbox WHERE aggregate_id = $1 AND published_at IS NOT NULL', [incident.id])).rows[0], row => Number(row.count) === 2);
  Object.assign(report, { passed: true, gateway: true, createdEventDelivered: true, duplicateDeliveriesObserved: diagnostic.body.data.deliveryCount,
    notificationsForRepeatedEvent: 1, malformedEventDeadLettered: true, foreignUserBlocked: true,
    stateChangeDelivered: true, publishedEvents: Number(published.count), notificationsForIncident: 2 });
}
run().catch(error => { report.error = error.message; process.exitCode = 1; }).finally(async () => {
  if (connection) await connection.close().catch(() => undefined);
  for (const token of tokens) { try { await send('POST', '/api/auth/logout', undefined, token); } catch { /* cleanup */ } }
  await pool.end(); mkdirSync('reports', { recursive: true });
  writeFileSync('reports/services.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2)); console.log('Resultado guardado en reports/services.json');
});

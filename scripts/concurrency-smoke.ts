import 'dotenv/config';
import { Pool } from 'pg';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseIncidentEvent } from '../src/shared/domain/incident-events';

const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
const password = process.env.SGM_DEMO_PASSWORD || 'SgmDemo!2026';
const pool = new Pool({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'arquitectura', user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres', connectionTimeoutMillis: 10000 });
const tokens: string[] = [];
const report: Record<string, unknown> = { scenario: 'Concurrencia y outbox', executedAt: new Date().toISOString(),
  environment: 'API HTTP y PostgreSQL real con datos sinteticos', passed: false };
function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
async function send(method: string, path: string, body?: unknown, token?: string) {
  const response = await fetch(baseUrl + path, { method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: response.status === 204 ? null : await response.json() as any };
}
async function login(code: string, role: string) {
  const result = await send('POST', '/api/auth/validate', { institutionalCode: code, role, password });
  ensure(result.status === 200, `Fallo el inicio de sesion sintetico ${code}.`);
  const token = result.body.accessToken as string;
  tokens.push(token);
  return token;
}
async function run() {
  const student = await login('EST-001', 'estudiante');
  const technician = await login('TEC-ELEC-01', 'tecnico');
  const created = await send('POST', '/api/incidents', { location: 'Prueba de concurrencia', categoryId: 1,
    severity: 'media', description: 'Caso sintetico con dos cambios sobre la misma version.' }, student);
  ensure(created.status === 201 && created.body.data.version === 1, 'No se creo la version inicial.');
  const incidentId = created.body.data.id;
  const route = `/api/incidents/${incidentId}/status`;
  const results = await Promise.all([
    send('PATCH', route, { status: 'En proceso', expectedVersion: 1 }, technician),
    send('PATCH', route, { status: 'Pausado', justification: 'Repuesto sintetico.', expectedVersion: 1 }, technician),
  ]);
  const accepted = results.filter(result => result.status === 200);
  const conflicts = results.filter(result => result.status === 409);
  ensure(accepted.length === 1 && conflicts.length === 1, 'La misma version no produjo exactamente un exito y un conflicto.');
  const winner = accepted[0].body.data;
  ensure(winner.version === 2, 'La version no incremento exactamente una vez.');
  const history = await send('GET', `/api/incidents/${incidentId}/history`, undefined, student);
  ensure(history.status === 200 && history.body.data.length === 1 && history.body.data[0].newStatus === winner.status,
    'El conflicto produjo historial adicional o el historial no coincide.');
  const events = await pool.query<{ aggregate_version: number; schema_version: number; payload: unknown }>(
    'SELECT aggregate_version, schema_version, payload FROM event_outbox WHERE aggregate_id = $1 ORDER BY aggregate_version', [incidentId]);
  ensure(events.rows.length === 2, 'El outbox no contiene exactamente creacion y cambio aceptado.');
  const payloads = events.rows.map(row => parseIncidentEvent(row.payload));
  ensure(payloads[0].type === 'IncidenteCreado' && payloads[1].type === 'EstadoIncidenteActualizado', 'Tipos de evento incorrectos.');
  ensure(payloads[0].data.incidentVersion === 1 && payloads[1].data.incidentVersion === 2 && payloads[1].data.status === winner.status,
    'Los eventos no coinciden con las versiones aceptadas.');
  ensure(new Set(payloads.map(event => event.eventId)).size === 2, 'Los identificadores de evento no son unicos.');
  ensure(events.rows.every(row => row.schema_version === 1), 'Version de contrato no valida.');
  const stale = await send('PATCH', route, { status: 'Terminado', expectedVersion: 1 }, technician);
  ensure(stale.status === 409, 'Se acepto una solicitud obsoleta.');
  const finalEvents = await pool.query<{ count: string }>('SELECT COUNT(*) FROM event_outbox WHERE aggregate_id = $1', [incidentId]);
  const finalHistory = await send('GET', `/api/incidents/${incidentId}/history`, undefined, student);
  ensure(Number(finalEvents.rows[0].count) === 2 && finalHistory.body.data.length === 1, 'El reintento obsoleto produjo efectos adicionales.');
  Object.assign(report, { passed: true, concurrentRequests: 2, acceptedUpdates: 1, versionConflicts: 1,
    finalVersion: 2, historyEntries: 1, outboxEvents: 2, eventSchemaVersion: 1, staleRetryStatus: stale.status });
}
run().catch(error => { report.error = error.message; process.exitCode = 1; }).finally(async () => {
  for (const token of tokens) { try { await send('POST', '/api/auth/logout', undefined, token); } catch { /* cleanup */ } }
  await pool.end();
  mkdirSync('reports', { recursive: true });
  writeFileSync(join('reports', 'concurrency.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  console.log('Resultado guardado en reports/concurrency.json');
});

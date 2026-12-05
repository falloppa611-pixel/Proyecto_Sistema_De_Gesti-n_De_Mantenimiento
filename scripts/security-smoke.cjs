// End-to-end QA-03 experiment against the running API and real PostgreSQL.
require('dotenv/config');
const { Pool } = require('pg');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
const password = process.env.SGM_DEMO_PASSWORD || 'SgmDemo!2026';
const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'arquitectura', user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres', connectionTimeoutMillis: 10000,
});
const report = { scenario: 'QA-03', executedAt: new Date().toISOString(),
  environment: 'API HTTP y PostgreSQL real con datos sinteticos', passed: false };
const tokens = [];
const accountIds = new Map();

async function send(method, path, body, token) {
  const response = await fetch(baseUrl + path, {
    method, headers: { ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000),
  });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, body: data };
}
function ensure(condition, message) { if (!condition) throw new Error(message); }
async function login(code, role) {
  const result = await send('POST', '/api/auth/validate', { institutionalCode: code, role, password });
  ensure(result.status === 200, `No se pudo autenticar la cuenta sintetica ${code}.`);
  tokens.push(result.body.accessToken);
  accountIds.set(code, result.body.data.id);
  return result.body.accessToken;
}

async function run() {
  const student = await login('EST-001', 'estudiante');
  const foreign = await login('TEC-CLIM-01', 'tecnico');
  const technician = await login('TEC-ELEC-01', 'tecnico');
  const created = await send('POST', '/api/incidents', {
    location: 'Prueba QA-03', categoryId: 1, severity: 'media',
    description: 'Caso sintetico para verificar permisos y auditoria.',
  }, student);
  ensure(created.status === 201, 'No se pudo crear el incidente de prueba.');
  const incidentId = created.body.data.id;
  let version = created.body.data.version;
  const route = `/api/incidents/${incidentId}/status`;
  const statuses = {};
  for (let i = 0; i < 100; i++) {
    const rejected = await send('PATCH', route, {
      specialistCode: 'TEC-ELEC-01', status: 'Terminado', expectedVersion: version,
    }, i < 50 ? student : foreign);
    statuses[rejected.status] = (statuses[rejected.status] || 0) + 1;
  }
  report.unauthorizedAttempts = 100;
  report.responseCounts = statuses;
  ensure(statuses[403] === 100, 'Alguno de los 100 intentos no fue bloqueado con 403.');
  const own = await send('GET', '/api/incidents', null, student);
  ensure(own.status === 200, 'No se pudo consultar el incidente como reportante.');
  const current = own.body.data.find(item => item.id === incidentId);
  ensure(current?.status === 'Asignado', 'Un intento no autorizado altero el estado.');
  const before = await send('GET', `/api/incidents/${incidentId}/history`, null, student);
  ensure(before.status === 200 && before.body.data.length === 0, 'Los rechazos alteraron el historial.');
  const audit = await pool.query(
    'SELECT actor_id, status_code, occurred_at FROM security_audit WHERE path = $1 ORDER BY id', [route],
  );
  ensure(audit.rows.length === 100 && audit.rows.every(row => row.actor_id && row.status_code === 403 && row.occurred_at),
    'La auditoria no contiene los 100 rechazos con usuario y tiempo.');
  ensure(audit.rows.filter(row => row.actor_id === accountIds.get('EST-001')).length === 50 &&
    audit.rows.filter(row => row.actor_id === accountIds.get('TEC-CLIM-01')).length === 50,
    'La auditoria no atribuye los rechazos a las identidades de las sesiones.');
  report.auditedDenials = audit.rows.length;
  report.stateUnchangedAfterRejections = true;
  const transitions = ['En proceso', 'Pausado', 'En proceso', 'Terminado'];
  for (const status of transitions) {
    const result = await send('PATCH', route, {
      status, expectedVersion: version, ...(status === 'Pausado' ? { justification: 'Espera de repuesto de prueba.' } : {}),
    }, technician);
    ensure(result.status === 200 && result.body.data.status === status, `Fallo la transicion autorizada a ${status}.`);
    version = result.body.data.version;
  }
  const history = await send('GET', `/api/incidents/${incidentId}/history`, null, student);
  ensure(history.status === 200 && history.body.data.length === transitions.length,
    'El historial no coincide con las transiciones autorizadas.');
  ensure(history.body.data.every((entry, index) => entry.newStatus === transitions[index] &&
    entry.changedByCode === 'TEC-ELEC-01' && Number.isFinite(Date.parse(entry.changedAt))),
    'Alguna transicion no conserva el usuario o la fecha.');
  report.authorizedTransitions = transitions.length;
  report.auditedTransitions = history.body.data.length;
  report.passed = true;
}

run().catch(error => { report.error = error.message; process.exitCode = 1; }).finally(async () => {
  for (const token of tokens) {
    try { await send('POST', '/api/auth/logout', null, token); } catch { /* cleanup only */ }
  }
  await pool.end();
  const directory = join(process.cwd(), 'reports');
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'security.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  console.log('Resultado guardado en reports/security.json');
});

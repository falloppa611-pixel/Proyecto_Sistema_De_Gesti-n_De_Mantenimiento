import http from 'k6/http';
import { sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import execution from 'k6/execution';

const base = __ENV.K6_BASE_URL || 'http://gateway';
const mode = __ENV.EXPERIMENT_MODE || 'load';
const seconds = Number(__ENV.EXPERIMENT_SECONDS || 600);
const runId = __ENV.EXPERIMENT_RUN_ID;
const categoryId = Number(__ENV.EXPERIMENT_CATEGORY_ID);
const attempts = new Counter('reports_attempted');
const accepted = new Counter('reports_accepted');
const waiting = new Counter('reports_in_waiting');
const reportErrors = new Rate('report_errors');
const deliveryErrors = new Rate('e2e_errors');
const createLatency = new Trend('report_http_ms', true);
const e2eLatency = new Trend('report_e2e_ms', true);
if (!runId || !/^[a-zA-Z0-9_-]{1,80}$/.test(runId) || !Number.isInteger(categoryId) || categoryId < 1) {
  throw new Error('Se requieren identificador de ejecución y categoría válidos.');
}
export const options = {
  scenarios: mode === 'stress' ? {
    burst: { executor: 'constant-arrival-rate', exec: 'createReport', rate: 1, timeUnit: '1s',
      duration: `${seconds}s`, preAllocatedVUs: 40, maxVUs: 40, gracefulStop: '15s' },
  } : { users: { executor: 'constant-vus', exec: 'createReport', vus: 40, duration: `${seconds}s`, gracefulStop: '15s' } },
  setupTimeout: '60s', teardownTimeout: '20s',
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(95)', 'p(99)'],
  thresholds: {
    reports_attempted: mode === 'stress' ? [`count==${seconds}`] : ['count>0'],
    reports_accepted: mode === 'stress' ? [`count==${seconds}`] : ['count>0'],
    report_errors: ['rate<0.01'], e2e_errors: mode === 'stress' ? ['rate==0'] : ['rate<0.01'],
    dropped_iterations: ['count==0'],
    ...(mode === 'load' ? { report_e2e_ms: ['p(95)<=2500', 'p(99)<3000'],
      report_http_ms: ['p(95)<=2500', 'p(99)<3000'] } : {}),
  },
};
function parse(response) { try { return response.json(); } catch (_) { return null; } }
export function setup() {
  const accounts = [['EST-001', 'estudiante'], ['DOC-001', 'docente'], ['PER-001', 'personal']];
  const tokens = accounts.map(([institutionalCode, role]) => {
    const result = http.post(`${base}/api/auth/validate`, JSON.stringify({ institutionalCode, role,
      password: __ENV.SGM_DEMO_PASSWORD || 'SgmDemo!2026' }), {
      headers: { 'Content-Type': 'application/json' }, timeout: '10s', tags: { name: 'login' },
    });
    const body = parse(result);
    if (result.status !== 200 || !body?.accessToken) throw new Error('No se pudo iniciar una sesión de prueba.');
    return body.accessToken;
  });
  console.log('SGM_MEASUREMENT_START');
  return { tokens };
}
export function createReport(data) {
  // Bound actual POSTs even if the arrival scheduler starts an iteration at the end boundary.
  if (mode === 'stress' && execution.scenario.iterationInTest >= seconds) return;
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  attempts.add(1);
  const started = Date.now();
  const result = http.post(`${base}/api/incidents`, JSON.stringify({ location: `${runId}:${__VU}:${__ITER}`,
    categoryId, severity: 'media', description: 'Reporte sintético de medición de rendimiento.' }),
  { headers, timeout: '5s', tags: { name: 'create_incident' } });
  createLatency.add(Date.now() - started);
  const body = parse(result);
  const ok = result.status === 201 && Boolean(body?.data?.id);
  reportErrors.add(!ok);
  let notified = false;
  if (ok) {
    accepted.add(1);
    if (body.data.status === 'En espera') waiting.add(1);
    const deadline = started + 10000;
    while (Date.now() < deadline) {
      const notice = http.get(`${base}/api/notifications?limit=500&incidentId=${body.data.id}`,
        { headers, timeout: '5s', tags: { name: 'read_notifications' } });
      const notices = parse(notice);
      if (notice.status === 200 && Array.isArray(notices?.data)) {
        const matching = notices.data.filter(row => row.incidentId === body.data.id && row.incidentVersion === 1);
        if (matching.length === 1) { notified = true; break; }
        if (matching.length > 1) break;
      }
      sleep(0.25);
    }
  }
  e2eLatency.add(Date.now() - started);
  deliveryErrors.add(!notified);
  if (mode === 'load') sleep(1);
}
export function teardown(data) {
  for (const token of data.tokens) http.post(`${base}/api/auth/logout`, null,
    { headers: { Authorization: `Bearer ${token}` }, timeout: '5s', tags: { name: 'logout' } });
}
export function handleSummary(data) {
  return { [__ENV.EXPERIMENT_SUMMARY]: JSON.stringify({ runId, mode, seconds, metrics: data.metrics }, null, 2),
    stdout: `k6 terminó: ${runId}. El informe se evalúa junto con PostgreSQL y los recursos.\n` };
}

import 'dotenv/config';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { cpus, totalmem, platform, arch } from 'node:os';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';
import { experimentPlan, availability, recoveryAfterBurst, parseStats, resourcePeaks,
  type ExperimentMode, type AvailabilitySample, type ResourceRow } from './experiments/performance';

const exec = promisify(execFile);
const mode = process.argv[2] as ExperimentMode;
if (mode !== 'load' && mode !== 'stress') throw new Error('Indica load o stress.');
const smoke = process.argv.includes('--smoke');
const labelIndex = process.argv.indexOf('--label');
const label = labelIndex < 0 ? 'baseline' : process.argv[labelIndex + 1];
if (!label || !/^[a-zA-Z0-9_-]{1,24}$/.test(label)) throw new Error('Etiqueta inválida.');
const plan = experimentPlan(mode, smoke);
const runId = `${mode}-${label}-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
const directory = `reports/performance/${runId}`;
const container = `sgm-performance-${runId}`;
mkdirSync(directory, { recursive: true });
const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const pool = new Pool({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5433),
  database: process.env.DB_NAME || 'arquitectura', user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres', connectionTimeoutMillis: 5000, query_timeout: 6000 });
const report: Record<string, any> = { runId, label, plan, executedAt: new Date().toISOString(),
  ci: Boolean(process.env.CI), passed: false, qualifiesAsFullScenario: false,
  tool: 'grafana/k6:1.5.0', machine: { platform: platform(), arch: arch(), node: process.version,
    logicalCpus: cpus().length, cpuModel: cpus()[0]?.model, hostMemoryGiB: Math.round(totalmem() / 1024 ** 3 * 100) / 100 } };
const probes: AvailabilitySample[] = [];
const resources: { elapsedMs: number; containers: ResourceRow[] }[] = [];
const contentions: { requestedAtMs: number; heldMs?: number; completed: boolean; error?: string }[] = [];
const warnings: string[] = [];
let interrupted = false, monitoring = false, observerToken: string | undefined;
let fatalK6: number | undefined;
let child: ReturnType<typeof spawn> | undefined;
let childFinished: Promise<number> | undefined;
let background: Promise<unknown>[] = [];
const interrupt = () => { interrupted = true; monitoring = false; console.error('Interrumpiendo medición; se cerrará k6 y se liberarán los bloqueos.'); };
process.on('SIGINT', interrupt); process.on('SIGTERM', interrupt);
function ensure(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
function check() { if (interrupted) throw new Error('Medición interrumpida'); if (fatalK6 !== undefined) throw new Error(`k6 terminó inesperadamente (${fatalK6}); revisa ${directory}/k6.log`); }
async function docker(args: string[], timeout = 15000) {
  return (await exec('docker', args, { timeout, maxBuffer: 2 * 1024 * 1024 })).stdout;
}
async function request(path: string, body?: unknown) {
  return fetch(base + path, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(2500),
    headers: { ...(observerToken ? { authorization: `Bearer ${observerToken}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function waitUntil(deadline: number) {
  while (monitoring && performance.now() < deadline) { check(); await delay(Math.min(200, deadline - performance.now())); }
}
async function probeWindow(started: number, until: number) {
  const slots = Math.ceil(plan.observationSeconds);
  for (let i = 0; i < slots && monitoring; i++) {
    check(); const due = started + i * 1000; await waitUntil(due); if (!monitoring) break;
    if (performance.now() >= due + 1000) { probes.push({ elapsedMs: i * 1000, durationMs: 0, ok: false }); continue; }
    const before = performance.now(); let ok = false;
    try {
      const responses = await Promise.all(['/ready', '/api/catalog', '/api/notifications?limit=1'].map(path => request(path)));
      // Consume bodies so the connection pool can reuse the sockets.
      await Promise.all(responses.map(response => response.arrayBuffer()));
      ok = responses.every(response => response.status === 200);
    } catch { /* the failed scheduled observation remains in the denominator */ }
    probes.push({ elapsedMs: Math.round(before - started), durationMs: Math.round(performance.now() - before), ok });
    if (i % 30 === 0) console.log(`Medición ${mode}: ${Math.round((performance.now() - started) / 1000)} / ${plan.observationSeconds} s.`);
  }
  await waitUntil(until);
}
async function sampleResources(started: number, until: number, ids: string[]) {
  while (monitoring && performance.now() < until) {
    check(); const before = performance.now();
    try {
      const containers = parseStats(await docker(['stats', '--no-stream', '--format', '{{json .}}', ...ids], 10000));
      ensure(containers.length === ids.length && new Set(containers.map(row => row.name)).size === ids.length, 'Muestra de recursos incompleta');
      resources.push({ elapsedMs: Math.round(before - started), containers });
    }
    catch { if (warnings.length < 10) warnings.push('No se pudo obtener una muestra de docker stats.'); }
    await waitUntil(before + 5000);
  }
}
async function injectContention(started: number) {
  for (const at of plan.contentionAtSeconds) {
    await waitUntil(started + at * 1000); if (!monitoring) return; check();
    const sample: typeof contentions[number] = { requestedAtMs: Math.round(performance.now() - started), completed: false };
    contentions.push(sample);
    const client = await pool.connect();
    try {
      await client.query('BEGIN'); await client.query("SET LOCAL lock_timeout = '1s'");
      await client.query("SET LOCAL statement_timeout = '5s'");
      await client.query('LOCK TABLE incidents IN SHARE MODE'); const held = performance.now();
      await client.query('SELECT pg_sleep($1)', [plan.contentionHoldSeconds]);
      await client.query('COMMIT'); sample.heldMs = Math.round(performance.now() - held); sample.completed = true;
    } catch (error) { sample.error = error instanceof Error ? error.message : 'Bloqueo fallido'; }
    finally { await client.query('ROLLBACK').catch(() => undefined); client.release(); }
  }
}
async function run() {
  ensure(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname), 'La medición requiere el despliegue local.');
  const services = ['db', 'notifications-db', 'rabbitmq', 'core', 'publisher', 'notifications', 'gateway'];
  const ids = (await docker(['compose', 'ps', '--status', 'running', '-q', ...services])).trim().split(/\r?\n/).filter(Boolean);
  ensure(ids.length === 7, 'Los siete servicios deben estar activos antes de medir.');
  ensure((await request('/ready')).status === 200, 'El núcleo no está preparado.');
  const login = await request('/api/auth/validate', { institutionalCode: 'EST-001', role: 'estudiante',
    password: process.env.SGM_DEMO_PASSWORD || 'SgmDemo!2026' });
  const session = await login.json() as any; ensure(login.status === 200 && session.accessToken, 'No se pudo iniciar la sesión de observación.');
  observerToken = session.accessToken;
  const categories = await pool.query<{ id: number; specialty: string }>(`SELECT c.id, c.specialty FROM categories c
    WHERE $1::boolean = FALSE OR NOT EXISTS (SELECT 1 FROM users u WHERE u.role = 'tecnico' AND u.specialty = c.specialty AND u.is_available)
    ORDER BY c.id LIMIT 1`, [mode === 'stress']);
  ensure(categories.rows.length === 1, 'No existe una categoría compatible; estrés requiere una especialidad sin técnico disponible.');
  report.category = categories.rows[0];
  const commit = await exec('git', ['rev-parse', 'HEAD']); report.gitCommit = commit.stdout.trim();
  report.gitTrackedChanges = Boolean((await exec('git', ['status', '--porcelain', '--untracked-files=no'])).stdout.trim());
  const info = (await docker(['info', '--format', '{{.NCPU}} {{.MemTotal}} {{.OSType}}'])).trim().split(' ');
  report.machine.dockerCpus = Number(info[0]); report.machine.dockerMemoryGiB = Math.round(Number(info[1]) / 1024 ** 3 * 100) / 100;
  report.machine.dockerOs = info[2];
  report.datasetBefore = (await pool.query(`SELECT (SELECT COUNT(*) FROM incidents) AS incidents,
    (SELECT COUNT(*) FROM event_outbox) AS outbox, (SELECT COUNT(*) FROM event_outbox WHERE published_at IS NULL) AS pending`)).rows[0];
  report.deployedImages = (await docker(['inspect', '--format', '{{.Name}} {{.Image}}', ...ids])).trim().split(/\r?\n/);
  console.log('Preparando k6; después comenzará la medición.');
  await docker(['compose', 'pull', 'k6'], 120000); check();
  let markStarted!: () => void, failStarted!: (error: Error) => void;
  const startedSignal = new Promise<void>((resolve, reject) => { markStarted = resolve; failStarted = reject; });
  const environment = ['-e', `EXPERIMENT_MODE=${mode}`, '-e', `EXPERIMENT_SECONDS=${plan.injectionSeconds}`,
    '-e', `EXPERIMENT_RUN_ID=${runId}`, '-e', `EXPERIMENT_CATEGORY_ID=${report.category.id}`,
    '-e', `EXPERIMENT_SUMMARY=/results/performance/${runId}/k6-summary.json`];
  if (process.env.SGM_DEMO_PASSWORD) environment.push('-e', 'SGM_DEMO_PASSWORD');
  child = spawn('docker', ['compose', 'run', '--rm', '--no-deps', '--name', container, '-T', ...environment,
    'k6', '--log-format', 'json', '--quiet', 'run', '/scripts/load.js'], { stdio: ['ignore', 'pipe', 'pipe'], timeout: (plan.injectionSeconds + 120) * 1000 });
  for (const stream of [child.stdout!, child.stderr!]) {
    let pending = '';
    stream.on('data', chunk => {
      const text = chunk.toString(); appendFileSync(`${directory}/k6.log`, text); pending += text;
      const lines = pending.split(/\r?\n/); pending = lines.pop() || '';
      for (const line of lines) {
        try { if (JSON.parse(line).msg === 'SGM_MEASUREMENT_START') markStarted(); } catch { /* Docker progress is not JSON */ }
      }
    });
  }
  childFinished = new Promise<number>((resolve, reject) => {
    child!.once('error', error => { failStarted(error); reject(error); });
    child!.once('close', code => { const exit = code ?? 1; if (exit !== 0 && exit !== 99) fatalK6 = exit; failStarted(new Error(`k6 terminó antes de iniciar la medición (${exit}); revisa ${directory}/k6.log`)); resolve(exit); });
  });
  // Attach rejection handling before awaiting the start marker.
  void childFinished.catch(() => undefined);
  const setupTimeout = setTimeout(() => failStarted(new Error('k6 no inició dentro de 60 segundos.')), 60000);
  try { await startedSignal; } finally { clearTimeout(setupTimeout); }
  check(); const started = performance.now(); monitoring = true;
  report.measurementStartedAt = new Date().toISOString();
  const until = started + plan.observationSeconds * 1000;
  background = [probeWindow(started, until), sampleResources(started, until, ids), injectContention(started)];
  await Promise.all(background);
  report.observedSeconds = Math.round((performance.now() - started) / 1000 * 100) / 100;
  check(); report.k6ExitCode = await childFinished;
  const summary = JSON.parse(readFileSync(`${directory}/k6-summary.json`, 'utf8'));
  const metric = (name: string, key: string): number | null => {
    const value = summary.metrics?.[name]?.values?.[key]; return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const attempted = metric('reports_attempted', 'count'), accepted = metric('reports_accepted', 'count');
  const persisted = (await pool.query<{ total: string; waiting: string }>(`SELECT COUNT(*) AS total,
    COUNT(*) FILTER (WHERE status = 'En espera' AND assigned_specialist_id IS NULL) AS waiting
    FROM incidents WHERE split_part(location, ':', 1) = $1`, [runId])).rows[0];
  const outbox = (await pool.query<{ n: string }>(`SELECT COUNT(*) AS n FROM event_outbox o JOIN incidents i ON i.id = o.aggregate_id
    WHERE split_part(i.location, ':', 1) = $1 AND o.aggregate_version = 1 AND o.published_at IS NOT NULL`, [runId])).rows[0];
  const values = { attempted, accepted, persisted: Number(persisted.total), inWaiting: Number(persisted.waiting), published: Number(outbox.n),
    httpP95Ms: metric('report_http_ms', 'p(95)'), httpP99Ms: metric('report_http_ms', 'p(99)'),
    endToEndP95Ms: metric('report_e2e_ms', 'p(95)'), endToEndP99Ms: metric('report_e2e_ms', 'p(99)'),
    reportErrorRate: metric('report_errors', 'rate'), endToEndErrorRate: metric('e2e_errors', 'rate'),
    droppedIterations: metric('dropped_iterations', 'count') ?? 0, receivedBytes: metric('data_received', 'count'),
    sampledAvailability: availability(probes), recoveryAfterBurstMs: mode === 'stress' ? recoveryAfterBurst(probes, plan.injectionSeconds * 1000) : null };
  const thresholds = Object.values(summary.metrics || {}).flatMap((m: any) => Object.values(m.thresholds || {})) as { ok: boolean }[];
  const checks = { k6Successful: report.k6ExitCode === 0, metricsPresent: attempted !== null && accepted !== null && accepted > 0,
    thresholdsPassed: thresholds.length > 0 && thresholds.every(t => t.ok === true),
    acknowledgedReportsPersisted: accepted !== null && Number(persisted.total) === accepted,
    acceptedEventsPublished: accepted !== null && Number(outbox.n) === accepted,
    resourcesSampled: resources.length >= Math.max(1, Math.floor(plan.observationSeconds / 15)),
    observationCompleted: probes.length === plan.observationSeconds && report.observedSeconds >= plan.observationSeconds,
    ...(mode === 'stress' ? { burstComplete: accepted === plan.expectedReports && attempted === plan.expectedReports,
      allInWaiting: Number(persisted.waiting) === plan.expectedReports,
      availableEnough: (values.sampledAvailability ?? 0) >= 0.995,
      recoveredWithin30Seconds: values.recoveryAfterBurstMs !== null && values.recoveryAfterBurstMs <= 30000,
      contentionInjected: contentions.length === 3 && contentions.every(c => c.completed) } : {}) };
  Object.assign(report, { results: values, checks, resourceSamples: resources.length, resourcePeaks: resourcePeaks(resources), warnings });
  report.qualifiesAsFullScenario = !smoke && checks.observationCompleted && checks.metricsPresent &&
    (report.k6ExitCode === 0 || report.k6ExitCode === 99) && (mode !== 'stress' || checks.burstComplete);
  report.passed = Object.values(checks).every(Boolean);
  ensure(report.passed, 'La medición terminó, pero no cumplió todos los criterios; consulta el informe.');
}
run().catch(error => { report.error = error.message; process.exitCode = interrupted ? 130 : 1; }).finally(async () => {
  monitoring = false;
  if (child && child.exitCode === null) {
    await docker(['rm', '-f', container]).catch(() => undefined); child.kill();
    await childFinished?.catch(() => undefined);
  }
  await Promise.allSettled(background);
  if (observerToken) { try { await fetch(base + '/api/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${observerToken}` }, signal: AbortSignal.timeout(2500) }); } catch { /* cleanup */ } }
  await pool.end();
  writeFileSync(`${directory}/observations.json`, JSON.stringify({ probes, resources, contentions, warnings }, null, 2) + '\n');
  writeFileSync(`${directory}/report.json`, JSON.stringify(report, null, 2) + '\n');
  writeFileSync(`reports/performance/latest-${mode}-${label}${smoke ? '-smoke' : ''}.json`, JSON.stringify(report, null, 2) + '\n');
  process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt);
  console.log(JSON.stringify(report, null, 2)); console.log(`Informe guardado en ${directory}/report.json`);
});

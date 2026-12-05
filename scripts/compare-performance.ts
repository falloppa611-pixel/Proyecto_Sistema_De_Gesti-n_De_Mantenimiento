import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { compareMeasurements, type MeasuredReport } from './experiments/comparison';
const paths = process.argv.slice(2);
if (paths.length !== 2) throw new Error('Indica los dos archivos report.json: antes y después.');
const [before, after] = paths.map(path => JSON.parse(readFileSync(path, 'utf8')) as MeasuredReport);
const comparison = { executedAt: new Date().toISOString(), ...compareMeasurements(before, after) };
mkdirSync('reports/performance', { recursive: true });
const number = (value: number | null | undefined) => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : 'Sin dato';
const peaksBefore = before.resourcePeaks as Record<string, { cpuPercent: number; memoryMiB: number }>;
const peaksAfter = after.resourcePeaks as Record<string, { cpuPercent: number; memoryMiB: number }>;
const resourceRows = Object.keys(peaksBefore).sort().map(name =>
  `| ${name} | ${number(peaksBefore[name].cpuPercent)} | ${number(peaksAfter[name]?.cpuPercent)} | ${number(peaksBefore[name].memoryMiB)} | ${number(peaksAfter[name]?.memoryMiB)} |`).join('\n');
const markdown = `# Comparación corta de rendimiento

Resultado: **${comparison.passed ? 'Aprobado' : 'No aprobado'}**.

Dos ejecuciones de ${before.plan.observationSeconds} segundos y ${before.plan.virtualUsers} usuarios virtuales.

| Medida | Antes | Después |
|---|---:|---:|
| Reportes aceptados | ${before.results.accepted} | ${after.results.accepted} |
| Bytes recibidos por reporte aceptado | ${number(comparison.receivedBytesPerAcceptedReport.before)} | ${number(comparison.receivedBytesPerAcceptedReport.after)} |
| p95 registro HTTP, ms | ${number(before.results.httpP95Ms)} | ${number(after.results.httpP95Ms)} |
| p99 registro HTTP, ms | ${number(before.results.httpP99Ms)} | ${number(after.results.httpP99Ms)} |
| p95 hasta leer el aviso, ms | ${number(before.results.endToEndP95Ms)} | ${number(after.results.endToEndP95Ms)} |
| p99 hasta leer el aviso, ms | ${number(before.results.endToEndP99Ms)} | ${number(after.results.endToEndP99Ms)} |
| Error de ciclo completo, % | ${number(before.results.endToEndErrorRate * 100)} | ${number(after.results.endToEndErrorRate * 100)} |
| Disponibilidad observada, % | ${number(before.results.sampledAvailability * 100)} | ${number(after.results.sampledAvailability * 100)} |

Reducción observada de bytes por reporte: **${number(comparison.receivedBytesPerAcceptedReport.reductionPercent)}%**.

Antes: ${before.gitCommit}. Después: ${after.gitCommit}.

${comparison.scope}.

## Picos de recursos muestreados

| Contenedor | CPU antes, % | CPU después, % | Memoria antes, MiB | Memoria después, MiB |
|---|---:|---:|---:|---:|
${resourceRows}

CPU puede superar el 100% porque se cuenta por núcleo.

${comparison.limitations.map(text => '- ' + text).join('\n')}
`;
writeFileSync('reports/performance/comparison.json', JSON.stringify(comparison, null, 2) + '\n');
writeFileSync('reports/performance/comparison.md', markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(markdown);
if (!comparison.passed) process.exitCode = 1;

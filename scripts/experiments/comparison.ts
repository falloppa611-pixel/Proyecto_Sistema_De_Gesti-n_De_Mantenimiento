export interface MeasuredReport {
  passed: boolean;
  runId: string;
  gitCommit: string;
  tool: string;
  plan: { mode: string; smoke: boolean; virtualUsers: number; injectionSeconds: number; observationSeconds: number };
  machine: { platform: string; arch: string; node: string; logicalCpus: number; cpuModel: string; dockerCpus: number; dockerMemoryGiB: number };
  datasetBefore: unknown;
  results: { accepted: number; receivedBytes: number; httpP95Ms: number; httpP99Ms: number;
    endToEndP95Ms: number; endToEndP99Ms: number; reportErrorRate: number; endToEndErrorRate: number; sampledAvailability: number };
  resourcePeaks: unknown;
}
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value > 0; }
export function compareMeasurements(before: MeasuredReport, after: MeasuredReport) {
  if (!before?.plan || !after?.plan || !before.machine || !after.machine || !before.results || !after.results) throw new Error('Informes incompletos');
  const planKeys = ['mode', 'smoke', 'virtualUsers', 'injectionSeconds', 'observationSeconds'] as const;
  const machineKeys = ['platform', 'arch', 'node', 'logicalCpus', 'cpuModel', 'dockerCpus', 'dockerMemoryGiB'] as const;
  const validAmounts = positive(before.results.accepted) && positive(after.results.accepted)
    && positive(before.results.receivedBytes) && positive(after.results.receivedBytes);
  const bytesBefore = validAmounts ? before.results.receivedBytes / before.results.accepted : null;
  const bytesAfter = validAmounts ? after.results.receivedBytes / after.results.accepted : null;
  const checks = { bothMeasurementsPassed: before.passed === true && after.passed === true,
    sameWorkload: planKeys.every(key => before.plan[key] !== undefined && before.plan[key] === after.plan[key]),
    sameMachine: machineKeys.every(key => before.machine[key] !== undefined && before.machine[key] === after.machine[key]),
    sameTool: typeof before.tool === 'string' && before.tool === after.tool,
    differentVersions: typeof before.gitCommit === 'string' && typeof after.gitCommit === 'string' && before.gitCommit !== after.gitCommit,
    measuredAmountsPresent: validAmounts,
    lessReceivedDataPerReport: bytesBefore !== null && bytesAfter !== null && bytesAfter < bytesBefore };
  return { scenario: 'Comparación corta de la consulta de avisos', passed: Object.values(checks).every(Boolean), checks,
    scope: 'Dos ejecuciones cortas; no sustituyen ni repiten QA-01 y QA-02 completos',
    before: { runId: before.runId, gitCommit: before.gitCommit, results: before.results,
      datasetBefore: before.datasetBefore, resourcePeaks: before.resourcePeaks },
    after: { runId: after.runId, gitCommit: after.gitCommit, results: after.results,
      datasetBefore: after.datasetBefore, resourcePeaks: after.resourcePeaks },
    receivedBytesPerAcceptedReport: { before: bytesBefore, after: bytesAfter,
      reductionPercent: bytesBefore !== null && bytesAfter !== null ? (1 - bytesAfter / bytesBefore) * 100 : null },
    limitations: ['Una ejecución corta por versión; no prueba significancia estadística ni el cumplimiento de diez minutos con la versión nueva.',
      'Los incidentes y avisos aumentan entre ejecuciones y no se elimina información para igualar el volumen.',
      'No se iguala la caché del sistema operativo entre ejecuciones; la comparación corta conserva esta limitación.',
      'Los bytes incluyen el tráfico de k6 de inicio de sesión, registro, sondeo de avisos y cierre; se normalizan por reportes aceptados.',
      'CPU y memoria son máximos de muestras y no garantizan el mismo orden de mejora que la transferencia.'] };
}

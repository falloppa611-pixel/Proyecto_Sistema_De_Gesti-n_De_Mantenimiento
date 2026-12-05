import { describe, expect, it } from 'vitest';
import { compareMeasurements, type MeasuredReport } from '../../scripts/experiments/comparison';
function report(commit: string, accepted: number, receivedBytes: number): MeasuredReport {
  return { passed: true, runId: commit, gitCommit: commit, tool: 'k6',
    plan: { mode: 'load', smoke: true, virtualUsers: 40, injectionSeconds: 15, observationSeconds: 15 },
    machine: { platform: 'linux', arch: 'x64', node: 'v24', logicalCpus: 2, cpuModel: 'runner', dockerCpus: 2, dockerMemoryGiB: 7 },
    datasetBefore: {}, resourcePeaks: {}, results: { accepted, receivedBytes, httpP95Ms: 20, httpP99Ms: 30,
      endToEndP95Ms: 400, endToEndP99Ms: 600, reportErrorRate: 0, endToEndErrorRate: 0, sampledAvailability: 1 } };
}
describe('Comparación de mediciones', () => {
  it('normaliza por reportes aceptados para no confundir menor tráfico con menor volumen de trabajo', () => {
    const result = compareMeasurements(report('before', 100, 100000), report('after', 200, 100000));
    expect(result.passed).toBe(true);
    expect(result.receivedBytesPerAcceptedReport).toEqual({ before: 1000, after: 500, reductionPercent: 50 });
  });
  it('no presenta una reducción del total como mejora si cada reporte consume más', () => {
    expect(compareMeasurements(report('before', 100, 100000), report('after', 10, 20000)).passed).toBe(false);
  });
  it('rechaza comparar máquinas o duraciones diferentes', () => {
    const before = report('before', 100, 100000), after = report('after', 100, 10000);
    after.machine.dockerCpus = 4; expect(compareMeasurements(before, after).checks.sameMachine).toBe(false);
    after.machine.dockerCpus = 2; after.plan.observationSeconds = 10;
    expect(compareMeasurements(before, after).checks.sameWorkload).toBe(false);
  });
  it('no aprueba si una ejecución falló o no recibió medidas válidas', () => {
    const before = report('before', 100, 100000), after = report('after', 100, 10000);
    after.passed = false; expect(compareMeasurements(before, after).passed).toBe(false);
    after.passed = true; after.results.accepted = 0;
    expect(compareMeasurements(before, after).receivedBytesPerAcceptedReport.after).toBeNull();
    expect(compareMeasurements(before, after).passed).toBe(false);
  });
});

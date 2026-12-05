import { describe, expect, it } from 'vitest';
import { experimentPlan, memoryBytes, parseStats, resourcePeaks, availability, recoveryAfterBurst } from '../../scripts/experiments/performance';
describe('Criterios e instrumentación de rendimiento', () => {
  it('conserva los escenarios formales y distingue las comprobaciones cortas', () => {
    expect(experimentPlan('load', false)).toMatchObject({ virtualUsers: 40, injectionSeconds: 600, observationSeconds: 600, smoke: false });
    expect(experimentPlan('stress', false)).toMatchObject({ expectedReports: 120, injectionSeconds: 120, observationSeconds: 900,
      contentionAtSeconds: [30, 60, 90], contentionHoldSeconds: 2 });
    expect(experimentPlan('load', true)).toMatchObject({ observationSeconds: 15, smoke: true });
    expect(experimentPlan('stress', true)).toMatchObject({ observationSeconds: 45, expectedReports: 12, smoke: true });
  });
  it('distingue unidades binarias y decimales al medir memoria', () => {
    expect(memoryBytes('1.5GiB')).toBe(1.5 * 1024 ** 3);
    expect(memoryBytes('128 MiB')).toBe(128 * 1024 ** 2);
    expect(memoryBytes('2MB')).toBe(2000000);
    expect(() => memoryBytes('unknown')).toThrow();
  });
  it('interpreta Docker JSONL sin limitar la CPU al 100 por ciento', () => {
    const rows = parseStats('{"Name":"sgm-core-1","CPUPerc":"120.5%","MemUsage":"128MiB / 8GiB"}\n' +
      '{"Name":"sgm-db","CPUPerc":"5%","MemUsage":"64 MiB / 8GiB"}\n');
    expect(rows).toEqual([{ name: 'sgm-core-1', cpuPercent: 120.5, memoryBytes: 128 * 1024 ** 2 },
      { name: 'sgm-db', cpuPercent: 5, memoryBytes: 64 * 1024 ** 2 }]);
    expect(resourcePeaks([{ containers: rows }, { containers: [{ name: 'sgm-db', cpuPercent: 10, memoryBytes: 32 * 1024 ** 2 }] }]))
      .toEqual({ 'sgm-core-1': { cpuPercent: 120.5, memoryMiB: 128 }, 'sgm-db': { cpuPercent: 10, memoryMiB: 64 } });
  });
  it('rechaza muestras incompletas en lugar de informar cero CPU', () => {
    expect(() => parseStats('{"Name":"sgm-core-1","CPUPerc":"--","MemUsage":"128MiB / 8GiB"}')).toThrow();
  });
  it('incluye observaciones fallidas en el denominador y no aprueba una serie vacía', () => {
    expect(availability([])).toBeNull();
    expect(availability([{ elapsedMs: 0, durationMs: 5, ok: true }, { elapsedMs: 1000, durationMs: 0, ok: false }])).toBe(0.5);
  });
  it('exige tres observaciones normales consecutivas después de la ráfaga', () => {
    const samples = [
      { elapsedMs: 119000, durationMs: 2, ok: true },
      { elapsedMs: 120000, durationMs: 2, ok: true },
      { elapsedMs: 121000, durationMs: 2, ok: false },
      { elapsedMs: 122000, durationMs: 2, ok: true },
      { elapsedMs: 123000, durationMs: 2, ok: true },
      { elapsedMs: 124000, durationMs: 3000, ok: true },
      { elapsedMs: 125000, durationMs: 2, ok: true },
      { elapsedMs: 126000, durationMs: 2, ok: true },
      { elapsedMs: 127000, durationMs: 15, ok: true },
    ];
    expect(recoveryAfterBurst(samples, 120000)).toBe(7015);
    expect(recoveryAfterBurst(samples.slice(0, -1), 120000)).toBeNull();
  });
});

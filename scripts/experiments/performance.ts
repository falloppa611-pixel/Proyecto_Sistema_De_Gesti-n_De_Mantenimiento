export type ExperimentMode = 'load' | 'stress';
export function experimentPlan(mode: ExperimentMode, smoke: boolean) {
  return mode === 'load' ? { mode, smoke, virtualUsers: 40, injectionSeconds: smoke ? 15 : 600,
    observationSeconds: smoke ? 15 : 600, expectedReports: null, contentionAtSeconds: [] as number[], contentionHoldSeconds: 0 }
    : { mode, smoke, virtualUsers: 40, injectionSeconds: smoke ? 12 : 120,
      observationSeconds: smoke ? 45 : 900, expectedReports: smoke ? 12 : 120,
      contentionAtSeconds: smoke ? [3, 6, 9] : [30, 60, 90], contentionHoldSeconds: smoke ? 0.3 : 2 };
}
export interface AvailabilitySample { elapsedMs: number; durationMs: number; ok: boolean }
export function availability(samples: AvailabilitySample[]) {
  return samples.length ? samples.filter(s => s.ok).length / samples.length : null;
}
export function recoveryAfterBurst(samples: AvailabilitySample[], burstEndMs: number): number | null {
  let consecutive = 0;
  for (const sample of samples.filter(s => s.elapsedMs >= burstEndMs)) {
    consecutive = sample.ok && sample.durationMs <= 2500 ? consecutive + 1 : 0;
    if (consecutive === 3) return Math.max(0, Math.round(sample.elapsedMs + sample.durationMs - burstEndMs));
  }
  return null;
}
export function memoryBytes(raw: string): number {
  const matched = /^(\d+(?:\.\d+)?)\s*(B|kB|KB|MB|GB|TB|KiB|MiB|GiB|TiB)$/.exec(raw.trim());
  if (!matched) throw new Error(`Unidad de memoria no reconocida: ${raw}`);
  const units: Record<string, number> = { B: 1, kB: 1000, KB: 1000, MB: 1e6, GB: 1e9, TB: 1e12,
    KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
  return Number(matched[1]) * units[matched[2]];
}
export interface ResourceRow { name: string; cpuPercent: number; memoryBytes: number }
export function parseStats(text: string): ResourceRow[] {
  return text.trim().split(/\r?\n/).filter(Boolean).map(line => {
    const row = JSON.parse(line);
    const cpuPercent = Number(String(row.CPUPerc).replace('%', ''));
    if (!Number.isFinite(cpuPercent) || cpuPercent < 0 || typeof row.Name !== 'string') throw new Error('Muestra Docker inválida');
    return { name: row.Name, cpuPercent, memoryBytes: memoryBytes(String(row.MemUsage).split('/')[0]) };
  });
}
export function resourcePeaks(samples: { containers: ResourceRow[] }[]) {
  const peaks: Record<string, { cpuPercent: number; memoryMiB: number }> = {};
  for (const sample of samples) for (const row of sample.containers) {
    const previous = peaks[row.name] || { cpuPercent: 0, memoryMiB: 0 };
    peaks[row.name] = { cpuPercent: Math.max(previous.cpuPercent, row.cpuPercent),
      memoryMiB: Math.round(Math.max(previous.memoryMiB, row.memoryBytes / 1024 ** 2) * 100) / 100 };
  }
  return peaks;
}

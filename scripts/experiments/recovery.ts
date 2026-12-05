export type FaultTarget = 'rabbitmq' | 'notifications';
export interface RecoveryHarness {
  stop(target: FaultTarget): Promise<void>;
  start(target: FaultTarget): Promise<void>;
  create(label: string): Promise<string>;
  verifyBuffered(ids: string[], target: FaultTarget): Promise<void>;
  waitForDelivery(ids: string[]): Promise<void>;
  verifyPersisted(ids: string[]): Promise<void>;
  now(): number;
  checkInterrupted(): void;
}
export interface RecoveryResult {
  target: FaultTarget; incidentIds: string[]; reportsAcceptedDuringOutage: number;
  reportsPersisted: number; notificationsRecovered: number;
  recoveryMs: number; recoveryLimitMs: number; withinRecoveryTarget: boolean;
}
export async function exerciseRecovery(h: RecoveryHarness, target: FaultTarget, limitMs = 30000): Promise<RecoveryResult> {
  let restored = false;
  let failure: unknown;
  try {
    h.checkInterrupted();
    // Restoration is attempted even if stop fails after partially stopping the container.
    await h.stop(target);
    h.checkInterrupted();
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) { h.checkInterrupted(); ids.push(await h.create(`Recuperación ${target} ${i + 1}`)); }
    await h.verifyBuffered(ids, target);
    h.checkInterrupted();
    const started = h.now();
    await h.start(target);
    await h.waitForDelivery(ids);
    const recoveryMs = Math.round(h.now() - started);
    await h.verifyPersisted(ids);
    restored = true;
    return { target, incidentIds: ids, reportsAcceptedDuringOutage: ids.length,
      reportsPersisted: ids.length, notificationsRecovered: ids.length,
      recoveryMs, recoveryLimitMs: limitMs, withinRecoveryTarget: recoveryMs <= limitMs };
  } catch (error) { failure = error; throw error; }
  finally {
    if (!restored) {
      try { await h.start(target); }
      catch (restoreError) {
        const message = failure instanceof Error ? failure.message : 'Experimento incompleto';
        throw new Error(`${message}. No se pudo restaurar ${target}; ejecuta docker compose start ${target}.`, { cause: restoreError });
      }
    }
  }
}

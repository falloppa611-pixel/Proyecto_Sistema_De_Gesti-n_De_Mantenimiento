import { describe, expect, it, vi } from 'vitest';
import { exerciseRecovery, type RecoveryHarness } from '../../scripts/experiments/recovery';
function fixture() {
  let time = 0;
  const h: RecoveryHarness = { stop: vi.fn().mockResolvedValue(undefined), start: vi.fn().mockResolvedValue(undefined),
    create: vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second'),
    verifyBuffered: vi.fn().mockResolvedValue(undefined), verifyPersisted: vi.fn().mockResolvedValue(undefined),
    waitForDelivery: vi.fn(async () => { time = 1250; }), now: () => time, checkInterrupted: vi.fn() };
  return h;
}
describe('Experimento de recuperación', () => {
  it('verifica efectos y registros antes de afirmar recuperación completa', async () => {
    const h = fixture(); const result = await exerciseRecovery(h, 'rabbitmq');
    expect(result).toMatchObject({ reportsPersisted: 2, notificationsRecovered: 2, recoveryMs: 1250, withinRecoveryTarget: true });
    expect(h.verifyBuffered).toHaveBeenCalledWith(['first', 'second'], 'rabbitmq');
    expect(h.verifyPersisted).toHaveBeenCalledWith(['first', 'second']);
  });
  it('intenta restaurar incluso si la orden de parada falla parcialmente', async () => {
    const h = fixture(); vi.mocked(h.stop).mockRejectedValue(new Error('partial stop'));
    await expect(exerciseRecovery(h, 'rabbitmq')).rejects.toThrow('partial stop');
    expect(h.start).toHaveBeenCalledWith('rabbitmq'); expect(h.create).not.toHaveBeenCalled();
  });
  it('restaura el consumidor cuando la API deja de aceptar reportes', async () => {
    const h = fixture(); vi.mocked(h.create).mockReset().mockRejectedValue(new Error('HTTP 503'));
    await expect(exerciseRecovery(h, 'notifications')).rejects.toThrow('HTTP 503');
    expect(h.start).toHaveBeenCalledWith('notifications'); expect(h.waitForDelivery).not.toHaveBeenCalled();
  });
  it('no presenta una entrega incompleta como recuperación exitosa', async () => {
    const h = fixture(); vi.mocked(h.waitForDelivery).mockRejectedValue(new Error('missing event'));
    await expect(exerciseRecovery(h, 'rabbitmq')).rejects.toThrow('missing event');
    expect(h.start).toHaveBeenCalledTimes(2); expect(h.verifyPersisted).not.toHaveBeenCalled();
  });
  it('conserva el tiempo real aunque exceda el umbral', async () => {
    const h = fixture(); expect(await exerciseRecovery(h, 'rabbitmq', 1000)).toMatchObject({ recoveryMs: 1250, withinRecoveryTarget: false });
  });
  it('informa una restauración fallida y el comando para recuperarla', async () => {
    const h = fixture(); vi.mocked(h.create).mockReset().mockRejectedValue(new Error('HTTP 503'));
    vi.mocked(h.start).mockRejectedValue(new Error('docker unavailable'));
    await expect(exerciseRecovery(h, 'notifications')).rejects.toThrow('docker compose start notifications');
  });
});

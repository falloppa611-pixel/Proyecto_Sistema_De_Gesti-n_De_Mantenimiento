import { EventEmitter } from 'node:events';
import type { ConfirmChannel } from 'amqplib';
import { describe, expect, it, vi } from 'vitest';
import { PublishOutboxService } from '../../src/modules/incidents/application/PublishOutboxService';
import { publishConfirmed } from '../../src/modules/incidents/adapters/amqp/RabbitEventPublisher';
import type { IncidentEvent } from '../../src/shared/domain/incident-events';

export const event: IncidentEvent = { eventId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', type: 'IncidenteCreado',
  schemaVersion: 1, occurredAt: '2026-12-04T20:00:00.000Z', data: {
    incidentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', reporterId: '11111111-1111-4111-8111-111111111111',
    assignedSpecialistId: null, status: 'En espera', incidentVersion: 1 } };
function fixture() {
  const store = { claimNext: vi.fn().mockResolvedValue({ eventId: event.eventId, leaseToken: 'lease', payload: event }),
    markPublished: vi.fn().mockResolvedValue(true), releaseFailure: vi.fn().mockResolvedValue(undefined) };
  const publisher = { send: vi.fn().mockResolvedValue(undefined) };
  return { store, publisher, service: new PublishOutboxService(store, publisher) };
}
describe('Publicación de outbox', () => {
  it('marca publicado solo después de confirmar el envío', async () => {
    const { store, publisher, service } = fixture();
    let confirm!: () => void;
    publisher.send.mockImplementation(() => new Promise<void>(resolve => { confirm = resolve; }));
    const result = service.publishOnce();
    await vi.waitFor(() => expect(publisher.send).toHaveBeenCalledOnce());
    expect(store.markPublished).not.toHaveBeenCalled();
    confirm(); expect(await result).toBe(true);
    expect(store.markPublished).toHaveBeenCalledWith(event.eventId, 'lease');
  });
  it('conserva para reintento el evento cuyo envío falla', async () => {
    const { store, publisher, service } = fixture(); publisher.send.mockRejectedValue(new Error('offline'));
    await expect(service.publishOnce()).rejects.toThrow('offline');
    expect(store.releaseFailure).toHaveBeenCalledWith(event.eventId, 'lease');
    expect(store.markPublished).not.toHaveBeenCalled();
  });
  it('no permite que un publicador con arrendamiento perdido marque la fila', async () => {
    const { store, service } = fixture(); store.markPublished.mockResolvedValue(false);
    await expect(service.publishOnce()).rejects.toThrow('lease');
    expect(store.releaseFailure).toHaveBeenCalledOnce();
  });
  it('rechaza un payload con un identificador distinto a la fila reclamada', async () => {
    const { store, publisher, service } = fixture();
    store.claimNext.mockResolvedValue({ eventId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', leaseToken: 'lease', payload: event });
    await expect(service.publishOnce()).rejects.toThrow('mismatch');
    expect(publisher.send).not.toHaveBeenCalled(); expect(store.releaseFailure).toHaveBeenCalledOnce();
  });
  it('no envía nada cuando no hay filas pendientes', async () => {
    const { store, publisher, service } = fixture(); store.claimNext.mockResolvedValue(null);
    expect(await service.publishOnce()).toBe(false); expect(publisher.send).not.toHaveBeenCalled();
  });
  it('rechaza un contrato desconocido antes de publicarlo', async () => {
    const { store, publisher, service } = fixture(); store.claimNext.mockResolvedValue({ eventId: event.eventId, leaseToken: 'lease', payload: { ...event, schemaVersion: 2 } });
    await expect(service.publishOnce()).rejects.toThrow(); expect(publisher.send).not.toHaveBeenCalled();
    expect(store.releaseFailure).toHaveBeenCalledOnce();
  });
});
class FakeChannel extends EventEmitter {
  callback?: (error: unknown) => void;
  writable = true;
  publish = vi.fn((_exchange: string, _key: string, _bytes: Buffer, _options: Record<string, unknown>, callback: (error: unknown) => void) => { this.callback = callback; return this.writable; });
}
describe('Confirmación AMQP', () => {
  it('espera el callback y envía un mensaje persistente y obligatorio con id estable', async () => {
    const channel = new FakeChannel(); let complete = false;
    const promise = publishConfirmed(channel as unknown as ConfirmChannel, event).then(() => { complete = true; });
    await Promise.resolve(); expect(complete).toBe(false);
    expect(channel.publish.mock.calls[0][3]).toMatchObject({ persistent: true, mandatory: true, messageId: event.eventId });
    channel.callback!(null); await promise; expect(complete).toBe(true);
  });
  it('rechaza mensajes devueltos sin ruta aunque llegue confirmación', async () => {
    const channel = new FakeChannel(); const promise = publishConfirmed(channel as unknown as ConfirmChannel, event);
    channel.emit('return', { properties: { messageId: event.eventId } }); channel.callback!(null);
    await expect(promise).rejects.toThrow('Unrouted');
  });
  it('rechaza una confirmación negativa', async () => {
    const channel = new FakeChannel(); const promise = publishConfirmed(channel as unknown as ConfirmChannel, event);
    channel.callback!(new Error('nack')); await expect(promise).rejects.toThrow('not confirmed');
  });
  it('limita la espera cuando no llega confirmación', async () => {
    const channel = new FakeChannel();
    await expect(publishConfirmed(channel as unknown as ConfirmChannel, event, 10)).rejects.toThrow('timeout');
  });
  it('respeta la señal de backpressure antes de enviar el siguiente mensaje', async () => {
    const channel = new FakeChannel(); channel.writable = false; let complete = false;
    const promise = publishConfirmed(channel as unknown as ConfirmChannel, event).then(() => { complete = true; });
    channel.callback!(null); await Promise.resolve(); expect(complete).toBe(false);
    channel.emit('drain'); await promise; expect(complete).toBe(true);
  });
  it('rechaza si el canal se cierra antes de confirmar', async () => {
    const channel = new FakeChannel(); const promise = publishConfirmed(channel as unknown as ConfirmChannel, event);
    channel.emit('close'); await expect(promise).rejects.toThrow('closed');
  });
});

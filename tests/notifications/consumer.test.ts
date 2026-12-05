import type { Channel, ConsumeMessage } from 'amqplib';
import { describe, expect, it, vi } from 'vitest';
import { handleDelivery } from '../../services/notifications/adapters/RabbitNotificationConsumer';
import { decodeIncidentEvent } from '../../services/notifications/adapters/eventDecoder';
import { ReceiveNotificationService } from '../../services/notifications/application/ReceiveNotificationService';
import type { IncidentEvent } from '../../src/shared/domain/incident-events';
const event: IncidentEvent = { eventId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', type: 'IncidenteCreado',
  schemaVersion: 1, occurredAt: '2026-12-04T20:00:00.000Z', data: {
    incidentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', reporterId: '11111111-1111-4111-8111-111111111111',
    assignedSpecialistId: null, status: 'En espera', incidentVersion: 1 } };
function fixture(body: unknown = event) {
  const message = { content: Buffer.from(JSON.stringify(body)) } as ConsumeMessage;
  const channel = { ack: vi.fn(), nack: vi.fn(), reject: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
  const receiver = { execute: vi.fn().mockResolvedValue(undefined) };
  return { message, channel, receiver };
}
describe('Consumo AMQP', () => {
  it('confirma la entrega después de completar la persistencia', async () => {
    const { message, channel, receiver } = fixture(); let persisted!: () => void;
    receiver.execute.mockImplementation(() => new Promise<void>(resolve => { persisted = resolve; }));
    const result = handleDelivery(channel as unknown as Channel, message, receiver);
    await vi.waitFor(() => expect(receiver.execute).toHaveBeenCalledOnce());
    expect(channel.ack).not.toHaveBeenCalled(); persisted();
    expect(await result).toBe('saved'); expect(channel.ack).toHaveBeenCalledWith(message);
  });
  it('reencola y cierra el canal ante un fallo de almacenamiento', async () => {
    const { message, channel, receiver } = fixture(); receiver.execute.mockRejectedValue(new Error('database offline'));
    expect(await handleDelivery(channel as unknown as Channel, message, receiver)).toBe('retry');
    expect(channel.ack).not.toHaveBeenCalled(); expect(channel.nack).toHaveBeenCalledWith(message, false, true);
    expect(channel.close).toHaveBeenCalledOnce();
  });
  it('rechaza sin reencolar un contrato desconocido', async () => {
    const { message, channel, receiver } = fixture({ ...event, schemaVersion: 2 });
    expect(await handleDelivery(channel as unknown as Channel, message, receiver)).toBe('invalid');
    expect(receiver.execute).not.toHaveBeenCalled(); expect(channel.reject).toHaveBeenCalledWith(message, false);
  });
  it('rechaza JSON incompleto antes de guardar', async () => {
    const { message, channel, receiver } = fixture(); message.content = Buffer.from('{');
    expect(await handleDelivery(channel as unknown as Channel, message, receiver)).toBe('invalid');
    expect(receiver.execute).not.toHaveBeenCalled();
  });
  it('valida también formato de fechas y campos adicionales mediante JSON Schema', () => {
    for (const bad of [{ ...event, occurredAt: '2026-02-30T12:00:00Z' }, { ...event, secret: 'extra' }]) {
      expect(() => decodeIncidentEvent(Buffer.from(JSON.stringify(bad)))).toThrow();
    }
  });
  it('convierte el evento en una notificación interna del reportante', async () => {
    const store = { save: vi.fn().mockResolvedValue(undefined), listForUser: vi.fn(), diagnostic: vi.fn() };
    await new ReceiveNotificationService(store).execute(event);
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ id: event.eventId,
      recipientId: event.data.reporterId, incidentId: event.data.incidentId, incidentVersion: 1,
      message: expect.stringContaining('En espera') }));
  });
});

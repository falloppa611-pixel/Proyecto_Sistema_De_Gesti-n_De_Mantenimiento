import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNotificationApp } from '../../services/notifications/app';
import { CoreIdentityClient } from '../../services/notifications/adapters/CoreIdentityClient';
import { DomainError, UnauthorizedError } from '../../src/shared/domain/errors';
const servers: Server[] = [];
const user = { id: '11111111-1111-4111-8111-111111111111', role: 'estudiante' as const, institutionalCode: 'EST-001', specialty: null };
const eventId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
async function setup() {
  const store = { save: vi.fn(), listForUser: vi.fn().mockResolvedValue([]), diagnostic: vi.fn().mockResolvedValue({ eventId, deliveryCount: 3 }) };
  const identities = { resolve: vi.fn(async (header?: string) => {
    if (header === 'Bearer student') return user;
    if (header === 'Bearer admin') return { ...user, role: 'admin' as const };
    throw new UnauthorizedError('Invalid');
  }) };
  const server = createNotificationApp(store, identities, async () => true).listen(0, '127.0.0.1'); servers.push(server);
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, store, identities };
}
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve()); server.closeAllConnections();
  })));
});
describe('Permisos de notificaciones', () => {
  it('requiere una sesión antes de leer', async () => {
    const { base, store } = await setup(); expect((await fetch(base + '/api/notifications')).status).toBe(401);
    expect(store.listForUser).not.toHaveBeenCalled();
  });
  it('consulta exclusivamente el usuario validado y rechaza elegir otro destinatario', async () => {
    const { base, store } = await setup();
    expect((await fetch(base + '/api/notifications', { headers: { authorization: 'Bearer student' } })).status).toBe(200);
    expect(store.listForUser).toHaveBeenCalledWith(user.id);
    expect((await fetch(base + '/api/notifications?recipientId=other', { headers: { authorization: 'Bearer student' } })).status).toBe(403);
    expect(store.listForUser).toHaveBeenCalledTimes(1);
  });
  it('limita el volumen de lectura y rechaza límites fuera de rango', async () => {
    const { base, store } = await setup(); const headers = { authorization: 'Bearer student' };
    expect((await fetch(base + '/api/notifications?limit=25', { headers })).status).toBe(200);
    expect(store.listForUser).toHaveBeenCalledWith(user.id, 25);
    for (const limit of ['0', '501', 'x', '-1', '1.5']) {
      expect((await fetch(base + '/api/notifications?limit=' + limit, { headers })).status).toBe(400);
    }
    expect(store.listForUser).toHaveBeenCalledTimes(1);
  });
  it('filtra un incidente manteniendo la identidad de la sesión', async () => {
    const { base, store } = await setup();
    const response = await fetch(base + '/api/notifications?limit=25&incidentId=' + eventId,
      { headers: { authorization: 'Bearer student' } });
    expect(response.status).toBe(200);
    expect(store.listForUser).toHaveBeenCalledWith(user.id, 25, eventId);
  });
  it('rechaza identificadores inválidos y parámetros repetidos antes de consultar', async () => {
    const { base, store } = await setup();
    for (const query of ['incidentId=invalid', 'incidentId=', 'incidentId=' + eventId + '&incidentId=' + eventId]) {
      expect((await fetch(base + '/api/notifications?' + query,
        { headers: { authorization: 'Bearer student' } })).status).toBe(400);
    }
    expect(store.listForUser).not.toHaveBeenCalled();
  });
  it('el filtro por incidente no permite elegir otro propietario', async () => {
    const { base, store } = await setup();
    expect((await fetch(base + '/api/notifications?recipientId=other&incidentId=' + eventId,
      { headers: { authorization: 'Bearer student' } })).status).toBe(403);
    expect(store.listForUser).not.toHaveBeenCalled();
  });
  it('reserva el diagnóstico de entregas al administrador', async () => {
    const { base, store } = await setup();
    expect((await fetch(base + '/api/notifications/diagnostics/' + eventId, { headers: { authorization: 'Bearer student' } })).status).toBe(403);
    expect(store.diagnostic).not.toHaveBeenCalled();
    const response = await fetch(base + '/api/notifications/diagnostics/' + eventId, { headers: { authorization: 'Bearer admin' } });
    expect(response.status).toBe(200); expect((await response.json() as any).data.deliveryCount).toBe(3);
  });
  it('responde 503 si no puede validar la identidad', async () => {
    const { base, store, identities } = await setup(); identities.resolve.mockRejectedValue(new DomainError('Unavailable', 503, 'IDENTITY_UNAVAILABLE'));
    expect((await fetch(base + '/api/notifications', { headers: { authorization: 'Bearer student' } })).status).toBe(503);
    expect(store.listForUser).not.toHaveBeenCalled();
  });
});
describe('Cliente de identidad del núcleo', () => {
  it('envía el token al contrato público de identidad', async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: user }), { status: 200 })); vi.stubGlobal('fetch', mock);
    const authorization = 'Bearer ' + 'a'.repeat(43);
    expect(await new CoreIdentityClient('http://core:3000').resolve(authorization)).toEqual(user);
    expect(mock.mock.calls[0][0]).toBe('http://core:3000/api/auth/me');
    expect(mock.mock.calls[0][1].headers).toEqual({ authorization });
  });
  it('rechaza sesión ausente y credenciales rechazadas por el núcleo', async () => {
    const mock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 })); vi.stubGlobal('fetch', mock);
    await expect(new CoreIdentityClient('http://core').resolve()).rejects.toMatchObject({ statusCode: 401 });
    expect(mock).not.toHaveBeenCalled();
    await expect(new CoreIdentityClient('http://core').resolve('Bearer ' + 'a'.repeat(43))).rejects.toMatchObject({ statusCode: 401 });
  });
  it('trata un fallo de red como indisponibilidad, sin conceder acceso', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
    await expect(new CoreIdentityClient('http://core').resolve('Bearer ' + 'a'.repeat(43))).rejects.toMatchObject({ statusCode: 503 });
  });
});

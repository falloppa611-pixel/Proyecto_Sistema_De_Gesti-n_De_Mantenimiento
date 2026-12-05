import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppWithDependencies } from '../src/app';
import { createTestDependencies, testUsers } from './helpers/fakes';
import { DEMO_PASSWORD } from './helpers/demo-credential';

const servers: Server[] = [];
async function startApi(dependencies = createTestDependencies()) {
  const server = createAppWithDependencies(dependencies).listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${address.port}`, dependencies };
}
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  })));
});
const validIncident = {
  reporterCode: 'EST-001', location: 'Aula 204', categoryId: 1,
  severity: 'media', description: 'Las luces del aula no encienden.',
};
async function request(base: string, method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(base + path, { method, headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = response.status === 204 ? null : await response.json();
  return { response, body: data as any };
}
async function login(base: string, code = 'EST-001', role = 'estudiante') {
  const result = await request(base, 'POST', '/api/auth/validate', {
    institutionalCode: code, role, password: DEMO_PASSWORD,
  });
  expect(result.response.status).toBe(200);
  return result.body.accessToken as string;
}
async function create(base: string, token: string, body: unknown = validIncident) {
  const result = await request(base, 'POST', '/api/incidents', body, token);
  expect(result.response.status).toBe(201);
  return result.body.data as Record<string, any>;
}

describe('API HTTP del SGM con identidad de sesión', () => {
  it('responde el health check público', async () => {
    const { baseUrl } = await startApi();
    const result = await request(baseUrl, 'GET', '/health');
    expect(result.response.status).toBe(200);
    expect(result.body).toEqual({ status: 'ok' });
  });

  it('valida código, rol y contraseña y entrega una sesión sin revelar secretos', async () => {
    const { baseUrl, dependencies } = await startApi();
    const result = await request(baseUrl, 'POST', '/api/auth/validate', {
      institutionalCode: 'EST-001', role: 'estudiante', password: DEMO_PASSWORD,
    });
    expect(result.response.status).toBe(200);
    expect(result.body.data.institutionalCode).toBe('EST-001');
    expect(result.body.accessToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.body.tokenType).toBe('Bearer');
    expect(new Date(result.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(result.response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify(result.body)).not.toContain(DEMO_PASSWORD);
    expect(JSON.stringify(result.body)).not.toContain('password_hash');
    const [stored] = [...dependencies.authentication.sessions.values()];
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.tokenHash).not.toBe(result.body.accessToken);
  });

  it('rechaza código, rol o contraseña incorrectos y contraseña ausente', async () => {
    const { baseUrl } = await startApi();
    for (const body of [
      { institutionalCode: 'NO-EXISTE', role: 'estudiante', password: DEMO_PASSWORD },
      { institutionalCode: 'EST-001', role: 'docente', password: DEMO_PASSWORD },
      { institutionalCode: 'EST-001', role: 'estudiante', password: 'incorrecta' },
    ]) {
      expect((await request(baseUrl, 'POST', '/api/auth/validate', body)).response.status).toBe(401);
    }
    const missing = await request(baseUrl, 'POST', '/api/auth/validate', {
      institutionalCode: 'EST-001', role: 'estudiante',
    });
    expect(missing.response.status).toBe(400);
  });

  it('exige sesión para catálogo, listado, creación, historial y actualización', async () => {
    const { baseUrl } = await startApi();
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    for (const [method, path, body] of [
      ['GET', '/api/catalog', undefined], ['GET', '/api/incidents', undefined],
      ['POST', '/api/incidents', validIncident],
      ['GET', `/api/incidents/${id}/history`, undefined],
      ['PATCH', `/api/incidents/${id}/status`, { expectedVersion: 1, status: 'En proceso' }],
    ] as const) {
      expect((await request(baseUrl, method, path, body)).response.status).toBe(401);
    }
    expect((await request(baseUrl, 'GET', '/api/incidents', undefined, 'A'.repeat(43))).response.status).toBe(401);
  });

  it('publica el catálogo para un usuario autenticado', async () => {
    const { baseUrl } = await startApi();
    const token = await login(baseUrl);
    const result = await request(baseUrl, 'GET', '/api/catalog', undefined, token);
    expect(result.response.status).toBe(200);
    expect(result.body.data).toHaveLength(8);
    expect(result.body.data.some((category: any) => category.name === 'Electricidad')).toBe(true);
  });

  it('crea un incidente y lo asigna automáticamente al técnico disponible', async () => {
    const { baseUrl } = await startApi();
    const incident = await create(baseUrl, await login(baseUrl));
    expect(incident.status).toBe('Asignado');
    expect(incident.priority).toBe('alta');
    expect(incident.assignedSpecialistCode).toBe('TEC-ELEC-01');
    expect(incident.notificationMessage).toContain('Jorge Ramírez');
    expect(incident.id).toMatch(/^[a-f0-9-]{36}$/i);
  });

  it('deja el incidente En espera cuando no hay técnico disponible', async () => {
    const { baseUrl } = await startApi();
    const incident = await create(baseUrl, await login(baseUrl), { ...validIncident, categoryId: 5 });
    expect(incident.status).toBe('En espera');
    expect(incident.assignedSpecialistId).toBeNull();
  });

  it('valida campos y rechaza suplantar al reportante', async () => {
    const { baseUrl } = await startApi();
    const token = await login(baseUrl);
    expect((await request(baseUrl, 'POST', '/api/incidents', { ...validIncident, description: '' }, token)).response.status).toBe(400);
    expect((await request(baseUrl, 'POST', '/api/incidents', { ...validIncident, reporterCode: 'DOC-001' }, token)).response.status).toBe(403);
    const { reporterCode: ignored, ...withoutCode } = validIncident;
    expect((await create(baseUrl, token, withoutCode)).reporterCode).toBe('EST-001');
  });

  it('recorre crear, listar, filtrar, actualizar e historial con las sesiones correctas', async () => {
    const { baseUrl } = await startApi();
    const student = await login(baseUrl);
    const technician = await login(baseUrl, 'TEC-ELEC-01', 'tecnico');
    const incident = await create(baseUrl, student);
    const list = await request(baseUrl, 'GET', '/api/incidents', undefined, student);
    expect(list.body.data).toHaveLength(1);
    const filtered = await request(baseUrl, 'GET', '/api/incidents?specialistCode=TEC-ELEC-01', undefined, technician);
    expect(filtered.response.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    const updated = await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`, { expectedVersion: 1, status: 'En proceso' }, technician);
    expect(updated.response.status).toBe(200);
    expect(updated.body.data.status).toBe('En proceso');
    const history = await request(baseUrl, 'GET', `/api/incidents/${incident.id}/history`, undefined, student);
    expect(history.response.status).toBe(200);
    expect(history.body.data).toMatchObject([{
      previousStatus: 'Asignado', newStatus: 'En proceso', changedByCode: 'TEC-ELEC-01',
    }]);
    expect(history.body.data[0].changedAt).toBeTruthy();
  });

  it('cada reportante solo ve sus incidentes; el administrador puede ver todos', async () => {
    const { baseUrl } = await startApi();
    const student = await login(baseUrl);
    const teacher = await login(baseUrl, 'DOC-001', 'docente');
    const admin = await login(baseUrl, 'ADM-001', 'admin');
    await create(baseUrl, student);
    await create(baseUrl, teacher, { ...validIncident, reporterCode: 'DOC-001' });
    const mine = await request(baseUrl, 'GET', '/api/incidents', undefined, student);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].reporterCode).toBe('EST-001');
    expect((await request(baseUrl, 'GET', '/api/incidents', undefined, admin)).body.data).toHaveLength(2);
    expect((await request(baseUrl, 'GET', '/api/incidents?specialistCode=TEC-ELEC-01', undefined, student)).response.status).toBe(403);
  });

  it('bloquea a un técnico ajeno, aunque envíe el código del técnico autorizado', async () => {
    const { baseUrl } = await startApi();
    const incident = await create(baseUrl, await login(baseUrl));
    const foreign = await login(baseUrl, 'TEC-CLIM-01', 'tecnico');
    for (const body of [{ expectedVersion: 1, status: 'En proceso' }, { expectedVersion: 1, specialistCode: 'TEC-ELEC-01', status: 'En proceso' }]) {
      expect((await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`, body, foreign)).response.status).toBe(403);
    }
    expect((await request(baseUrl, 'GET', `/api/incidents/${incident.id}/history`, undefined, foreign)).response.status).toBe(403);
  });

  it('un técnico de la misma especialidad no ve ni modifica casos asignados a otro', async () => {
    const extra = { ...testUsers[3], id: '88888888-8888-4888-8888-888888888888', institutionalCode: 'TEC-ELEC-02' };
    const { baseUrl } = await startApi(createTestDependencies([...testUsers, extra]));
    const incident = await create(baseUrl, await login(baseUrl));
    const other = await login(baseUrl, 'TEC-ELEC-02', 'tecnico');
    expect((await request(baseUrl, 'GET', '/api/incidents', undefined, other)).body.data).toEqual([]);
    expect((await request(baseUrl, 'GET', `/api/incidents/${incident.id}/history`, undefined, other)).response.status).toBe(403);
    expect((await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`, { expectedVersion: 1, status: 'En proceso' }, other)).response.status).toBe(403);
  });

  it('exige justificación para Pausado y rechaza estados inválidos', async () => {
    const { baseUrl } = await startApi();
    const incident = await create(baseUrl, await login(baseUrl));
    const technician = await login(baseUrl, 'TEC-ELEC-01', 'tecnico');
    for (const status of ['Pausado', 'Resuelto']) {
      expect((await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`, { status, expectedVersion: 1 }, technician)).response.status).toBe(400);
    }
    const paused = await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`, { expectedVersion: 1,
      status: 'Pausado', justification: 'Falta un repuesto.',
    }, technician);
    expect(paused.response.status).toBe(200);
    const history = await request(baseUrl, 'GET', `/api/incidents/${incident.id}/history`, undefined, technician);
    expect(history.body.data[0].justification).toBe('Falta un repuesto.');
  });

  it('responde 404 para un incidente o historial inexistente', async () => {
    const { baseUrl } = await startApi();
    const token = await login(baseUrl, 'TEC-ELEC-01', 'tecnico');
    const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    expect((await request(baseUrl, 'PATCH', `/api/incidents/${id}/status`, { expectedVersion: 1, status: 'En proceso' }, token)).response.status).toBe(404);
    expect((await request(baseUrl, 'GET', `/api/incidents/${id}/history`, undefined, token)).response.status).toBe(404);
  });

  it('responde 400 cuando el cuerpo no es JSON válido', async () => {
    const { baseUrl } = await startApi();
    const response = await fetch(baseUrl + '/api/incidents', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{esto no es json',
    });
    expect(response.status).toBe(400);
    expect((await response.json() as any).code).toBe('INVALID_JSON');
  });

  it('publica el contrato OpenAPI sin exigir sesión', async () => {
    const { baseUrl } = await startApi();
    const response = await fetch(baseUrl + '/openapi.yaml');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/yaml');
    const document = await response.text();
    expect(document).toContain('openapi: 3.0.3');
    expect(document).toContain('/api/auth/validate:');
    expect(document).toContain('/api/incidents/{id}/status:');
    expect(document).toContain('expectedVersion');
  });

  it('rechaza sesiones caducadas y revoca la sesión al cerrar sesión', async () => {
    const { baseUrl, dependencies } = await startApi();
    const expired = await login(baseUrl);
    for (const session of dependencies.authentication.sessions.values()) session.expiresAt = new Date(0);
    expect((await request(baseUrl, 'GET', '/api/catalog', undefined, expired)).response.status).toBe(401);
    const token = await login(baseUrl);
    expect((await request(baseUrl, 'POST', '/api/auth/logout', undefined, token)).response.status).toBe(204);
    expect((await request(baseUrl, 'GET', '/api/catalog', undefined, token)).response.status).toBe(401);
  });

  it('QA-03: bloquea y audita 100 intentos no autorizados sin cambiar estado ni historial', async () => {
    const { baseUrl, dependencies } = await startApi();
    const student = await login(baseUrl);
    const foreign = await login(baseUrl, 'TEC-CLIM-01', 'tecnico');
    const incident = await create(baseUrl, student);
    const results = await Promise.all(Array.from({ length: 100 }, (_, i) => request(
      baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`,
      { expectedVersion: 1, specialistCode: 'TEC-ELEC-01', status: 'Terminado' }, i < 50 ? student : foreign,
    )));
    expect(results.every((result) => result.response.status === 403)).toBe(true);
    expect((await dependencies.incidents.findById(incident.id))?.status).toBe('Asignado');
    expect(await dependencies.incidents.findHistory(incident.id)).toEqual([]);
    expect(dependencies.authentication.denials).toHaveLength(100);
    expect(dependencies.authentication.denials.every((entry) => entry.path === `/api/incidents/${incident.id}/status`)).toBe(true);
    expect(dependencies.authentication.denials.filter((entry) => entry.actorId === testUsers[0].id)).toHaveLength(50);
    expect(dependencies.authentication.denials.filter((entry) => entry.actorId === testUsers[4].id)).toHaveLength(50);
    expect(dependencies.authentication.denials.every((entry) => entry.actorId && entry.statusCode === 403 && entry.occurredAt instanceof Date)).toBe(true);
  });
});


describe('Contrato HTTP de versionado', () => {
  it('responde 409 para una version obsoleta y mantiene un solo historial', async () => {
    const { baseUrl, dependencies } = await startApi();
    const student = await login(baseUrl);
    const technician = await login(baseUrl, 'TEC-ELEC-01', 'tecnico');
    const incident = await create(baseUrl, student);
    expect(incident.version).toBe(1);
    const accepted = await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`,
      { status: 'En proceso', expectedVersion: 1 }, technician);
    expect(accepted.response.status).toBe(200);
    expect(accepted.body.data.version).toBe(2);
    const stale = await request(baseUrl, 'PATCH', `/api/incidents/${incident.id}/status`,
      { status: 'Terminado', expectedVersion: 1 }, technician);
    expect(stale.response.status).toBe(409);
    expect(stale.body.code).toBe('CONFLICT');
    expect(await dependencies.incidents.findHistory(incident.id)).toHaveLength(1);
    expect(await dependencies.incidents.pendingEvents()).toHaveLength(2);
  });
});


describe('Identidad para comunicación entre servicios', () => {
  it('expone solo el perfil validado de la sesión en auth/me', async () => {
    const { baseUrl } = await startApi();
    const token = await login(baseUrl);
    const result = await request(baseUrl, 'GET', '/api/auth/me', undefined, token);
    expect(result.response.status).toBe(200);
    expect(result.body.data.institutionalCode).toBe('EST-001');
    expect(result.body.accessToken).toBeUndefined();
    expect(result.body.data.password_hash).toBeUndefined();
    expect((await request(baseUrl, 'GET', '/api/auth/me')).response.status).toBe(401);
  });
});

import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppWithDependencies } from '../src/app';
import { createTestDependencies } from './helpers/fakes';

const servers: Server[] = [];

async function startApi() {
  const server = createAppWithDependencies(createTestDependencies()).listen(0);
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${address.port}` };
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) => new Promise<void>((resolve) => server.close(() => resolve())),
    ),
  );
});

const validIncident = {
  reporterCode: 'EST-001',
  location: 'Aula 204',
  categoryId: 1,
  severity: 'media',
  description: 'Las luces del aula no encienden.',
};

async function postJson(baseUrl: string, path: string, body: unknown) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, body: (await response.json()) as Record<string, any> };
}

async function patchJson(baseUrl: string, path: string, body: unknown) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, body: (await response.json()) as Record<string, any> };
}

describe('API HTTP del SGM', () => {
  it('responde el health check', async () => {
    const { baseUrl } = await startApi();
    const response = await fetch(`${baseUrl}/health`);
    const body = (await response.json()) as { status: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
  });

  it('valida un usuario institucional y rechaza código o rol incorrectos', async () => {
    const { baseUrl } = await startApi();

    const ok = await postJson(baseUrl, '/api/auth/validate', {
      institutionalCode: 'EST-001',
      role: 'estudiante',
    });
    expect(ok.response.status).toBe(200);
    expect(ok.body.data.institutionalCode).toBe('EST-001');

    const notFound = await postJson(baseUrl, '/api/auth/validate', {
      institutionalCode: 'NO-EXISTE',
      role: 'estudiante',
    });
    expect(notFound.response.status).toBe(404);

    const wrongRole = await postJson(baseUrl, '/api/auth/validate', {
      institutionalCode: 'EST-001',
      role: 'docente',
    });
    expect(wrongRole.response.status).toBe(401);
  });

  it('publica el catálogo configurado', async () => {
    const { baseUrl } = await startApi();
    const response = await fetch(`${baseUrl}/api/catalog`);
    const body = (await response.json()) as { data: Array<Record<string, any>> };

    expect(response.status).toBe(200);
    expect(body.data.length).toBeGreaterThanOrEqual(4);
    expect(body.data.some((category) => category.name === 'Electricidad')).toBe(true);
    expect(body.data[0]).toHaveProperty('defaultPriority');
  });

  it('crea un incidente y lo asigna automáticamente a un técnico disponible', async () => {
    const { baseUrl } = await startApi();
    const { response, body } = await postJson(baseUrl, '/api/incidents', validIncident);

    expect(response.status).toBe(201);
    expect(body.data.status).toBe('Asignado');
    expect(body.data.priority).toBe('alta');
    expect(body.data.assignedSpecialistCode).toBe('TEC-ELEC-01');
    expect(body.notificationMessage).toContain('Jorge Ramírez');
    expect(body.data.id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('deja el incidente En espera cuando no hay técnico disponible', async () => {
    const { baseUrl } = await startApi();
    const { response, body } = await postJson(baseUrl, '/api/incidents', {
      ...validIncident,
      categoryId: 5,
    });

    expect(response.status).toBe(201);
    expect(body.data.status).toBe('En espera');
    expect(body.data.assignedSpecialistId).toBeNull();
    expect(body.notificationMessage).toContain('En espera');
  });

  it('responde 400 si faltan campos y 404 si el reportante no existe', async () => {
    const { baseUrl } = await startApi();

    const invalid = await postJson(baseUrl, '/api/incidents', {
      ...validIncident,
      description: '',
    });
    expect(invalid.response.status).toBe(400);

    const notFound = await postJson(baseUrl, '/api/incidents', {
      ...validIncident,
      reporterCode: 'NO-EXISTE',
    });
    expect(notFound.response.status).toBe(404);
  });

  it('recorre el flujo completo: crear, listar, filtrar, actualizar e historial', async () => {
    const { baseUrl } = await startApi();
    const created = await postJson(baseUrl, '/api/incidents', validIncident);
    const incidentId = created.body.data.id as string;

    const list = await fetch(`${baseUrl}/api/incidents`);
    const listBody = (await list.json()) as { data: Array<Record<string, any>> };
    expect(list.status).toBe(200);
    expect(listBody.data).toHaveLength(1);

    const filtered = await fetch(
      `${baseUrl}/api/incidents?specialistCode=TEC-ELEC-01`,
    );
    const filteredBody = (await filtered.json()) as { data: Array<Record<string, any>> };
    expect(filtered.status).toBe(200);
    expect(filteredBody.data).toHaveLength(1);

    const updated = await patchJson(
      baseUrl,
      `/api/incidents/${incidentId}/status`,
      { specialistCode: 'TEC-ELEC-01', status: 'En proceso' },
    );
    expect(updated.response.status).toBe(200);
    expect(updated.body.data.status).toBe('En proceso');

    const history = await fetch(`${baseUrl}/api/incidents/${incidentId}/history`);
    const historyBody = (await history.json()) as { data: Array<Record<string, any>> };
    expect(history.status).toBe(200);
    expect(historyBody.data).toHaveLength(1);
    expect(historyBody.data[0]).toMatchObject({
      previousStatus: 'Asignado',
      newStatus: 'En proceso',
      changedByCode: 'TEC-ELEC-01',
    });
    expect(historyBody.data[0].changedAt).toBeTruthy();
  });

  it('bloquea a un técnico ajeno con 403', async () => {
    const { baseUrl } = await startApi();
    const created = await postJson(baseUrl, '/api/incidents', validIncident);
    const incidentId = created.body.data.id as string;

    const response = await patchJson(
      baseUrl,
      `/api/incidents/${incidentId}/status`,
      { specialistCode: 'TEC-CLIM-01', status: 'En proceso' },
    );

    expect(response.response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('exige justificación para Pausado y rechaza estados inválidos', async () => {
    const { baseUrl } = await startApi();
    const created = await postJson(baseUrl, '/api/incidents', validIncident);
    const incidentId = created.body.data.id as string;

    const withoutJustification = await patchJson(
      baseUrl,
      `/api/incidents/${incidentId}/status`,
      { specialistCode: 'TEC-ELEC-01', status: 'Pausado' },
    );
    expect(withoutJustification.response.status).toBe(400);

    const invalidStatus = await patchJson(
      baseUrl,
      `/api/incidents/${incidentId}/status`,
      { specialistCode: 'TEC-ELEC-01', status: 'Resuelto' },
    );
    expect(invalidStatus.response.status).toBe(400);
  });

  it('responde 404 para incidentes e historiales inexistentes', async () => {
    const { baseUrl } = await startApi();
    const missingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    const patch = await patchJson(
      baseUrl,
      `/api/incidents/${missingId}/status`,
      { specialistCode: 'TEC-ELEC-01', status: 'En proceso' },
    );
    expect(patch.response.status).toBe(404);

    const history = await fetch(`${baseUrl}/api/incidents/${missingId}/history`);
    expect(history.status).toBe(404);
  });

  it('responde 400 cuando el cuerpo no es JSON válido', async () => {
    const { baseUrl } = await startApi();
    const response = await fetch(`${baseUrl}/api/incidents`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{esto no es json',
    });
    const body = (await response.json()) as { code: string };

    expect(response.status).toBe(400);
    expect(body.code).toBe('INVALID_JSON');
  });

  it('publica el contrato OpenAPI en /openapi.yaml', async () => {
    const { baseUrl } = await startApi();
    const response = await fetch(`${baseUrl}/openapi.yaml`);
    const document = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/yaml');
    expect(document).toContain('openapi: 3.0.3');
    expect(document).toContain('/api/incidents:');
    expect(document).toContain('/api/auth/validate:');
    expect(document).toContain('/api/incidents/{id}/status:');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { ValidateUserService } from '../../src/modules/users/application/ValidateUserService';
import type { UserRepository } from '../../src/modules/users/index';
import { InstitutionalUser } from '../../src/modules/users/domain/user';

const student: InstitutionalUser = {
  id: '11111111-1111-4111-8111-111111111111',
  institutionalCode: 'EST-001',
  fullName: 'Ana Torres',
  role: 'estudiante',
  specialty: null,
  isAvailable: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

function setup() {
  const findByInstitutionalCode = vi.fn();
  const users: UserRepository = {
    findByInstitutionalCode,
    findById: vi.fn(),
    findAvailableSpecialistBySpecialty: vi.fn(),
  };
  const service = new ValidateUserService(users);
  return { service, findByInstitutionalCode };
}

describe('ValidateUserService (CU-01)', () => {
  it('valida un usuario existente cuando el rol coincide', async () => {
    const { service, findByInstitutionalCode } = setup();
    findByInstitutionalCode.mockResolvedValue(student);

    const result = await service.execute({
      institutionalCode: ' EST-001 ',
      role: 'estudiante',
    });

    expect(findByInstitutionalCode).toHaveBeenCalledWith('EST-001');
    expect(result).toEqual(student);
  });

  it('responde 404 cuando el código institucional no existe', async () => {
    const { service, findByInstitutionalCode } = setup();
    findByInstitutionalCode.mockResolvedValue(null);

    await expect(
      service.execute({ institutionalCode: 'NO-EXISTE', role: 'estudiante' }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });

  it('responde 401 cuando el rol no coincide con el registrado', async () => {
    const { service, findByInstitutionalCode } = setup();
    findByInstitutionalCode.mockResolvedValue(student);

    await expect(
      service.execute({ institutionalCode: 'EST-001', role: 'docente' }),
    ).rejects.toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
  });

  it('rechaza un rol inválido con 400', async () => {
    const { service, findByInstitutionalCode } = setup();

    await expect(
      service.execute({ institutionalCode: 'EST-001', role: 'superadmin' }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(findByInstitutionalCode).not.toHaveBeenCalled();
  });

  it('rechaza un cuerpo sin código o con campos adicionales', async () => {
    const { service } = setup();

    await expect(service.execute({ role: 'estudiante' })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(
      service.execute({ institutionalCode: 'EST-001', role: 'estudiante', extra: true }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

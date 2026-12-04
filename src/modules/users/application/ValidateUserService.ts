import { NotFoundError, UnauthorizedError, ValidationError } from '../../../shared/domain/errors';
import type { UserRepository } from '../domain/UserRepository';
import { InstitutionalUser, isUserRole, USER_ROLES } from '../domain/user';
import { ensureObject, rejectUnexpectedFields, requiredText } from '../../../shared/application/validation';

/**
 * CU-01: validar que el usuario pertenece a la institución y que el rol
 * declarado coincide con el registrado en la base de datos simulada (R-02, R-04).
 */
export class ValidateUserService {
  constructor(private readonly users: UserRepository) {}

  async execute(input: unknown): Promise<InstitutionalUser> {
    const body = ensureObject(input);
    rejectUnexpectedFields(body, ['institutionalCode', 'role']);

    const institutionalCode = requiredText(body.institutionalCode, 'institutionalCode', 40);

    if (!isUserRole(body.role)) {
      throw new ValidationError(`role debe ser uno de: ${USER_ROLES.join(', ')}.`);
    }

    const user = await this.users.findByInstitutionalCode(institutionalCode);
    if (!user) {
      throw new NotFoundError(
        `No existe un usuario institucional con el código ${institutionalCode}.`,
      );
    }

    if (user.role !== body.role) {
      throw new UnauthorizedError(
        `El usuario ${institutionalCode} no tiene el rol ${body.role}.`,
      );
    }

    return user;
  }
}

import { createHash, randomBytes } from 'node:crypto';
import { UnauthorizedError, ValidationError } from '../../../shared/domain/errors';
import { ensureObject, rejectUnexpectedFields, requiredText } from '../../../shared/application/validation';
import type { CredentialRepository, PasswordVerifier, SessionRepository } from '../domain/authentication';
import type { UserRepository } from '../domain/UserRepository';
import { isUserRole } from '../domain/user';

export function tokenDigest(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class AuthenticationService {
  constructor(
    private readonly users: UserRepository,
    private readonly credentials: CredentialRepository,
    private readonly sessions: SessionRepository,
    private readonly passwords: PasswordVerifier,
    private readonly lifetimeMs = 2 * 60 * 60 * 1000,
  ) {}

  async login(input: unknown) {
    const body = ensureObject(input);
    rejectUnexpectedFields(body, ['institutionalCode', 'role', 'password']);
    const code = requiredText(body.institutionalCode, 'institutionalCode', 40);
    if (!isUserRole(body.role)) throw new ValidationError('role no es válido.');
    if (typeof body.password !== 'string' || body.password.length < 1 || body.password.length > 200) {
      throw new ValidationError('password es obligatoria y debe tener como máximo 200 caracteres.');
    }
    const user = await this.users.findByInstitutionalCode(code);
    const passwordHash = user ? await this.credentials.getPasswordHash(user.id) : null;
    const validPassword = await this.passwords.verify(body.password, passwordHash);
    if (!user || user.role !== body.role || !validPassword) {
      throw new UnauthorizedError('Código, rol o contraseña incorrectos.');
    }
    const accessToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.lifetimeMs);
    await this.sessions.createSession({ tokenHash: tokenDigest(accessToken), userId: user.id, expiresAt });
    return { data: user, accessToken, tokenType: 'Bearer' as const, expiresAt };
  }

  async resolve(token: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new UnauthorizedError('Sesión no válida.');
    const session = await this.sessions.findSession(tokenDigest(token));
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError('Sesión no válida o caducada.');
    }
    const user = await this.users.findById(session.userId);
    if (!user) throw new UnauthorizedError('Sesión no válida.');
    return user;
  }

  async logout(token: string): Promise<void> {
    await this.sessions.deleteSession(tokenDigest(token));
  }
}

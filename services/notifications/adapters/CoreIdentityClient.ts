import type { AuthenticatedIdentity } from '../../../src/shared/domain/identity';
import { UnauthorizedError, DomainError } from '../../../src/shared/domain/errors';
export interface IdentityResolver { resolve(authorization?: string): Promise<AuthenticatedIdentity> }
export class CoreIdentityClient implements IdentityResolver {
  constructor(private readonly coreUrl: string) {}
  async resolve(authorization?: string): Promise<AuthenticatedIdentity> {
    if (!authorization || !/^Bearer [A-Za-z0-9_-]{43}$/i.test(authorization)) throw new UnauthorizedError('Se requiere una sesión válida.');
    try {
      const response = await fetch(this.coreUrl.replace(/\/$/, '') + '/api/auth/me', {
        headers: { authorization }, signal: AbortSignal.timeout(2000) });
      if (response.status === 401) throw new UnauthorizedError('Sesión no válida o caducada.');
      if (!response.ok) throw new Error('Identity unavailable');
      const body = await response.json() as { data?: AuthenticatedIdentity };
      if (!body.data || typeof body.data.id !== 'string' ||
        !['estudiante','docente','personal','tecnico','admin'].includes(body.data.role)) throw new Error('Invalid identity response');
      return body.data;
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      throw new DomainError('El servicio de identidad no está disponible.', 503, 'IDENTITY_UNAVAILABLE');
    }
  }
}

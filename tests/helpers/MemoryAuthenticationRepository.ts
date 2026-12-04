import type {
  CredentialRepository, SessionRepository, SessionRecord, SecurityAuditRepository, AccessDenial, UserRepository,
} from '../../src/modules/users';
import { DEMO_PASSWORD_HASH } from './demo-credential';

export class MemoryAuthenticationRepository implements CredentialRepository, SessionRepository, SecurityAuditRepository {
  readonly sessions = new Map<string, SessionRecord>();
  readonly denials: AccessDenial[] = [];

  constructor(private readonly users: UserRepository) {}

  async getPasswordHash(userId: string): Promise<string | null> {
    return await this.users.findById(userId) ? DEMO_PASSWORD_HASH : null;
  }

  async createSession(session: SessionRecord): Promise<void> {
    this.sessions.set(session.tokenHash, structuredClone(session));
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const session = this.sessions.get(tokenHash);
    return session ? structuredClone(session) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async recordDenial(denial: AccessDenial): Promise<void> {
    this.denials.push(structuredClone(denial));
  }
}

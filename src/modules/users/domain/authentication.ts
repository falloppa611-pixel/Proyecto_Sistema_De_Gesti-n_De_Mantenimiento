export interface SessionRecord {
  tokenHash: string;
  userId: string;
  expiresAt: Date;
}

export interface CredentialRepository {
  getPasswordHash(userId: string): Promise<string | null>;
}

export interface SessionRepository {
  createSession(record: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
}

export interface PasswordVerifier {
  verify(password: string, passwordHash: string | null): Promise<boolean>;
}

export interface AccessDenial {
  actorId: string | null;
  method: string;
  path: string;
  statusCode: 401 | 403;
  occurredAt: Date;
}

export interface SecurityAuditRepository {
  recordDenial(denial: AccessDenial): Promise<void>;
}

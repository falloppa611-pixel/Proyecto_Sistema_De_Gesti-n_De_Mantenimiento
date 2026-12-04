/** Identity supplied by the server after validating a session, never by a request body. */
export interface AuthenticatedIdentity {
  readonly id: string;
  readonly institutionalCode: string;
  readonly role: 'estudiante' | 'docente' | 'personal' | 'tecnico' | 'admin';
  readonly specialty: string | null;
}

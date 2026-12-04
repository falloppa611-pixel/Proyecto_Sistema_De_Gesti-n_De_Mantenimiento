export const USER_ROLES = ['estudiante', 'docente', 'personal', 'tecnico', 'admin'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface InstitutionalUser {
  id: string;
  institutionalCode: string;
  fullName: string;
  role: UserRole;
  specialty: string | null;
  isAvailable: boolean;
  createdAt: Date;
}

export interface ValidateUserInput {
  institutionalCode: unknown;
  role: unknown;
}

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

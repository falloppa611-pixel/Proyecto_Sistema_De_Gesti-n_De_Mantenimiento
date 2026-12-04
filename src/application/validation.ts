import { ValidationError } from '../domain/errors';

export function ensureObject(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ValidationError('El cuerpo debe ser un objeto JSON.');
  }
  return input as Record<string, unknown>;
}

export function rejectUnexpectedFields(
  input: Record<string, unknown>,
  allowedFields: readonly string[],
): void {
  const allowed = new Set(allowedFields);
  const unexpectedField = Object.keys(input).find((field) => !allowed.has(field));
  if (unexpectedField) {
    throw new ValidationError(`El campo ${unexpectedField} no está permitido.`);
  }
}

export function requiredText(value: unknown, field: string, maxLength = 160): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${field} es obligatorio y debe ser texto.`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new ValidationError(`${field} no puede superar ${maxLength} caracteres.`);
  }
  return normalized;
}

export function optionalText(value: unknown, field: string, maxLength = 1000): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} debe ser texto.`);
  }
  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }
  if (normalized.length > maxLength) {
    throw new ValidationError(`${field} no puede superar ${maxLength} caracteres.`);
  }
  return normalized;
}

export function requiredPositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new ValidationError(`${field} debe ser un entero positivo.`);
  }
  return value;
}

export function requiredUuid(value: unknown, field: string): string {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw new ValidationError(`${field} debe ser un UUID válido.`);
  }
  return value;
}

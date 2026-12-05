import { randomUUID } from 'node:crypto';
import { NotFoundError, ValidationError } from '../../../shared/domain/errors';
import {
  calculatePriority,
  Incident,
  isSeverity,
  SEVERITIES,
} from '../domain/incident';
import type { CategoryRepository } from '../../catalog/index';
import type { IncidentRepository } from '../domain/IncidentRepository';
import type { UserRepository } from '../../users/index';
import {
  ensureObject,
  rejectUnexpectedFields,
  requiredPositiveInteger,
  requiredText,
} from '../../../shared/application/validation';

export interface CreateIncidentResult {
  incident: Incident;
  notificationMessage: string;
}

/**
 * CU-02 y CU-03: registrar un reporte, clasificarlo por categoría y asignar
 * automáticamente un técnico disponible de la especialidad correspondiente.
 * Si no hay técnico disponible, el incidente queda "En espera" (QA-02).
 */
export class CreateIncidentService {
  constructor(
    private readonly users: UserRepository,
    private readonly categories: CategoryRepository,
    private readonly incidents: IncidentRepository,
  ) {}

  async execute(input: unknown): Promise<CreateIncidentResult> {
    const body = ensureObject(input);
    rejectUnexpectedFields(body, [
      'reporterCode',
      'location',
      'categoryId',
      'severity',
      'description',
    ]);

    const reporterCode = requiredText(body.reporterCode, 'reporterCode', 40);
    const location = requiredText(body.location, 'location', 160);
    const categoryId = requiredPositiveInteger(body.categoryId, 'categoryId');

    if (!isSeverity(body.severity)) {
      throw new ValidationError(`severity debe ser uno de: ${SEVERITIES.join(', ')}.`);
    }
    const severity = body.severity;

    const description = requiredText(body.description, 'description', 2000);

    const reporter = await this.users.findByInstitutionalCode(reporterCode);
    if (!reporter) {
      throw new NotFoundError(
        `No existe un usuario institucional con el código ${reporterCode}.`,
      );
    }

    const category = await this.categories.findById(categoryId);
    if (!category) {
      throw new NotFoundError(`No existe la categoría con id ${categoryId}.`);
    }

    const specialist = await this.users.findAvailableSpecialistBySpecialty(category.specialty);
    const status = specialist ? 'Asignado' : 'En espera';
    const notificationMessage = specialist
      ? `Reporte asignado a ${specialist.fullName} (${specialist.institutionalCode}), especialista en ${category.specialty}.`
      : `No hay un especialista disponible en ${category.specialty}. El reporte quedó En espera.`;

    const now = new Date();
    const incident: Incident = {
      id: randomUUID(),
      version: 1,
      reporterId: reporter.id,
      reporterCode: reporter.institutionalCode,
      reporterName: reporter.fullName,
      location,
      categoryId: category.id,
      categoryName: category.name,
      categorySubcategory: category.subcategory,
      categorySpecialty: category.specialty,
      severity,
      priority: calculatePriority(severity, category.defaultPriority),
      description,
      status,
      assignedSpecialistId: specialist?.id ?? null,
      assignedSpecialistCode: specialist?.institutionalCode ?? null,
      assignedSpecialistName: specialist?.fullName ?? null,
      notificationMessage,
      createdAt: now,
      updatedAt: now,
    };

    await this.incidents.create(incident);

    return { incident, notificationMessage };
  }
}

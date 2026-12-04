import { MemoryAuthenticationRepository } from './MemoryAuthenticationRepository';
import { ScryptPasswordVerifier } from '../../src/modules/users/adapters/crypto/ScryptPasswordVerifier';
import { Category } from '../../src/modules/catalog/domain/category';
import {
  Incident,
  IncidentHistoryEntry,
  IncidentListFilter,
  UpdateIncidentStatusRecord,
} from '../../src/modules/incidents/domain/incident';
import type { CategoryRepository } from '../../src/modules/catalog/index';
import type { IncidentRepository } from '../../src/modules/incidents/index';
import type { UserRepository } from '../../src/modules/users/index';
import { InstitutionalUser } from '../../src/modules/users/domain/user';

const baseDate = new Date('2026-01-01T00:00:00.000Z');

export const testUsers: InstitutionalUser[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    institutionalCode: 'EST-001',
    fullName: 'Ana Torres',
    role: 'estudiante',
    specialty: null,
    isAvailable: true,
    createdAt: baseDate,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    institutionalCode: 'DOC-001',
    fullName: 'Carlos Mendoza',
    role: 'docente',
    specialty: null,
    isAvailable: true,
    createdAt: baseDate,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    institutionalCode: 'PER-001',
    fullName: 'María López',
    role: 'personal',
    specialty: null,
    isAvailable: true,
    createdAt: baseDate,
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    institutionalCode: 'TEC-ELEC-01',
    fullName: 'Jorge Ramírez',
    role: 'tecnico',
    specialty: 'electricidad',
    isAvailable: true,
    createdAt: baseDate,
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    institutionalCode: 'TEC-CLIM-01',
    fullName: 'Lucía Vega',
    role: 'tecnico',
    specialty: 'climatizacion',
    isAvailable: true,
    createdAt: baseDate,
  },
  {
    id: '66666666-6666-4666-8666-666666666666',
    institutionalCode: 'TEC-HIG-01',
    fullName: 'Pedro Salas',
    role: 'tecnico',
    specialty: 'higiene',
    isAvailable: false,
    createdAt: baseDate,
  },
  {
    id: '77777777-7777-4777-8777-777777777777',
    institutionalCode: 'ADM-001',
    fullName: 'Administrador SGM',
    role: 'admin',
    specialty: null,
    isAvailable: true,
    createdAt: baseDate,
  },
];

export const testCategories: Category[] = [
  {
    id: 1,
    name: 'Electricidad',
    subcategory: 'Iluminación',
    specialty: 'electricidad',
    defaultPriority: 'alta',
  },
  {
    id: 2,
    name: 'Electricidad',
    subcategory: 'Tomas y cableado',
    specialty: 'electricidad',
    defaultPriority: 'alta',
  },
  {
    id: 3,
    name: 'Climatización',
    subcategory: 'Aire acondicionado',
    specialty: 'climatizacion',
    defaultPriority: 'media',
  },
  {
    id: 4,
    name: 'Climatización',
    subcategory: 'Ventilación',
    specialty: 'climatizacion',
    defaultPriority: 'media',
  },
  {
    id: 5,
    name: 'Higiene',
    subcategory: 'Baños y limpieza',
    specialty: 'higiene',
    defaultPriority: 'baja',
  },
  {
    id: 6,
    name: 'Higiene',
    subcategory: 'Aulas y áreas comunes',
    specialty: 'higiene',
    defaultPriority: 'baja',
  },
  {
    id: 7,
    name: 'Infraestructura',
    subcategory: 'Paredes y techos',
    specialty: 'infraestructura',
    defaultPriority: 'media',
  },
  {
    id: 8,
    name: 'Infraestructura',
    subcategory: 'Mobiliario',
    specialty: 'infraestructura',
    defaultPriority: 'baja',
  },
];

export class InMemoryUserRepository implements UserRepository {
  constructor(private readonly users: InstitutionalUser[] = testUsers) {}

  async findByInstitutionalCode(institutionalCode: string): Promise<InstitutionalUser | null> {
    return this.users.find((user) => user.institutionalCode === institutionalCode) ?? null;
  }

  async findById(id: string): Promise<InstitutionalUser | null> {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async findAvailableSpecialistBySpecialty(
    specialty: string,
  ): Promise<InstitutionalUser | null> {
    return (
      this.users.find(
        (user) =>
          user.role === 'tecnico' &&
          user.specialty === specialty &&
          user.isAvailable,
      ) ?? null
    );
  }
}

export class InMemoryCategoryRepository implements CategoryRepository {
  constructor(private readonly categories: Category[] = testCategories) {}

  async findAll(): Promise<Category[]> {
    return [...this.categories];
  }

  async findById(id: number): Promise<Category | null> {
    return this.categories.find((category) => category.id === id) ?? null;
  }
}

export class InMemoryIncidentRepository implements IncidentRepository {
  private readonly incidents = new Map<string, Incident>();
  private readonly history: IncidentHistoryEntry[] = [];

  constructor(private readonly users: InMemoryUserRepository) {}

  async create(incident: Incident): Promise<Incident> {
    this.incidents.set(incident.id, { ...incident });
    return { ...incident };
  }

  async findById(id: string): Promise<Incident | null> {
    const incident = this.incidents.get(id);
    return incident ? { ...incident } : null;
  }

  async findAll(filter?: IncidentListFilter): Promise<Incident[]> {
    return [...this.incidents.values()]
      .filter(
        (incident) =>
          !filter ||
          (filter.reporterId ? incident.reporterId === filter.reporterId :
            incident.categorySpecialty === filter.specialty && incident.assignedSpecialistId === filter.specialistId),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((incident) => ({ ...incident }));
  }

  async updateStatus(record: UpdateIncidentStatusRecord): Promise<Incident | null> {
    const current = this.incidents.get(record.incidentId);
    if (!current) {
      return null;
    }

    const updated: Incident = {
      ...current,
      status: record.newStatus,
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    this.incidents.set(updated.id, updated);

    const changedBy = await this.users.findById(record.changedBy);
    this.history.push({
      id: this.history.length + 1,
      incidentId: updated.id,
      changedById: record.changedBy,
      changedByCode: changedBy?.institutionalCode ?? '',
      changedByName: changedBy?.fullName ?? '',
      previousStatus: record.previousStatus,
      newStatus: record.newStatus,
      justification: record.justification,
      changedAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    return { ...updated };
  }

  async findHistory(incidentId: string): Promise<IncidentHistoryEntry[]> {
    return this.history
      .filter((entry) => entry.incidentId === incidentId)
      .map((entry) => ({ ...entry }));
  }
}

export function createTestDependencies(userData: InstitutionalUser[] = testUsers) {
  const users = new InMemoryUserRepository(structuredClone(userData));
  const authentication = new MemoryAuthenticationRepository(users);
  return {
    authentication,
    audit: authentication,
    credentials: authentication,
    sessions: authentication,
    passwords: new ScryptPasswordVerifier(),
    users,
    categories: new InMemoryCategoryRepository(),
    incidents: new InMemoryIncidentRepository(users),
  };
}

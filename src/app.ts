import express, { Express } from 'express';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { InMemoryIncidentRepository } from './modules/incidents/adapters/memory/InMemoryIncidentRepository';
import { CreateIncidentService } from './modules/incidents/application/CreateIncidentService';
import { GetIncidentHistoryService } from './modules/incidents/application/GetIncidentHistoryService';
import { ListCatalogService } from './modules/catalog/application/ListCatalogService';
import { ListIncidentsService } from './modules/incidents/application/ListIncidentsService';
import { UpdateIncidentStatusService } from './modules/incidents/application/UpdateIncidentStatusService';
import { ValidateUserService } from './modules/users/application/ValidateUserService';
import type { CategoryRepository } from './modules/catalog/index';
import type { IncidentRepository } from './modules/incidents/index';
import type { UserRepository } from './modules/users/index';
import { PostgresCategoryRepository } from './modules/catalog/adapters/postgres/PostgresCategoryRepository';
import { PostgresIncidentRepository } from './modules/incidents/adapters/postgres/PostgresIncidentRepository';
import { PostgresUserRepository } from './modules/users/adapters/postgres/PostgresUserRepository';
import { AuthController } from './modules/users/adapters/http/AuthController';
import { CatalogController } from './modules/catalog/adapters/http/CatalogController';
import { createAuthRoutes } from './modules/users/adapters/http/authRoutes';
import { createCatalogRoutes } from './modules/catalog/adapters/http/catalogRoutes';
import { domainErrorHandler, internalErrorHandler } from './shared/adapters/http/errorHandler';
import { IncidentController } from './modules/incidents/adapters/http/IncidentController';
import { createIncidentRoutes } from './modules/incidents/adapters/http/incidentRoutes';

export interface AppDependencies {
  users: UserRepository;
  categories: CategoryRepository;
  incidents: IncidentRepository;
}

/**
 * Punto de composición de la aplicación. La presentación depende de los
 * servicios de aplicación y estos de las interfaces de repositorio del dominio.
 */
export function createAppWithDependencies(dependencies: AppDependencies): Express {
  const app = express();

  const validateUser = new ValidateUserService(dependencies.users);
  const listCatalog = new ListCatalogService(dependencies.categories);
  const createIncident = new CreateIncidentService(
    dependencies.users,
    dependencies.categories,
    dependencies.incidents,
  );
  const listIncidents = new ListIncidentsService(dependencies.users, dependencies.incidents);
  const updateIncidentStatus = new UpdateIncidentStatusService(
    dependencies.users,
    dependencies.incidents,
  );
  const getIncidentHistory = new GetIncidentHistoryService(dependencies.incidents);

  const authController = new AuthController(validateUser);
  const catalogController = new CatalogController(listCatalog);
  const incidentController = new IncidentController(
    createIncident,
    listIncidents,
    updateIncidentStatus,
    getIncidentHistory,
  );

  app.use(express.json());

  app.get('/health', (_request, response) => response.status(200).json({ status: 'ok' }));

  app.get('/openapi.yaml', (_request, response, next) => {
    try {
      const document = readFileSync(resolve(process.cwd(), 'docs', 'openapi.yaml'), 'utf8');
      response.type('application/yaml').send(document);
    } catch (error) {
      next(error);
    }
  });

  app.use('/api', createAuthRoutes(authController));
  app.use('/api', createCatalogRoutes(catalogController));
  app.use('/api', createIncidentRoutes(incidentController));

  app.use(domainErrorHandler);
  app.use(internalErrorHandler);

  return app;
}

export function createApp(pool: Pool, incidentStorage: 'postgres' | 'memory' = 'postgres'): Express {
  const users = new PostgresUserRepository(pool);
  return createAppWithDependencies({
    users,
    categories: new PostgresCategoryRepository(pool),
    incidents: incidentStorage === 'memory'
      ? new InMemoryIncidentRepository(users)
      : new PostgresIncidentRepository(pool),
  });
}

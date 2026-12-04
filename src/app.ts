import express, { Express } from 'express';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { CreateIncidentService } from './application/CreateIncidentService';
import { GetIncidentHistoryService } from './application/GetIncidentHistoryService';
import { ListCatalogService } from './application/ListCatalogService';
import { ListIncidentsService } from './application/ListIncidentsService';
import { UpdateIncidentStatusService } from './application/UpdateIncidentStatusService';
import { ValidateUserService } from './application/ValidateUserService';
import { CategoryRepository, IncidentRepository, UserRepository } from './domain/repositories';
import { PostgresCategoryRepository } from './persistence/PostgresCategoryRepository';
import { PostgresIncidentRepository } from './persistence/PostgresIncidentRepository';
import { PostgresUserRepository } from './persistence/PostgresUserRepository';
import { AuthController } from './presentation/AuthController';
import { CatalogController } from './presentation/CatalogController';
import { createAuthRoutes } from './presentation/authRoutes';
import { createCatalogRoutes } from './presentation/catalogRoutes';
import { domainErrorHandler, internalErrorHandler } from './presentation/errorHandler';
import { IncidentController } from './presentation/IncidentController';
import { createIncidentRoutes } from './presentation/incidentRoutes';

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

export function createApp(pool: Pool): Express {
  return createAppWithDependencies({
    users: new PostgresUserRepository(pool),
    categories: new PostgresCategoryRepository(pool),
    incidents: new PostgresIncidentRepository(pool),
  });
}

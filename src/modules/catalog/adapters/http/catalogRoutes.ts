import { Router } from 'express';
import { CatalogController } from './CatalogController';

export function createCatalogRoutes(controller: CatalogController): Router {
  const router = Router();

  router.get('/catalog', (request, response, next) => {
    void controller.list(request, response, next);
  });

  return router;
}

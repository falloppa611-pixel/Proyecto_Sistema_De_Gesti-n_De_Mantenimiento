import { Router } from 'express';
import { IncidentController } from './IncidentController';

export function createIncidentRoutes(controller: IncidentController): Router {
  const router = Router();

  router.get('/incidents', (request, response, next) => {
    void controller.list(request, response, next);
  });

  router.post('/incidents', (request, response, next) => {
    void controller.create(request, response, next);
  });

  router.patch('/incidents/:id/status', (request, response, next) => {
    void controller.updateStatus(request, response, next);
  });

  router.get('/incidents/:id/history', (request, response, next) => {
    void controller.history(request, response, next);
  });

  return router;
}

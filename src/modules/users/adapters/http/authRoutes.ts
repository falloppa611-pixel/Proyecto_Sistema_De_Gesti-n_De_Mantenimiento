import { Router, RequestHandler } from 'express';
import { AuthController } from './AuthController';

export function createAuthRoutes(controller: AuthController, authenticate: RequestHandler): Router {
  const router = Router();

  router.post('/auth/validate', (request, response, next) => {
    void controller.validate(request, response, next);
  });

  router.post('/auth/logout', authenticate, (request, response, next) => {
    void controller.logout(request, response, next);
  });

  return router;
}

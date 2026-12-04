import { Router } from 'express';
import { AuthController } from './AuthController';

export function createAuthRoutes(controller: AuthController): Router {
  const router = Router();

  router.post('/auth/validate', (request, response, next) => {
    void controller.validate(request, response, next);
  });

  return router;
}

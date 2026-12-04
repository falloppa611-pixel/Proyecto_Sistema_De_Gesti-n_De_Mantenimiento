import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../../../../shared/domain/errors';
import type { AuthenticationService } from '../../application/AuthenticationService';

export function requireAuthentication(authentication: AuthenticationService): RequestHandler {
  return (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.get('Authorization') ?? '');
    if (!match) {
      next(new UnauthorizedError('Se requiere una sesión Bearer válida.'));
      return;
    }
    void authentication.resolve(match[1]).then((identity) => {
      response.locals.identity = identity;
      response.locals.accessToken = match[1];
      next();
    }).catch(next);
  };
}

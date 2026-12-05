import type { NextFunction, Request, Response } from 'express';
import type { AuthenticationService } from '../../application/AuthenticationService';

export class AuthController {
  constructor(private readonly authentication: AuthenticationService) {}

  validate = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      response.setHeader('Cache-Control', 'no-store');
      response.status(200).json(await this.authentication.login(request.body ?? {}));
    } catch (error) { next(error); }
  };

  me = (_request: Request, response: Response): void => {
    response.json({ data: response.locals.identity });
  };

  logout = async (_request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authentication.logout(response.locals.accessToken as string);
      response.status(204).end();
    } catch (error) { next(error); }
  };
}

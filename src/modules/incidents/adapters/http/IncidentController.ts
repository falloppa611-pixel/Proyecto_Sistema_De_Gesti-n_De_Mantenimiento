import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedIdentity } from '../../../../shared/domain/identity';
import type { AuthorizedIncidentService } from '../../application/AuthorizedIncidentService';

export class IncidentController {
  constructor(private readonly incidents: AuthorizedIncidentService) {}

  create = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.incidents.create(request.body ?? {}, response.locals.identity as AuthenticatedIdentity);
      response.status(201).json({ data: result.incident, notificationMessage: result.notificationMessage });
    } catch (error) { next(error); }
  };

  list = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.incidents.list(response.locals.identity as AuthenticatedIdentity, request.query.specialistCode);
      response.status(200).json({ data });
    } catch (error) { next(error); }
  };

  updateStatus = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.incidents.update(request.params.id, request.body ?? {}, response.locals.identity as AuthenticatedIdentity);
      response.status(200).json({ data });
    } catch (error) { next(error); }
  };

  history = async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.incidents.history(request.params.id, response.locals.identity as AuthenticatedIdentity);
      response.status(200).json({ data });
    } catch (error) { next(error); }
  };
}

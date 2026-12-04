import { NextFunction, Request, Response } from 'express';
import { CreateIncidentService } from '../../application/CreateIncidentService';
import { GetIncidentHistoryService } from '../../application/GetIncidentHistoryService';
import { ListIncidentsService } from '../../application/ListIncidentsService';
import { UpdateIncidentStatusService } from '../../application/UpdateIncidentStatusService';

export class IncidentController {
  constructor(
    private readonly createIncident: CreateIncidentService,
    private readonly listIncidents: ListIncidentsService,
    private readonly updateIncidentStatus: UpdateIncidentStatusService,
    private readonly getIncidentHistory: GetIncidentHistoryService,
  ) {}

  create = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.createIncident.execute(request.body ?? {});
      response.status(201).json({
        data: result.incident,
        notificationMessage: result.notificationMessage,
      });
    } catch (error) {
      next(error);
    }
  };

  list = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const incidents = await this.listIncidents.execute(request.query.specialistCode);
      response.status(200).json({ data: incidents });
    } catch (error) {
      next(error);
    }
  };

  updateStatus = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const incident = await this.updateIncidentStatus.execute(
        request.params.id,
        request.body ?? {},
      );
      response.status(200).json({ data: incident });
    } catch (error) {
      next(error);
    }
  };

  history = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const history = await this.getIncidentHistory.execute(request.params.id);
      response.status(200).json({ data: history });
    } catch (error) {
      next(error);
    }
  };
}

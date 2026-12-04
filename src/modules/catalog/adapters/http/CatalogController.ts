import { NextFunction, Request, Response } from 'express';
import { ListCatalogService } from '../../application/ListCatalogService';

export class CatalogController {
  constructor(private readonly listCatalog: ListCatalogService) {}

  list = async (
    _request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const categories = await this.listCatalog.execute();
      response.status(200).json({ data: categories });
    } catch (error) {
      next(error);
    }
  };
}

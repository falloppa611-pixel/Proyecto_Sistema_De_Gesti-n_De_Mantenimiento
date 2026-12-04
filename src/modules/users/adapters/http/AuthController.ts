import { NextFunction, Request, Response } from 'express';
import { ValidateUserService } from '../../application/ValidateUserService';

export class AuthController {
  constructor(private readonly validateUser: ValidateUserService) {}

  validate = async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const user = await this.validateUser.execute(request.body ?? {});
      response.status(200).json({ data: user });
    } catch (error) {
      next(error);
    }
  };
}

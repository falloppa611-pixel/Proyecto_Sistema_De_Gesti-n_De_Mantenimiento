import { ErrorRequestHandler } from 'express';
import { DomainError } from '../../domain/errors';

/**
 * Traduce los errores de dominio a respuestas HTTP. Es el único lugar de la
 * presentación que conoce la correspondencia entre error y código de estado.
 */
export const domainErrorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  if (error instanceof DomainError) {
    response.status(error.statusCode).json({
      error: error.message,
      code: error.code,
    });
    return;
  }

  if (error instanceof SyntaxError && (error as { status?: number }).status === 400) {
    response.status(400).json({
      error: 'El cuerpo de la solicitud no es un JSON válido.',
      code: 'INVALID_JSON',
    });
    return;
  }

  next(error);
};

export const internalErrorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next,
) => {
  console.error('Error no controlado en la solicitud:', error);
  response.status(500).json({
    error: 'Ocurrió un error interno.',
    code: 'INTERNAL_ERROR',
  });
};

import { type Request, type Response, type NextFunction } from 'express';
import { AppError } from './appError.js';

// Handler asíncrono para capturar errores en controladores
export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Utilidad genérica de validación
export function assertOrThrow(
  condition: unknown,
  status: number,
  message: string,
  createError?: (message: string) => Error
): asserts condition {
  if (!condition) {
    if (createError) throw Object.assign(createError(message), { status });
    throw new AppError(message, status);
  }
}

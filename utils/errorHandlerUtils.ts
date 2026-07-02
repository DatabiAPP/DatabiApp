import { type Request, type Response, type NextFunction } from 'express';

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
  message: string
): asserts condition {
  if (!condition) {
    throw { status, message };
  }
}


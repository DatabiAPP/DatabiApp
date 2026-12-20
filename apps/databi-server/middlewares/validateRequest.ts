import { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { type ZodType, type z } from 'zod';
import { getServerTexts } from '../i18n/index.js';

// Capa 2: validación estricta con Zod. ÚNICO lugar donde se capturan los errores de validación:
// los controllers no llevan try/catch de Zod; reciben datos ya validados y con la forma exacta
// del esquema (las claves no declaradas se descartan).
export interface RequestSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

type Part = 'params' | 'query' | 'body';
type Output<S, K extends Part> = S extends { [P in K]: infer T }
  ? T extends ZodType
    ? z.output<T>
    : undefined
  : undefined;

export interface Validated<S extends RequestSchemas> {
  params: Output<S, 'params'>;
  query: Output<S, 'query'>;
  body: Output<S, 'body'>;
}

declare global {
  namespace Express {
    interface Request {
      /** Datos ya validados por `validateRequest`. */
      validated?: { params?: unknown; query?: unknown; body?: unknown };
    }
  }
}

const MAX_REPORTED_ISSUES = 10;

export function validateRequest(schemas: RequestSchemas): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const t = getServerTexts(res.locals?.lang);
    const issues: Array<{ path: string; message: string }> = [];
    const validated: NonNullable<Request['validated']> = {};

    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const source = part === 'body' ? (req.body ?? {}) : req[part];
      const result = schema.safeParse(source);
      if (result.success) {
        validated[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ path: [part, ...issue.path].join('.'), message: issue.message });
        }
      }
    }

    if (issues.length > 0) {
      const [first] = issues;
      next({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: t.ERR_VALIDATION(first.path, first.message),
        // Solo ruta y motivo: nunca se devuelve el valor recibido.
        details: issues.slice(0, MAX_REPORTED_ISSUES),
      });
      return;
    }

    req.validated = validated;
    // Lo que sigue en la cadena ve únicamente los datos validados.
    if (validated.body !== undefined) req.body = validated.body;
    if (validated.query !== undefined) {
      Object.defineProperty(req, 'query', { value: validated.query, writable: true, configurable: true, enumerable: true });
    }
    if (validated.params !== undefined) req.params = validated.params as Request['params'];
    next();
  };
}

/** Datos validados de la petición, tipados según el esquema: `getValidated<typeof schemas>(req)`. */
export function getValidated<S extends RequestSchemas>(req: Request): Validated<S> {
  return (req.validated ?? {}) as Validated<S>;
}
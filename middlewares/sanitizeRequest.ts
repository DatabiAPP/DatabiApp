import { type Request, type Response, type NextFunction } from 'express';
import { sanitizeMongoKeys, PayloadTooDeepError } from '../utils/mongoSanitize.js';
import { redactUrl } from '../utils/logSafety.js';
import { getServerTexts } from '../i18n/index.js';

// Sanitización global (capa 1). Va después de los parsers de body y antes de cualquier ruta, así que
// toda la API la recibe sin que cada controller tenga que acordarse.
//
// En Express 5 `req.query` es un getter que se recalcula en cada lectura: limpiarlo en el sitio no
// serviría. Se limpia una copia y se fija como propiedad de la petición.
export function sanitizeRequest(req: Request, res: Response, next: NextFunction): void {
  try {
    let removed = 0;
    if (req.body !== undefined) removed += sanitizeMongoKeys(req.body);

    const query = { ...req.query } as Record<string, unknown>;
    removed += sanitizeMongoKeys(query);
    Object.defineProperty(req, 'query', {
      value: query,
      writable: true,
      configurable: true,
      enumerable: true,
    });

    if (removed > 0) {
      // Solo se registra el hecho y la ruta: nunca el contenido de la petición.
      console.warn(
        `[sanitize] ${removed} clave(s) con operadores NoSQL eliminadas en ${req.method} ${redactUrl(req.originalUrl)}`
      );
      res.locals.sanitizedKeys = removed;
    }
    next();
  } catch (error) {
    if (error instanceof PayloadTooDeepError) {
      next({ status: 400, message: getServerTexts(res.locals?.lang).ERR_PAYLOAD_TOO_DEEP });
      return;
    }
    next(error);
  }
}
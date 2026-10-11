import { type Request, type Response, type NextFunction } from 'express';
import { evaluateCsrf } from '../utils/corsConfig.js';
import { getServerTexts } from '../i18n/index.js';

// Rechaza con 403 los métodos que cambian estado cuando la petición no viene de un origen
// permitido. Va después de CORS y antes de los parsers de body.
export function csrfGuard(allowedOrigins: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const verdict = evaluateCsrf(
      {
        method: req.method,
        origin: req.get('origin'),
        referer: req.get('referer'),
        secFetchSite: req.get('sec-fetch-site'),
      },
      allowedOrigins
    );
    if (verdict === 'allow') return next();
    next({ status: 403, message: getServerTexts(res.locals?.lang).ERR_CSRF_BLOCKED });
  };
}

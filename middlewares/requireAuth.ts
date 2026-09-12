import { type Request, type Response, type NextFunction } from 'express';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import { getSessionFromCookie } from '../utils/sessionUtils.js';
import { getServerTexts } from '../i18n/index.js';

declare global {
  namespace Express {
    interface Request {
      /** Sesión validada por `requireAuth`. Presente en toda ruta protegida. */
      authSession?: AuthSession;
    }
  }
}

// Exige una cookie de sesión válida (no expirada) para continuar. Adjunta la sesión
// en `req.authSession` para que los controllers verifiquen pertenencia al tenant
// (ver utils/authorizationUtils.ts).
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const t = getServerTexts(res.locals?.lang);
  const session = getSessionFromCookie(req);
  if (!session) {
    res.status(401).json({ error: t.AUTH_SESSION_REQUIRED });
    return;
  }
  req.authSession = session;
  next();
}

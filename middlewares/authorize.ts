import { type Request, type Response, type NextFunction } from 'express';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import {
  assertUserOwnsCompany,
  assertUserOwnsExternalDb,
  assertUserOwnsVirtualParam,
} from '../utils/authorizationUtils.js';
import { getServerTexts } from '../i18n/index.js';

type ParamHandler = (req: Request, res: Response, next: NextFunction, value: string) => void;
type Check = (session: AuthSession, value: string, lang?: string) => void | Promise<void>;

// Guards para `router.param(...)`: se ejecutan antes de cualquier handler que tenga ese
// parámetro en la URL, de modo que ninguna ruta nueva con `:companyId`, `:externalDbId`...
// puede olvidarse de verificar pertenencia. Fallan cerrado: sin sesión → 401.
function guard(check: Check): ParamHandler {
  return (req, res, next, value) => {
    const session = req.authSession;
    if (!session) {
      res.status(401).json({ error: getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED });
      return;
    }
    Promise.resolve()
      .then(() => check(session, value, res.locals?.lang))
      .then(() => next(), next);
  };
}

export const companyParamGuard = guard(assertUserOwnsCompany);
export const externalDbParamGuard = guard(assertUserOwnsExternalDb);
export const virtualParamParamGuard = guard(assertUserOwnsVirtualParam);
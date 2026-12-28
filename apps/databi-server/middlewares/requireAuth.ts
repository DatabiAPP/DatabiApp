import { type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import { getSessionFromCookie } from '../utils/sessionUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { User } from '../models/userModel.js';
import { isSessionRevoked } from '../utils/sessionRevocation.js';
import { getCompanyIdsForUser } from '../services/authorizationService.js';
import { attachAuthzRevisionHeader } from '../utils/authzRevisionHeader.js';

declare global {
  namespace Express {
    interface Request {
      /** Sesión validada por `requireAuth`. Presente en toda ruta protegida. */
      authSession?: AuthSession;
    }
  }
}

export interface FreshUser {
  companyIds: unknown[];
  emailVerified?: boolean;
  sessionsValidAfter?: Date;
}
export type UserLoader = (userId: string) => Promise<FreshUser | null>;

const loadUserFromDb: UserLoader = async userId => {
  if (!mongoose.isValidObjectId(userId)) return null;
  const [user, companyIds] = await Promise.all([
    User.findById(userId)
      .select('emailVerified sessionsValidAfter')
      .lean<{ emailVerified?: boolean; sessionsValidAfter?: Date } | null>(),
    getCompanyIdsForUser(userId),
  ]);
  if (!user) return null;
  return {
    companyIds,
    emailVerified: user.emailVerified,
    sessionsValidAfter: user.sessionsValidAfter,
  };
};

// Exige una cookie de sesión con firma válida y no expirada. Además relee del usuario sus
// empresas y roles desde la base: la cookie solo prueba *quién* es, no a qué tiene acceso.
// Así, una empresa recién creada o un acceso revocado se respetan en la siguiente petición y un
// usuario eliminado deja de entrar aunque su cookie siga vigente.
// Adjunta la sesión en `req.authSession` para que los controllers verifiquen pertenencia al
// tenant (ver utils/authorizationUtils.ts).
export function createRequireAuth(loadUser: UserLoader = loadUserFromDb) {
  return async function requireAuth(req: Request, res: Response, next: NextFunction) {
    const t = getServerTexts(res.locals?.lang);
    try {
      const session = getSessionFromCookie(req);
      const user = session ? await loadUser(session.user.id) : null;
      // Una cuenta pendiente de verificar no debería tener cookie; si la tuviera, no vale.
      // También cae una sesión emitida antes de la última vez que se restableció la contraseña.
      if (!session || !user || user.emailVerified === false || isSessionRevoked(session, user.sessionsValidAfter)) {
        res.status(401).json({ error: t.AUTH_SESSION_REQUIRED });
        return;
      }
      const { roles: _legacyRoles, ...authenticatedUser } = session.user as AuthSession['user'] & {
        roles?: unknown;
      };
      req.authSession = {
        ...session,
        user: { ...authenticatedUser, companyIds: user.companyIds.map(String) },
      };
      const hintedCompanyId =
        typeof req.headers['x-company-id'] === 'string' && req.headers['x-company-id']
          ? req.headers['x-company-id']
          : typeof req.query?.companyId === 'string' && req.query.companyId
            ? req.query.companyId
            : undefined;
      await attachAuthzRevisionHeader(res, {
        userId: session.user.id,
        ...(hintedCompanyId ? { companyId: hintedCompanyId } : {}),
      }).catch(() => undefined);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAuth = createRequireAuth();

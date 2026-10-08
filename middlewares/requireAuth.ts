import { type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import { getSessionFromCookie } from '../utils/sessionUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { User } from '../models/userModel.js';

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
  roles: string[];
  emailVerified?: boolean;
}
export type UserLoader = (userId: string) => Promise<FreshUser | null>;

const loadUserFromDb: UserLoader = async userId => {
  if (!mongoose.isValidObjectId(userId)) return null;
  return User.findById(userId).select('companyIds roles emailVerified').lean<FreshUser | null>();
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
      if (!session || !user || user.emailVerified === false) {
        res.status(401).json({ error: t.AUTH_SESSION_REQUIRED });
        return;
      }
      req.authSession = {
        ...session,
        user: { ...session.user, companyIds: user.companyIds.map(String), roles: user.roles },
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAuth = createRequireAuth();
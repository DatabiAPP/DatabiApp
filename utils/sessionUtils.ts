import { type Request } from 'express';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';

export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? 'databi_session';

function isValidAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AuthSession>;
  return (
    typeof candidate.expiresAt === 'string' &&
    typeof candidate.provider === 'string' &&
    !!candidate.user &&
    typeof candidate.user === 'object' &&
    typeof candidate.user.id === 'string'
  );
}

// Única fuente de verdad para leer y validar la cookie de sesión — usada por
// authController (GET /auth/session) y por el middleware requireAuth.
export function getSessionFromCookie(req: Request): AuthSession | null {
  const raw = req.cookies?.[SESSION_COOKIE_NAME];
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    // Descartar cookies corruptas/legacy que no tengan la forma de AuthSession
    if (!isValidAuthSession(parsed)) return null;
    if (new Date(parsed.expiresAt) < new Date()) return null;
    return parsed;
  } catch {
    return null;
  }
}

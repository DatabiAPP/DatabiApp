import type { Request } from 'express';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? 'databi_session';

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

export function getAuthSessionFromCookie(req: Request): AuthSession | null {
  const raw = req.cookies?.[COOKIE_NAME];
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidAuthSession(parsed)) return null;
    if (new Date(parsed.expiresAt) < new Date()) return null;
    return parsed;
  } catch {
    return null;
  }
}

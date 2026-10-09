import crypto from 'node:crypto';

// Protege el login con Google contra CSRF: el `state` se manda a Google y además se guarda
// en una cookie HttpOnly del navegador que inició el flujo. Al volver, ambos deben coincidir;
// así un atacante no puede entregarle a la víctima un `code` que él mismo obtuvo.
export const OAUTH_STATE_COOKIE = 'databi_oauth_state';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export function generateOAuthState(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function isValidOAuthState(expected: unknown, received: unknown): boolean {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;
  if (expected.length === 0 || expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

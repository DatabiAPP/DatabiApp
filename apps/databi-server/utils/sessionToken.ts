import crypto from 'node:crypto';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';

// La cookie de sesión lleva el contenido de la sesión Y una firma HMAC-SHA256 hecha con
// SESSION_SECRET: `<payload base64url>.<firma base64url>`. Sin la clave nadie puede fabricar ni
// modificar una sesión (antes era JSON plano y cualquiera podía inventar un user.id).
// Cambiar SESSION_SECRET invalida todas las sesiones emitidas.

const MIN_SECRET_LENGTH = 32;

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    // validateEnv ya lo exige al arrancar; esto cubre un uso fuera del arranque normal.
    throw new Error(`SESSION_SECRET debe tener al menos ${MIN_SECRET_LENGTH} caracteres`);
  }
  return secret;
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
}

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

export function signSession(session: AuthSession): string {
  const payload = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  return `${payload}.${sign(payload)}`;
}

// Devuelve la sesión solo si la firma es válida y no expiró; en cualquier otro caso null
// (incluye las cookies antiguas en JSON plano: obligan a iniciar sesión de nuevo).
export function verifySessionToken(token: unknown): AuthSession | null {
  if (typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;

  const payload = token.slice(0, dot);
  const received = Buffer.from(token.slice(dot + 1), 'base64url');
  const expected = Buffer.from(sign(payload), 'base64url');
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!isValidAuthSession(parsed)) return null;
    if (!(new Date(parsed.expiresAt).getTime() > Date.now())) return null;
    return parsed;
  } catch {
    return null;
  }
}

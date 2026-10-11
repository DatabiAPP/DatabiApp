import { type AuthSession } from '@ikxvxn/databi-sharedtypes';

// La sesión es una cookie firmada sin estado en el servidor, así que no se puede "borrar".
// Para cerrarlas todas (p. ej. al restablecer la contraseña) se guarda en el usuario la fecha
// `sessionsValidAfter` y se descarta toda sesión emitida antes. La fecha de emisión se deriva de
// `expiresAt` (que es emisión + SESSION_TTL_MS); el refresco silencioso no la cambia.
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function sessionIssuedAtMs(session: Pick<AuthSession, 'expiresAt'>): number {
  return Date.parse(session.expiresAt) - SESSION_TTL_MS;
}

export function isSessionRevoked(
  session: Pick<AuthSession, 'expiresAt'>,
  sessionsValidAfter: Date | null | undefined
): boolean {
  if (!sessionsValidAfter) return false;
  const issuedAt = sessionIssuedAtMs(session);
  return !Number.isFinite(issuedAt) || issuedAt < sessionsValidAfter.getTime();
}
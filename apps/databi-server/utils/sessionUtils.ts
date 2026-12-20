import { type Request } from 'express';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import { verifySessionToken } from './sessionToken.js';

export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? 'databi_session';

// Única fuente de verdad para leer la cookie de sesión. Exige firma válida (ver
// sessionToken.ts); una cookie sin firma, alterada, expirada o con el formato antiguo da null.
export function getSessionFromCookie(req: Request): AuthSession | null {
  return verifySessionToken(req.cookies?.[SESSION_COOKIE_NAME]);
}
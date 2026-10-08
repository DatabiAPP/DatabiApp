import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as authService from '../services/authService.js';
import * as emailVerificationService from '../services/emailVerificationService.js';
import { getServerTexts } from '../i18n/index.js';
import { type LocalLoginPayload, type RegisterPayload } from '@ikxvxn/databi-sharedtypes';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { signSession } from '../utils/sessionToken.js';
import { assertEmail, assertPasswordPolicy, assertString } from '../utils/passwordGuard.js';
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  generateOAuthState,
  isValidOAuthState,
} from '../utils/oauthState.js';

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? 'databi_session';
const COOKIE_DOMAIN = process.env.SESSION_COOKIE_DOMAIN;
// Lax por defecto en todos los entornos: el Client llama al backend por el rewrite same-origin
// /backend, así que la cookie es first-party y no necesita SameSite=None (que la enviaría
// también en peticiones entre sitios, ampliando la superficie de CSRF).
const SAMESITE_VALUES = ['lax', 'strict', 'none'] as const;
type SameSite = (typeof SAMESITE_VALUES)[number];
const configuredSameSite = process.env.SESSION_COOKIE_SAMESITE?.toLowerCase();
const COOKIE_SAMESITE: SameSite = SAMESITE_VALUES.find(v => v === configuredSameSite) ?? 'lax';const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function shouldUseSecureCookie(req: Request): boolean {
  // En producción siempre Secure, aunque SESSION_COOKIE_SECURE diga lo contrario: antes lo
  // garantizaba SameSite=None, y con Lax ya no hay nada que lo fuerce.
  if (process.env.NODE_ENV === 'production') return true;
  const configured = process.env.SESSION_COOKIE_SECURE;
  if (configured !== undefined) return configured === 'true';
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(res: Response, req: Request, session: AuthSession) {
  res.cookie(COOKIE_NAME, signSession(session), {
    httpOnly: true,
    secure: shouldUseSecureCookie(req) || COOKIE_SAMESITE === 'none',
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN,
    maxAge: TTL_MS,
    path: '/',
  });
}

function clearSessionCookie(res: Response, req: Request) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: shouldUseSecureCookie(req) || COOKIE_SAMESITE === 'none',
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN,
    path: '/',
  });
}

// Opciones de la cookie del `state` de OAuth (corta, HttpOnly y de un solo uso).
function oauthStateCookieOptions(req: Request) {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax' as const,
    domain: COOKIE_DOMAIN,
    path: '/',
  };
}

// GET /auth/google/start
export const googleStart = asyncHandler(async (req: Request, res: Response) => {
  const state = generateOAuthState();
  res.cookie(OAUTH_STATE_COOKIE, state, {
    ...oauthStateCookieOptions(req),
    maxAge: OAUTH_STATE_TTL_MS,
  });
  res.json(authService.getGoogleAuthUrl(state));
});
// GET /auth/google/callback
export const googleCallback = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const code = req.query.code as string | undefined;
  assertOrThrow(code, 400, t.AUTH_CODE_REQUIRED);

  // Anti-CSRF del login: el state de la URL debe coincidir con el de la cookie que dejó
  // /auth/google/start en este mismo navegador. Se consume siempre, acierte o falle.
  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];
  res.clearCookie(OAUTH_STATE_COOKIE, oauthStateCookieOptions(req));
  assertOrThrow(
    isValidOAuthState(expectedState, req.query.state),
    403,
    t.AUTH_OAUTH_STATE_INVALID
  );

  const { session } = await authService.handleGoogleCallback(code);
  setSessionCookie(res, req, session);

  const frontendUrl = process.env.FRONTEND_BASE_URL ?? 'http://localhost:3000';
  res.redirect(`${frontendUrl}/inicio`);
});

// POST /auth/login
export const loginLocal = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const payload = req.body as Partial<LocalLoginPayload>;

  assertString(payload.email, t.AUTH_EMAIL_REQUIRED, 254);
  assertString(payload.password, t.AUTH_PASSWORD_REQUIRED, 1024);

  const result = await authService.loginWithPassword({
    email: payload.email,
    password: payload.password,
  });

  setSessionCookie(res, req, result.session);
  res.json(result);
});

// POST /auth/register
export const register = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const payload = req.body as Partial<RegisterPayload>;

  assertString(payload.businessName, t.AUTH_BUSINESS_NAME_REQUIRED, 200);
  assertOrThrow(payload.companyType, 400, t.AUTH_COMPANY_TYPE_REQUIRED);
  assertEmail(payload.email, t);
  assertPasswordPolicy(payload.password, { email: payload.email, names: [payload.businessName] }, t);

  // Sin cookie de sesión: la cuenta queda pendiente hasta confirmar el correo.
  const result = await authService.registerOwnerFlow(payload as RegisterPayload);
  res.status(201).json(result);
});

// POST /auth/verify-email  { token }
// Es POST (no GET) para que escáneres de enlaces y precargas de correo no consuman el token.
export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  await emailVerificationService.verifyEmailToken(req.body?.token, res.locals?.lang);
  res.json({ ok: true });
});

// POST /auth/resend-verification  { email }
// Responde siempre igual exista o no la cuenta (no revela qué correos están registrados).
export const resendVerification = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  assertEmail(req.body?.email, t);
  await emailVerificationService.resendVerificationEmail(req.body.email);
  res.json({ ok: true, message: t.AUTH_VERIFICATION_RESENT });
});

// GET /auth/session
export const getSession = asyncHandler(async (req: Request, res: Response) => {
  const session = getAuthSessionFromCookie(req);

  // Refresh silencioso: si la sesión es válida, renovar cookie
  if (session) setSessionCookie(res, req, session);

  res.json(authService.buildGetSessionResponse(session));
});

// POST /auth/logout
export const logout = asyncHandler(async (req: Request, res: Response) => {
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as authService from '../services/authService.js';
import * as emailVerificationService from '../services/emailVerificationService.js';
import * as passwordResetService from '../services/passwordResetService.js';
import { getServerTexts } from '../i18n/index.js';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { recordUserActivity } from '../services/userActivityLogService.js';
import { signSession } from '../utils/sessionToken.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { attachAuthzRevisionHeader } from '../utils/authzRevisionHeader.js';
import { type authSchemas } from '../schemas/auth.js';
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
  const { query } = getValidated<typeof authSchemas.googleCallback>(req);
  const { code } = query;

  // Anti-CSRF del login: el state de la URL debe coincidir con el de la cookie que dejó
  // /auth/google/start en este mismo navegador. Se consume siempre, acierte o falle.
  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];
  res.clearCookie(OAUTH_STATE_COOKIE, oauthStateCookieOptions(req));
  assertOrThrow(
    isValidOAuthState(expectedState, query.state),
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
  const { body } = getValidated<typeof authSchemas.login>(req);

  const result = await authService.loginWithPassword({
    email: body.email,
    password: body.password,
  });

  setSessionCookie(res, req, result.session);
  await attachAuthzRevisionHeader(res, {
    userId: result.session.user.id,
    ...(typeof req.headers['x-company-id'] === 'string' && req.headers['x-company-id']
      ? { companyId: req.headers['x-company-id'] }
      : {}),
  }).catch(() => undefined);
  res.json(result);
});

// POST /auth/register
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof authSchemas.register>(req);

  // Sin cookie de sesión: la cuenta queda pendiente hasta confirmar el correo.
  const result = await authService.registerUserAccount(body, res.locals?.lang);
  res.status(201).json(result);
});

// POST /auth/verify-email  { token }
// Es POST (no GET) para que escáneres de enlaces y precargas de correo no consuman el token.
export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof authSchemas.verifyEmail>(req);
  await emailVerificationService.verifyEmailToken(body.token, res.locals?.lang);
  res.json({ ok: true });
});

// POST /auth/accept-invitation { token, password }
export const acceptInvitation = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof authSchemas.acceptInvitation>(req);
  await emailVerificationService.acceptAccountInvitation(
    body.token,
    body.password,
    res.locals?.lang
  );
  res.json({ ok: true });
});

// Una cuenta que existe tarda más (envía un correo) que una que no. Se iguala el tiempo mínimo de
// respuesta para que el reloj tampoco delate qué correos están registrados.
const MIN_ENUMERATION_RESPONSE_MS = () => {
  const configured = Number(process.env.AUTH_MIN_RESPONSE_MS);
  return Number.isFinite(configured) && configured >= 0 ? configured : 1500;
};
async function padResponseTime(startedAt: number): Promise<void> {
  const remaining = MIN_ENUMERATION_RESPONSE_MS() - (Date.now() - startedAt);
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
}

// POST /auth/resend-verification  { email }
// Responde siempre igual exista o no la cuenta (no revela qué correos están registrados).
export const resendVerification = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const { body } = getValidated<typeof authSchemas.resendVerification>(req);
  const startedAt = Date.now();
  await emailVerificationService.resendVerificationEmail(body.email, res.locals?.lang);
  await padResponseTime(startedAt);
  res.json({ ok: true, message: t.AUTH_VERIFICATION_RESENT });
});

// POST /auth/forgot-password  { email }
// Respuesta idéntica (cuerpo y tiempo) exista o no la cuenta.
export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const { body } = getValidated<typeof authSchemas.forgotPassword>(req);
  const startedAt = Date.now();
  await passwordResetService.requestPasswordReset(body.email, res.locals?.lang);
  await padResponseTime(startedAt);
  res.json({ ok: true, message: t.AUTH_RESET_REQUESTED });
});

// POST /auth/reset-password  { token, password }
// No inicia sesión: tras cambiar la contraseña el usuario entra por /login.
export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof authSchemas.resetPassword>(req);
  await passwordResetService.resetPassword(body.token, body.password, res.locals?.lang);
  res.json({ ok: true });
});

export const getAccount = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.authSession?.user.id;
  assertOrThrow(userId, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
  res.json(await authService.getAccountOverview(userId, res.locals?.lang));
});

export const updateAccountName = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.authSession?.user.id;
  assertOrThrow(userId, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
  const { body } = getValidated<typeof authSchemas.updateAccountName>(req);
  await authService.updateAccountName(userId, body.name, res.locals?.lang);
  res.json(await authService.getAccountOverview(userId, res.locals?.lang));
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.authSession?.user.id;
  assertOrThrow(userId, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
  const { body } = getValidated<typeof authSchemas.changePassword>(req);
  await passwordResetService.changePassword(
    userId,
    body.currentPassword,
    body.newPassword,
    res.locals?.lang
  );
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

// GET /auth/session
export const getSession = asyncHandler(async (req: Request, res: Response) => {
  let session = getAuthSessionFromCookie(req);
  if (session) session = await authService.refreshSession(session);
  if (!session) clearSessionCookie(res, req);

  // Refresh silencioso: si la sesión es válida, renovar cookie
  if (session) setSessionCookie(res, req, session);

  const authzRevision = session
    ? await attachAuthzRevisionHeader(res, {
        userId: session.user.id,
        ...(typeof req.headers['x-company-id'] === 'string' && req.headers['x-company-id']
          ? { companyId: req.headers['x-company-id'] }
          : {}),
      }).catch(() => undefined)
    : undefined;
  res.json(authService.buildGetSessionResponse(session, authzRevision));
});

// POST /auth/logout
export const logout = asyncHandler(async (req: Request, res: Response) => {
  const session = getAuthSessionFromCookie(req);
  if (session) {
    await recordUserActivity({
      targetUserId: session.user.id,
      actor: { type: 'user', id: session.user.id },
      actionCode: 'auth.logout',
      resourceLabel: session.user.name || session.user.email,
      correlationId: res.locals.requestId,
    });
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as authService from '../services/authService.js';
import { getServerTexts } from '../i18n/index.js';
import {
  type LocalLoginPayload,
  type AuthSession,
  type RegisterPayload,
} from '@ikxvxn/databi-sharedtypes';

const COOKIE_NAME = process.env.SESSION_COOKIE_NAME ?? 'databi_session';
const COOKIE_DOMAIN = process.env.SESSION_COOKIE_DOMAIN;
const COOKIE_SAMESITE = (process.env.SESSION_COOKIE_SAMESITE ?? 'lax') as 'lax' | 'strict' | 'none';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function shouldUseSecureCookie(req: Request): boolean {
  const configured = process.env.SESSION_COOKIE_SECURE;
  if (configured !== undefined) return configured === 'true';
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(res: Response, req: Request, session: AuthSession) {
  res.cookie(COOKIE_NAME, JSON.stringify(session), {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN,
    maxAge: TTL_MS,
    path: '/',
  });
}

function clearSessionCookie(res: Response, req: Request) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN,
    path: '/',
  });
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

function getSessionFromCookie(req: Request): AuthSession | null {
  const raw = req.cookies?.[COOKIE_NAME];
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    // Descartar cookies corruptas/legacy que no tengan la forma de AuthSession
    if (!isValidAuthSession(parsed)) return null;
    // Verificar expiración
    if (new Date(parsed.expiresAt) < new Date()) return null;
    return parsed;
  } catch {
    return null;
  }
}

// GET /auth/google/start
export const googleStart = asyncHandler(async (_req: Request, res: Response) => {
  const result = authService.getGoogleAuthUrl();
  res.json(result);
});

// GET /auth/google/callback
export const googleCallback = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const code = req.query.code as string | undefined;
  assertOrThrow(code, 400, t.AUTH_CODE_REQUIRED);

  const { session } = await authService.handleGoogleCallback(code);
  setSessionCookie(res, req, session);

  const frontendUrl = process.env.FRONTEND_BASE_URL ?? 'http://localhost:3000';
  res.redirect(`${frontendUrl}/inicio`);
});

// POST /auth/login
export const loginLocal = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const payload = req.body as Partial<LocalLoginPayload>;

  assertOrThrow(payload.email, 400, t.AUTH_EMAIL_REQUIRED);
  assertOrThrow(payload.password, 400, t.AUTH_PASSWORD_REQUIRED);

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

  assertOrThrow(payload.businessName, 400, t.AUTH_BUSINESS_NAME_REQUIRED);
  assertOrThrow(payload.companyType, 400, t.AUTH_COMPANY_TYPE_REQUIRED);
  assertOrThrow(payload.email, 400, t.AUTH_EMAIL_REQUIRED);
  assertOrThrow(payload.password, 400, t.AUTH_PASSWORD_REQUIRED);

  const result = await authService.registerOwnerFlow(payload as RegisterPayload);
  setSessionCookie(res, req, result.session);
  res.status(201).json(result);
});

// GET /auth/session
export const getSession = asyncHandler(async (req: Request, res: Response) => {
  const session = getSessionFromCookie(req);

  // Refresh silencioso: si la sesión es válida, renovar cookie
  if (session) setSessionCookie(res, req, session);

  res.json(authService.buildGetSessionResponse(session));
});

// POST /auth/logout
export const logout = asyncHandler(async (req: Request, res: Response) => {
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

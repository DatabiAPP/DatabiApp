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
const COOKIE_SECURE = process.env.SESSION_COOKIE_SECURE === 'true';
const COOKIE_SAMESITE = (process.env.SESSION_COOKIE_SAMESITE ?? 'lax') as 'lax' | 'strict' | 'none';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function setSessionCookie(res: Response, session: AuthSession) {
  res.cookie(COOKIE_NAME, JSON.stringify(session), {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAMESITE,
    domain: COOKIE_DOMAIN,
    maxAge: TTL_MS,
    path: '/',
  });
}

function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: COOKIE_SECURE,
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
  setSessionCookie(res, session);

  const frontendUrl = process.env.FRONTEND_BASE_URL ?? 'http://localhost:3000';
  res.redirect(`${frontendUrl}/inicio`);
});

// POST /auth/login
export const loginLocal = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const payload = req.body as Partial<LocalLoginPayload>;

  assertOrThrow(payload.email, 400, t.AUTH_EMAIL_REQUIRED);
  assertOrThrow(payload.password, 400, t.AUTH_PASSWORD_REQUIRED);

  const { session } = await authService.loginWithPassword({
    email: payload.email,
    password: payload.password,
  });

  setSessionCookie(res, session);
  res.json(authService.buildGetSessionResponse(session));
});

// POST /auth/register
export const register = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals?.lang);
  const payload = req.body as Partial<RegisterPayload>;

  assertOrThrow(payload.businessName, 400, t.AUTH_BUSINESS_NAME_REQUIRED);
  assertOrThrow(payload.companyType, 400, t.AUTH_COMPANY_TYPE_REQUIRED);
  assertOrThrow(payload.email, 400, t.AUTH_EMAIL_REQUIRED);
  assertOrThrow(payload.password, 400, t.AUTH_PASSWORD_REQUIRED);

  const { session } = await authService.registerOwnerFlow(payload as RegisterPayload);
  setSessionCookie(res, session);
  res.status(201).json(authService.buildGetSessionResponse(session));
});

// GET /auth/session
export const getSession = asyncHandler(async (req: Request, res: Response) => {
  const session = getSessionFromCookie(req);

  // Refresh silencioso: si la sesión es válida, renovar cookie
  if (session) setSessionCookie(res, session);

  res.json(authService.buildGetSessionResponse(session));
});

// POST /auth/logout
export const logout = asyncHandler(async (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

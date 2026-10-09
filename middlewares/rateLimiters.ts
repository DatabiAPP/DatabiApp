import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { MongoRateLimitStore } from '../utils/rateLimitStore.js';
import { getSessionFromCookie } from '../utils/sessionUtils.js';
import { getServerTexts } from '../i18n/index.js';

// Límites de tasa. Principios de diseño (ver docs/RATE_LIMITING.md):
//  - Fuerza bruta: se limita por CUENTA (compartido entre instancias, en MongoDB) y por IP.
//  - Solo cuentan los intentos FALLIDOS en login/Google: tras el proxy de Vercel muchos usuarios
//    comparten IP, y un usuario que acierta no debe gastar cupo de nadie.
//  - Un usuario autenticado tiene su propio cupo (no depende de su IP); las IPs solo limitan a
//    quien no tiene sesión.
//  - Las rutas pesadas se limitan por usuario con contadores compartidos.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

function envInt(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// Interruptor de emergencia: si un límite mal calibrado afecta a usuarios reales en producción,
// RATE_LIMIT_DISABLED=true lo apaga sin redesplegar código.
const isDisabled = () => process.env.RATE_LIMIT_DISABLED === 'true';

function guarded(limiter: RequestHandler): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) =>
    isDisabled() ? next() : limiter(req, res, next);
}

const clientIp = (req: Request) => ipKeyGenerator(req.ip ?? '');

// Un 429 con el mismo formato de error que el resto de la API, para que el Client lo muestre.
const onLimit: Options['handler'] = (_req, res, _next, options) => {
  const retryAfterSeconds =
    Number(res.getHeader('Retry-After')) || Math.ceil(options.windowMs / SECOND);
  res.status(options.statusCode).json({
    error: getServerTexts(res.locals?.lang).ERR_RATE_LIMITED,
    retryAfterSeconds,
  });
};

const baseOptions: Partial<Options> = {
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: onLimit,
  // Express ya resuelve la IP real con `trust proxy` (ver app.ts).
  validate: { xForwardedForHeader: false, forwardedHeader: false },
};

// ── Quién es el cliente ─────────────────────────────────────────────────────────────────────

function sessionOf(req: Request, res: Response) {
  const cache = res.locals as { rlSession?: ReturnType<typeof getSessionFromCookie> };
  cache.rlSession ??= getSessionFromCookie(req);
  return cache.rlSession;
}

const userKey = (req: Request) =>
  req.authSession ? `u:${req.authSession.user.id}` : `ip:${clientIp(req)}`;

// El email se guarda con hash: el contador no debe conservar datos personales.
export function normalizeLoginEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length > 0 && email.length <= 254 ? email : null;
}

export function loginAccountKey(req: Pick<Request, 'body' | 'ip'>): string {
  const email = normalizeLoginEmail(req.body?.email);
  return email
    ? `email:${crypto.createHash('sha256').update(email).digest('hex')}`
    : `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

// ── Límite general (DoS) ────────────────────────────────────────────────────────────────────
// Va antes de abrir la conexión a la base de datos y de parsear el body, para que una avalancha
// se rechace barato. Memoria por instancia: es un freno de mejor esfuerzo.

const USER_PER_MINUTE = envInt('RATE_LIMIT_USER_PER_MIN', 600);
const ANON_PER_MINUTE = envInt('RATE_LIMIT_ANON_PER_MIN', 120);

export const globalLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: MINUTE,
    limit: (req, res) => (sessionOf(req, res) ? USER_PER_MINUTE : ANON_PER_MINUTE),
    keyGenerator: (req, res) => {
      const session = sessionOf(req, res);
      return session ? `u:${session.user.id}` : `ip:${clientIp(req)}`;
    },
    // El cron de Vercel llega desde IPs compartidas y ya se protege con CRON_SECRET.
    skip: req => req.path === '/external-dbs/cron/full-sync',
  })
);

// ── Fuerza bruta: autenticación ─────────────────────────────────────────────────────────────

export const loginIpLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 15 * MINUTE,
    limit: 30,
    skipSuccessfulRequests: true,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

// Protege cada cuenta aunque el atacante cambie de IP. Se aplica exista o no la cuenta,
// así no revela qué emails están registrados. Contrapartida conocida: alguien puede bloquear 15 minutos a
// una víctima mandando intentos fallidos con su email.
export const loginAccountLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 15 * MINUTE,
    limit: 10,
    skipSuccessfulRequests: true,
    store: new MongoRateLimitStore('login-account'),
    keyGenerator: req => loginAccountKey(req),
  })
);

// Cada registro crea usuario y empresa: se cuentan todos, no solo los fallidos.
export const registerLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: HOUR,
    limit: 10,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

// Verificar el token: solo cuentan los intentos fallidos. Un token tiene 256 bits, el límite
// solo frena el ruido.
export const verifyEmailLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 15 * MINUTE,
    limit: 30,
    skipSuccessfulRequests: true,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

// Cada reenvío manda un correo a un tercero: se limita por IP y, aparte, por cuenta
// (compartido entre instancias) para que nadie use la API para inundar una bandeja ajena.
export const resendVerificationIpLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: HOUR,
    limit: 10,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

export const resendVerificationAccountLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: HOUR,
    limit: 5,
    store: new MongoRateLimitStore('resend-verification'),
    keyGenerator: req => loginAccountKey(req),
  })
);

// Recuperación de contraseña: igual que el reenvío de verificación (cada solicitud envía un correo a
// un tercero) y, para el cambio, solo cuentan los intentos fallidos.
export const forgotPasswordIpLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: HOUR,
    limit: 10,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

export const forgotPasswordAccountLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: HOUR,
    limit: 5,
    store: new MongoRateLimitStore('forgot-password'),
    keyGenerator: req => loginAccountKey(req),
  })
);

export const resetPasswordLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 15 * MINUTE,
    limit: 30,
    skipSuccessfulRequests: true,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

export const googleAuthLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 15 * MINUTE,
    limit: 30,
    skipSuccessfulRequests: true,
    keyGenerator: req => `ip:${clientIp(req)}`,
  })
);

// ── Rutas pesadas (por usuario) ─────────────────────────────────────────────────────────────
// Van después de requireAuth. Contadores compartidos: son rutas poco frecuentes, así que el costo
// de una escritura extra es despreciable frente al trabajo que protegen.

// Sincronizaciones, subidas de Excel y alta de conexiones.
export const heavyLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 10 * MINUTE,
    limit: 10,
    store: new MongoRateLimitStore('heavy'),
    keyGenerator: userKey,
  })
);

// Exportaciones, generación de archivos y consultas salientes a orígenes externos.
export const exportLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: 10 * MINUTE,
    limit: 30,
    store: new MongoRateLimitStore('export'),
    keyGenerator: userKey,
  })
);

// Ejecución de reportes: es interactiva (cada cambio de filtro la repite), por eso es holgada.
export const reportRunLimiter = guarded(
  rateLimit({
    ...baseOptions,
    windowMs: MINUTE,
    limit: 120,
    keyGenerator: userKey,
  })
);

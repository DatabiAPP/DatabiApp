import 'dotenv/config';
import './utils/validateEnv.js';

import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import * as helmetLib from 'helmet';
import routes from './routes/routes.js';
import { syncAllDatabases } from './externalDbHelpers/externalDbGenericMaster.js';
import { initGeoDb } from './models/Geographic.js';
import { buildAllowedOrigins, createCorsOptions } from './utils/corsConfig.js';
import { csrfGuard } from './middlewares/csrfGuard.js';
import { sanitizeRequest } from './middlewares/sanitizeRequest.js';
import { redactUrl } from './utils/logSafety.js';
import {
  globalLimiter,
  googleAuthLimiter,
  loginAccountLimiter,
  loginIpLimiter,
  registerLimiter,
  verifyEmailLimiter,
  resendVerificationIpLimiter,
  resendVerificationAccountLimiter,
  forgotPasswordIpLimiter,
  forgotPasswordAccountLimiter,
  resetPasswordLimiter,
} from './middlewares/rateLimiters.js';
import { getServerTexts } from './i18n/index.js';
import type { ReportErrorResponse } from '@ikxvxn/databi-sharedtypes';
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']);

const app = express();
app.set('trust proxy', 1); // Confiar en el proxy de Vercel (necesario para rate-limit y IPs reales)
const port = process.env.PORT || 3001;

// Validar y obtener mongoUri de forma type-safe
function getMongoUri(): string {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI no está definida en el environment');
  }
  return uri;
}
const mongoUri = getMongoUri();

// Configuración de CORS: ver utils/corsConfig.ts (lista de orígenes, localhost solo fuera
// de producción y respuesta 403 a orígenes no permitidos).
const allowedOrigins = buildAllowedOrigins();
const corsOptions = createCorsOptions();

// ── Conexión MongoDB resiliente para Serverless ──────────────────────────────
// En Vercel Serverless las conexiones se pierden entre requests.
// Este patrón garantiza que la conexión esté activa antes de cada request.
const mongoClientOptions = {
  serverApi: { version: '1' as const, strict: true, deprecationErrors: true },
  serverSelectionTimeoutMS: 30000, // Aumentado a 30s para Atlas
  socketTimeoutMS: 45000,
  connectTimeoutMS: 15000,
};

let mongoConnectionPromise: Promise<typeof mongoose> | null = null;

async function ensureMongoConnection(): Promise<void> {
  // readyState 1 = connected
  if (mongoose.connection.readyState === 1) return;

  // Reutilizar promesa si ya hay una conexión en progreso (evitar conexiones paralelas)
  if (!mongoConnectionPromise) {
    console.log('[MongoDB] Iniciando conexión...');
    mongoConnectionPromise = mongoose.connect(mongoUri, mongoClientOptions).finally(() => {
      mongoConnectionPromise = null;
    });
  }

  await mongoConnectionPromise;
  console.log('[MongoDB] Conexión activa');
}

// Middlewares de seguridad
// Headers de seguridad HTTP. Esta API solo responde JSON, así que el CSP es
// el más restrictivo posible: no debe cargar ni ser embebida por nada.
app.use(
  (helmetLib.default as any)({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    frameguard: { action: 'deny' },
    hsts: { maxAge: 63072000, includeSubDomains: true },
    referrerPolicy: { policy: 'no-referrer' },
  })
);
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
});
app.use(cors(corsOptions));
// Segunda barrera anti-CSRF: los métodos que cambian estado deben venir de un origen permitido.
app.use(csrfGuard(allowedOrigins));

// Límite general (DoS). Va antes de abrir la conexión a la base de datos y de parsear el body, para
// que una avalancha se rechace sin costo. Necesita las cookies para distinguir usuarios.
app.use(cookieParser());
app.use(globalLimiter);

// Garantizar conexión MongoDB antes de procesar cualquier request
app.use(async (req: any, res: any, next: any) => {
  try {
    await ensureMongoConnection();
    next();
  } catch (err) {
    console.error('[MongoDB] No se pudo establecer conexión:', err);
    res.status(503).json({ error: 'Base de datos temporalmente no disponible' });
  }
});

// Parser de JSON con límite holgado (10mb) para los endpoints que reciben
// conexiones con muchas tablas/parámetros (creación y edición completa de
// ExternalDb). El resto de rutas mantiene el límite estricto original.
const strictJsonParser = express.json({ limit: '10kb' });
const largeJsonParser = express.json({ limit: '10mb' });
const isLargePayloadRoute = (req: express.Request) =>
  (req.method === 'POST' && req.path === '/external-dbs/full') ||
  (req.method === 'PUT' && /^\/external-dbs\/[^/]+$/.test(req.path)) ||
  (req.method === 'PATCH' && /^\/external-dbs\/[^/]+\/tables$/.test(req.path)) ||
  (req.method === 'POST' && /^\/report-templates(?:\/[^/]+)?\/snapshots$/.test(req.path));

app.use((req, res, next) => {
  (isLargePayloadRoute(req) ? largeJsonParser : strictJsonParser)(req, res, next);
});

// Capa 1 anti inyección NoSQL: elimina claves de operador ($ne, $gt...) de body y query en TODA la
// API, antes de llegar a las rutas. La capa 2 (schemas/ + middlewares/validateRequest.ts) valida la
// forma exacta de cada endpoint. Ver docs/NOSQL_INJECTION.md.
app.use(sanitizeRequest);

// Fuerza bruta: en login se limita por IP y por cuenta (contador compartido en MongoDB), contando
// solo los intentos fallidos. Ver middlewares/rateLimiters.ts y docs/RATE_LIMITING.md.
app.use('/auth/login', loginIpLimiter, loginAccountLimiter);
app.use('/auth/register', registerLimiter);
app.use('/auth/verify-email', verifyEmailLimiter);
app.use('/auth/accept-invitation', resetPasswordLimiter);
app.use('/auth/forgot-password', forgotPasswordIpLimiter, forgotPasswordAccountLimiter);
app.use('/auth/reset-password', resetPasswordLimiter);
app.use('/auth/resend-verification', resendVerificationIpLimiter, resendVerificationAccountLimiter);
app.use('/auth/google', googleAuthLimiter);

// Middleware de idioma - extrae el idioma del header Accept-Language
app.use((req, res, next) => {
  const acceptLang = req.headers['accept-language'];
  // Extraer primer idioma (ej: "es-ES,es;q=0.9,en;q=0.8" → "es")
  const lang = acceptLang?.split(',')[0]?.split('-')[0]?.toLowerCase() ?? 'es';
  res.locals.lang = lang;
  next();
});

// Health check route
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'DATABI Server is online',
    timestamp: new Date().toISOString(),
  });
});

app.use('/', routes);

// Middleware de logging
app.use((req, res, next) => {
  console.log(`${req.method} request for ${redactUrl(req.url)}`);
  next();
});

// Error handler (último middleware)
app.use((err: any, req: any, res: any, next: any) => {
  const t = getServerTexts(res.locals?.lang);
  const isProduction = process.env.NODE_ENV === 'production';

  let status = err && err.status ? err.status : 500;
  let message = err && err.message ? err.message : t.ERR_INTERNAL;

  if (err && err.code === 11000) {
    status = 409;
    message = t.ERR_DUPLICATE_ENTITY;
  }

  // Log del error en servidor (sin exponer detalles al cliente).
  // 4xx son errores de validación esperados (input del cliente); 5xx son los
  // que de verdad ameritan investigación.
  const logLabel = status >= 500 ? 'Unhandled error' : 'Client error';
  const logFn = status >= 500 ? console.error : console.warn;
  logFn(`${logLabel} on ${req.method} ${redactUrl(req.originalUrl)}:`, err);

  // En producción, ocultar detalles técnicos
  if (isProduction && status === 500) {
    message = t.ERR_INTERNAL;
  }

  if (req.originalUrl.startsWith('/reports')) {
    const code: ReportErrorResponse['code'] =
      err?.code === 'REPORT_INVALID_REQUEST' ||
      err?.code === 'REPORT_UNAUTHORIZED' ||
      err?.code === 'REPORT_FORBIDDEN' ||
      err?.code === 'REPORT_NOT_FOUND' ||
      err?.code === 'REPORT_EXECUTION_ERROR'
        ? err.code
        : status === 400
        ? 'REPORT_INVALID_REQUEST'
        : status === 401
        ? 'REPORT_UNAUTHORIZED'
        : status === 403
        ? 'REPORT_FORBIDDEN'
        : status === 404
        ? 'REPORT_NOT_FOUND'
        : 'REPORT_EXECUTION_ERROR';
    res.status(status).json(
      err?.details ? { error: message, code, details: err.details } : { error: message, code }
    );
    return;
  }

  // Códigos propios de autenticación (p. ej. AUTH_EMAIL_NOT_VERIFIED) para que el Client decida qué mostrar.
  const authCode =
    typeof err?.code === 'string' && err.code.startsWith('AUTH_') ? err.code : undefined;
  if (err?.code === 'VALIDATION_ERROR') {
    // Errores de validación (middlewares/validateRequest.ts): ruta y motivo de cada campo inválido.
    res.status(status).json({ error: message, code: err.code, details: err.details });
    return;
  }
  res.status(status).json(authCode ? { error: message, code: authCode } : { error: message });
});

// Conectar a MongoDB e iniciar servidor (solo para entorno local)
async function startServer() {
  try {
    await ensureMongoConnection();

    // Servidor escuchando (solo localmente — en Vercel usa el middleware)
    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
      initGeoDb().catch(error => console.error('[initGeoDb] Error:', error));
      // TEMP DEBUG — SOLO PARA TESTING, ELIMINAR DESPUÉS.
      // Desactivado temporalmente: con ~20 conexiones de prueba locales,
      // este sync automático al arrancar satura la BD del tenant compartido
      // con transacciones concurrentes y bloquea cualquier sync/creación
      // nueva mientras corre. Descomentar cuando se limpien las conexiones
      // de prueba o se controle mejor la concurrencia.
      // syncAllDatabases();
    });
  } catch (err) {
    console.error('No se logró conexión a MongoDB', err);
    process.exit(1);
  }
}

// Solo iniciar si se ejecuta directamente (no es importado)
// Normalizar para comparación multiplataforma (Windows usa backslashes, URLs usan forward slashes)
const currentFileUrl = new URL(import.meta.url).href;
const argPath = new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href;
if (currentFileUrl === argPath) {
  startServer();
}

export default app;
export { startServer };

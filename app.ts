import 'dotenv/config';

import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import * as helmetLib from 'helmet';
import * as rateLimitLib from 'express-rate-limit';
import routes from './routes/routes.js';
import { syncAllDatabases } from './externalDbHelpers/externalDbGenericMaster.js';
import { initGeoDb } from './models/Geographic.js';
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

// Configuración de CORS
const configuredOrigins = [
  process.env.FRONTEND_BASE_URL,
  ...(process.env.CORS_ALLOWED_ORIGINS?.split(',') ?? []),
]
  .map(origin => origin?.trim())
  .filter((origin): origin is string => Boolean(origin));
const allowedOrigins = [
  ...new Set([
    ...configuredOrigins,
    'https://databi-client-gamma.vercel.app',
    'http://localhost:3000',
  ]),
];
// En desarrollo, el frontend puede correr en cualquier puerto de localhost
// (ej. cuando el 3000 está ocupado). En producción solo se permiten los
// orígenes explícitos de la lista.
const isLocalhostOrigin = (origin: string) => /^http:\/\/localhost:\d+$/.test(origin);

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV !== 'production' && isLocalhostOrigin(origin)) {
      return callback(null, true);
    }
    callback(new Error('CORS no permitido'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 200,
};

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
app.use((helmetLib.default as any)()); // Headers de seguridad HTTP
app.use(cors(corsOptions));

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
app.use(cookieParser());

// Rate limiting para rutas de autenticación
const authLimiter = (rateLimitLib.default as any)({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 20, // 20 intentos por IP
  message: 'Demasiados intentos de autenticación, intenta más tarde',
  standardHeaders: true, // Retornar info en `RateLimit-*` headers
  legacyHeaders: false,
  // Deshabilitar validaciones de headers de proxy — Express ya maneja esto con trust proxy: 1
  validate: {
    xForwardedForHeader: false,
    forwardedHeader: false,
  },
});

app.use('/auth/login', authLimiter);
app.use('/auth/register', authLimiter);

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
  console.log(`${req.method} request for ${req.url}`);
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
  logFn(`${logLabel} on ${req.method} ${req.originalUrl}:`, err);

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
    res.status(status).json({ error: message, code });
    return;
  }

  res.status(status).json({ error: message });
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

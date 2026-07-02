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
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']);

const app = express();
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
const allowedOrigins = ['https://databi-client-gamma.vercel.app', 'http://localhost:3000'];

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Permitir peticiones sin origin (ej: peticiones desde localhost sin CORS, requests desde scripts locales)
    if (!origin) {
      return callback(null, true);
    }

    // Solo permitir orígenes en la lista blanca
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    callback(new Error('CORS no permitido'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 200,
};

// Middlewares de seguridad
app.use((helmetLib.default as any)()); // Headers de seguridad HTTP
app.use(cors(corsOptions));

// Middleware explícito para interceptar y responder a preflights OPTIONS
app.use((req, res, next) => {
  const incomingOrigin = req.headers.origin || 'sin-origin';
  console.log(`[CORS DEBUG] Method: ${req.method}, Origin: ${incomingOrigin}, URL: ${req.url}`);

  if (req.method === 'OPTIONS') {
    const origin = req.headers.origin || '';

    // Verificar si el origen está en la whitelist
    const isAllowed = !origin || allowedOrigins.includes(origin);

    console.log(
      `[CORS DEBUG] Preflight request. Origin: "${origin}", Allowed: ${isAllowed}, Whitelist: ${allowedOrigins.join(
        ', '
      )}`
    );

    if (isAllowed) {
      // Inyectar manualmente headers CORS para satisfacer el preflight
      res.setHeader('Access-Control-Allow-Origin', origin || '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Max-Age', '86400'); // 24 horas

      console.log(`[CORS DEBUG] ✅ Preflight PERMITIDO. Headers inyectados.`);

      // Responder inmediatamente con 200 OK
      return res.sendStatus(200);
    }

    // Si origen no está permitido, rechazar
    console.log(`[CORS DEBUG] ❌ Preflight RECHAZADO. Origen no en whitelist.`);
    return res.status(403).json({ error: 'CORS no permitido' });
  }

  next();
});

app.use(express.json({ limit: '10kb' })); // Limitar tamaño de payload
app.use(cookieParser());

// Rate limiting para rutas de autenticación
const authLimiter = (rateLimitLib.default as any)({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 5, // 5 intentos por IP
  message: 'Demasiados intentos de autenticación, intenta más tarde',
  standardHeaders: true, // Retornar info en `RateLimit-*` headers
  legacyHeaders: false,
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

  // Log del error en servidor (sin exponer detalles al cliente)
  console.error('Unhandled error:', err);

  // En producción, ocultar detalles técnicos
  if (isProduction && status === 500) {
    message = t.ERR_INTERNAL;
  }

  res.status(status).json({ error: message });
});

// Conectar a MongoDB y iniciar servidor
async function startServer() {
  try {
    console.log('Attempting to connect to:', mongoUri.replace(/:[^:]*@/, ':****@'));
    const clientOptions = {
      serverApi: { version: '1' as const, strict: true, deprecationErrors: true },
    };
    await mongoose.connect(mongoUri, clientOptions);
    console.log('Conexión a MongoDB exitosa');

    // Servidor escuchando
    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
      try {
        initGeoDb();
      } catch (error) {
        console.error('[initGeoDb] Error:', error);
      }
      syncAllDatabases();
    });
  } catch (err) {
    console.error('No se logró conexión a MongoDB', err);
    process.exit(1);
  }
}

// Solo iniciar si se ejecuta directamente (no es importado)
if (import.meta.url === `file://${process.argv[1]}`) {
  startServer();
}

export default app;
export { startServer };

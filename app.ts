import 'dotenv/config';

import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import routes from './routes/routes.js';
import { syncAllDatabases } from './externalDbHelpers/externalDbGenericMaster.ts';
import { initGeoDb } from './models/Geographic.ts';
import { getServerTexts } from './i18n/index.ts';
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']);

const app = express();
const port = process.env.PORT || 3001;
const mongoUri = process.env.MONGO_URI;

if (!mongoUri) {
  throw new Error('MONGO_URI no está definida en el environment');
}

// Middlewares
app.use(
  cors({
    origin: process.env.FRONTEND_BASE_URL ?? 'http://localhost:3000',
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// Middleware de idioma - extrae el idioma del header Accept-Language
app.use((req, res, next) => {
  const acceptLang = req.headers['accept-language'];
  // Extraer primer idioma (ej: "es-ES,es;q=0.9,en;q=0.8" → "es")
  const lang = acceptLang?.split(',')[0]?.split('-')[0]?.toLowerCase() ?? 'es';
  res.locals.lang = lang;
  next();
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

  let status = err && err.status ? err.status : 500;
  let message = err && err.message ? err.message : t.ERR_INTERNAL;

  if (err && err.code === 11000) {
    status = 409;
    message = t.ERR_DUPLICATE_ENTITY;
  }

  console.error('Unhandled error:', err);
  res.status(status).json({ error: message });
});

// Conectar a MongoDB y iniciar servidor
async function startServer() {
  try {
    console.log('Attempting to connect to:', mongoUri.replace(/:[^:]*@/, ':****@'));
    const clientOptions = { serverApi: { version: '1', strict: true, deprecationErrors: true } };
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

startServer();

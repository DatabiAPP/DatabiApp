import 'dotenv/config';

import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import routes from './routes/routes.js';
import { syncAllDatabases } from './externalDbHelpers/externalDbGenericMaster.ts';

const app = express();
const port = process.env.PORT || 3001;
const mongoUri = process.env.MONGO_URI;

if (!mongoUri) {
  throw new Error('MONGO_URI no está definida en el environment');
}

// Middlewares
app.use(cors());
app.use(express.json());
app.use('/', routes);

// Middleware de logging
app.use((req, res, next) => {
  console.log(`${req.method} request for ${req.url}`);
  next();
});

// Error handler (último middleware)
app.use((err: any, req: any, res: any, next: any) => {
  // Mapear errores de MongoDB (duplicate key) a 409
  let status = err && err.status ? err.status : 500;
  let message = err && err.message ? err.message : 'Internal Server Error';

  if (err && err.code === 11000) {
    status = 409;
    message = 'Entidad ya existe (duplicate key)';
  }

  console.error('Unhandled error:', err);
  res.status(status).json({ error: message });
});

mongoose.connect(mongoUri)
  .then(() => console.log('Conexión a MongoDB exitosa'))
  .catch(err => console.error('No se logró conexión a MongoDB', err));

// Servidor escuchando
app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
  //syncAllDatabases();
});


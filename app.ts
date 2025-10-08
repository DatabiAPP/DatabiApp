import 'dotenv/config';

import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import routes from './routes/routes.js';
import { syncAllDatabases } from './externalDbHelpers/externalDBGenericMaster.ts';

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

mongoose.connect(mongoUri)
  .then(() => console.log('Conexión a MongoDB exitosa'))
  .catch(err => console.error('No se logró conexión a MongoDB', err));

// Servidor escuchando
app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
  syncAllDatabases();
});


import mongoose from 'mongoose';
import { MultiDbManager } from '../utils/multiDbManager.js';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

const GEO_DB_NAME = 'GEO_CR';

// ── Schemas ───────────────────────────────────────────────────────────────────

const ProvinciaSchema = new mongoose.Schema(
  { _id: Number, nombre: { type: String, required: true } },
  { versionKey: false }
);

const CantonSchema = new mongoose.Schema(
  {
    _id: Number,
    idProvincia: { type: Number, required: true, index: true },
    nombre: { type: String, required: true },
  },
  { versionKey: false }
);

const DistritoSchema = new mongoose.Schema(
  {
    _id: Number,
    idCanton: { type: Number, required: true, index: true },
    nombre: { type: String, required: true },
  },
  { versionKey: false }
);

// ── Init ──────────────────────────────────────────────────────────────────────

/**
 * Inicializa la conexión a la BD GEO_CR y registra los modelos.
 * Llamar una vez al arrancar el servidor (app.ts).
 */
export async function initGeoDb(): Promise<void> {
  const uri = process.env.GEO_MONGO_URI;
  if (!uri) {
    throw new Error('[Geographic] GEO_MONGO_URI no está definida — módulo geo deshabilitado');
  }
  const conn = MultiDbManager.getInstance().getConnection(uri, GEO_DB_NAME);
  await conn.asPromise(); // Esperar a que la conexión esté lista
  console.log('[Geographic] Conexión a GEO_CR inicializada');
}

// ── Factory functions ─────────────────────────────────────────────────────────

export function getProvinciaModel(): mongoose.Model<IProvincia> {
  return MultiDbManager.getInstance().getModel<IProvincia>(
    GEO_DB_NAME,
    'Provincia',
    ProvinciaSchema
  );
}

export function getCantonModel(): mongoose.Model<ICanton> {
  return MultiDbManager.getInstance().getModel<ICanton>(GEO_DB_NAME, 'Canton', CantonSchema);
}

export function getDistritoModel(): mongoose.Model<IDistrito> {
  return MultiDbManager.getInstance().getModel<IDistrito>(GEO_DB_NAME, 'Distrito', DistritoSchema);
}

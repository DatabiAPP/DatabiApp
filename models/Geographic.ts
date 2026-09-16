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
    // Código postal de Costa Rica (Correos de Costa Rica); no todos los
    // distritos lo tienen cargado, ver services/postalCodeSyncService.ts.
    codigoPostal: { type: Number, index: true },
  },
  { versionKey: false }
);

// ── Init ──────────────────────────────────────────────────────────────────────

/**
 * Inicializa la conexión a la BD GEO_CR y registra los modelos.
 * Llamar una vez al arrancar el servidor (app.ts).
 */
/**
 * Asegura que la conexión GEO_CR exista en el mapa (lazy init).
 * Mongoose bufferea los queries hasta que la conexión esté lista.
 */
function ensureGeoConnection(): void {
  const manager = MultiDbManager.getInstance();
  if (manager.hasConnection(GEO_DB_NAME)) return;

  const uri = process.env.GEO_MONGO_URI;
  if (!uri) {
    throw new Error('[Geographic] GEO_MONGO_URI no está definida — módulo geo deshabilitado');
  }
  manager.getConnection(uri, GEO_DB_NAME);
  console.log('[Geographic] Conexión a GEO_CR iniciada');
}

export async function initGeoDb(): Promise<void> {
  ensureGeoConnection();
  const conn = MultiDbManager.getInstance().getConnection(process.env.GEO_MONGO_URI!, GEO_DB_NAME);
  await conn.asPromise();
  console.log('[Geographic] Conexión a GEO_CR lista');
}

// ── Factory functions ─────────────────────────────────────────────────────────

export function getProvinciaModel(): mongoose.Model<IProvincia> {
  ensureGeoConnection();
  return MultiDbManager.getInstance().getModel<IProvincia>(
    GEO_DB_NAME,
    'Provincia',
    ProvinciaSchema
  );
}

export function getCantonModel(): mongoose.Model<ICanton> {
  ensureGeoConnection();
  return MultiDbManager.getInstance().getModel<ICanton>(GEO_DB_NAME, 'Canton', CantonSchema);
}

export function getDistritoModel(): mongoose.Model<IDistrito> {
  ensureGeoConnection();
  return MultiDbManager.getInstance().getModel<IDistrito>(GEO_DB_NAME, 'Distrito', DistritoSchema);
}

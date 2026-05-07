import mongoose, { Schema } from 'mongoose';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';
import { MultiDbManager } from '../utils/multiDbManager.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';

const GEO_DB_NAME = 'GEO_CR';

// ── Schemas ────────────────────────────────────────────────────────────────────
const provinciaSchema = new Schema<IProvincia>(
  {
    _id: { type: Number, required: true },
    nombre: { type: String, required: true },
  },
  { timestamps: false, versionKey: false }
);
provinciaSchema.virtual('idProvincia').get(function () {
  return this._id;
});

const cantonSchema = new Schema<ICanton>(
  {
    _id: { type: Number, required: true },
    idProvincia: { type: Number, required: true, index: true },
    nombre: { type: String, required: true },
  },
  { timestamps: false, versionKey: false }
);
cantonSchema.virtual('idCanton').get(function () {
  return this._id;
});

const distritoSchema = new Schema<IDistrito>(
  {
    _id: { type: Number, required: true },
    idCanton: { type: Number, required: true, index: true },
    nombre: { type: String, required: true },
  },
  { timestamps: false, versionKey: false }
);
distritoSchema.virtual('idDistrito').get(function () {
  return this._id;
});

// ── Helpers ────────────────────────────────────────────────────────────────────

function getGeoConnection(): mongoose.Connection {
  const uri = process.env.GEO_MONGO_URI;
  assertOrThrow(uri, 500, 'GEO_MONGO_URI no está definida en el environment');
  return MultiDbManager.getInstance().getConnection(uri, GEO_DB_NAME);
}

export function getProvinciaModel(): mongoose.Model<IProvincia> {
  return MultiDbManager.getInstance().getModel<IProvincia>(
    GEO_DB_NAME,
    'Provincia',
    provinciaSchema
  );
}

export function getCantonModel(): mongoose.Model<ICanton> {
  return MultiDbManager.getInstance().getModel<ICanton>(GEO_DB_NAME, 'Canton', cantonSchema);
}

export function getDistritoModel(): mongoose.Model<IDistrito> {
  return MultiDbManager.getInstance().getModel<IDistrito>(GEO_DB_NAME, 'Distrito', distritoSchema);
}

/**
 * Inicializa la conexión a GEO_CR y registra los modelos.
 * Llamar una vez al arrancar el servidor.
 */
export function initGeoDb(): void {
  getGeoConnection();
  getProvinciaModel();
  getCantonModel();
  getDistritoModel();
}

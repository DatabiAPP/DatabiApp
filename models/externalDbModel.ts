import mongoose from 'mongoose';

const { Schema, model, Types } = mongoose;

const ParamSchema = new Schema(
  {
    name: { type: String, required: true },
    alias: { type: String },
    type: { type: String, required: true }, // ej: "string", "number", "date"
    sourceRef: { type: String }, // opcional: referencia opcional a otro id en alguna colección importada
    isKey: { type: Boolean, default: false },
  },
  { _id: false }
);

const TableSchema = new Schema(
  {
    name: { type: String, required: true },
    alias: { type: String },
    params: { type: [ParamSchema], default: [] },
    lastSync: { type: Date }, // campo de tipo fecha para sincronizaciones incrementales
    initiallySynced: { type: Boolean, default: false },
    initialSyncField: { type: String },
    progressiveSyncField: { type: String },
  },
  { _id: false }
);

//Véase Business como un negocio dentro de una empresa (Company)
const ExternalDbSchema = new Schema({
  name: { type: String, required: true },
  typeOfOrigin: { type: String, default: 'quickbooks_desktop' },
  endpointUrl: { type: String, required: true },
  auth: { type: Schema.Types.Mixed }, // ej: { type: ('basic', 'user', ...), credentials: (user/password, token, ...) }
  tables: { type: [TableSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
});

import { applyIdTransform } from '../utils/modelUtils.ts';

// Apply common toJSON transform
applyIdTransform(ExternalDbSchema);

// Evitar overwrite cuando el mismo modelo se carga varias veces
const ExternalDb = mongoose.models?.ExternalDb || model('ExternalDb', ExternalDbSchema as any);

export default ExternalDb;

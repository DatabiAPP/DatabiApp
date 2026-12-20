import {
  TypeOfOriginEnum,
  type TypeOfOrigin,
  DataSourceStatusEnum,
  SyncModeEnum,
  AutomaticSyncModeEnum,
} from '@ikxvxn/databi-sharedtypes';
import mongoose from 'mongoose';
import { encrypt } from '../utils/encryptationUtils.js';
import { externalBdTransformer, externalDbInputSanitizer } from '../utils/modelUtils.js';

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
    progressiveSyncField: { type: String },
    importCheckpoints: { type: Map, of: Date },
    // Referencias a parámetros enriquecidos (VirtualParam) definidos sobre esta tabla.
    virtualParamIds: { type: [String], default: [] },
  },
  { _id: false }
);

//Véase Business como un negocio dentro de una empresa (Company)
const ExternalDbSchema = new Schema({
  name: { type: String, required: true },
  homeCurrency: { type: String, enum: ['CRC', 'USD', 'EUR'] },
  // Empresa (tenant) dueña de esta conexión. Necesario para enrutar sync y lecturas
  // a la BD correcta. Las conexiones existentes lo reciben vía backfill.
  companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
  typeOfOrigin: {
    type: String,
    enum: Object.keys(TypeOfOriginEnum) as TypeOfOrigin[],
    default: 'quickbooks_desktop' as TypeOfOrigin,
  },
  endpointUrl: { type: String, required: true },
  auth: { type: Schema.Types.Mixed }, // ej: { type: ('basic', 'user', ...), credentials: (user/password, token, ...) }
  tables: { type: [TableSchema], default: [] },
  status: {
    type: Number,
    enum: Object.values(DataSourceStatusEnum).filter(v => typeof v === 'number'),
    default: DataSourceStatusEnum.active,
  },
  syncMode: {
    type: Number,
    enum: Object.values(SyncModeEnum).filter(v => typeof v === 'number'),
    default: SyncModeEnum.inactive,
  },
  automaticSyncMode: {
    type: Number,
    enum: Object.values(AutomaticSyncModeEnum).filter(v => typeof v === 'number'),
  },
  createdAt: { type: Date, default: Date.now },
});

//Middleares
//Encriptar antes de guardar
ExternalDbSchema.pre('save', function (next) {
  if (this.isModified('endpointUrl')) {
    this.endpointUrl = encrypt(this.endpointUrl);
  }
  next();
});

//Encriptar en updates directos
ExternalDbSchema.pre('findOneAndUpdate', function (next) {
  const update: any = this.getUpdate();

  if (update?.$set?.endpointUrl) {
    update.$set.endpointUrl = encrypt(update.$set.endpointUrl);
  } else if (update?.endpointUrl) {
    update.endpointUrl = encrypt(update.endpointUrl);
  }

  this.setUpdate(update);
  next();
});

// Apply input sanitizer (antes de guardar)
externalDbInputSanitizer(ExternalDbSchema);

// Apply output transform (al leer)
externalBdTransformer(ExternalDbSchema);

// Evitar overwrite cuando el mismo modelo se carga varias veces
const ExternalDb = mongoose.models?.ExternalDb || model('ExternalDb', ExternalDbSchema as any);

export default ExternalDb;

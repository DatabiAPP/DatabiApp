import { Schema, model, Types } from 'mongoose';
import { type ICompany, CompanyTypeEnum } from '@ikxvxn/databi-sharedtypes';
import { externalBdTransformer } from '../utils/modelUtils.js';

const PermissionSchema = new Schema(
  {
    name: { type: String, required: true }, // ej: "read_reports", "write_config"
  },
  { _id: false }
);

const RoleSchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true },
  permissions: { type: [PermissionSchema], default: [] },
});

const RecipeSchema = new Schema({
  name: { type: String, required: true },
  description: { type: String },
  queryTemplate: { type: Schema.Types.Mixed, required: true }, // plantilla/JSON de la consulta
});

const BusinessesSchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true, index: true },
  companyType: {
    type: Number,
    enum: Object.values(CompanyTypeEnum).filter(v => typeof v === 'number'),
  },
  economicActivity: { type: String },
  phone: { type: String },
  idNumber: { type: String },
  geo: {
    provinceId: { type: Number },
    cantonId: { type: Number },
    districtId: { type: Number },
  },
  roles: { type: [RoleSchema], default: [] },
  accessibleTables: [{ type: Types.ObjectId, ref: 'ExternalDb', default: [] }],
  recipes: { type: [RecipeSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
});

const CompanySchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', index: true },
  name: { type: String, required: true, index: true },
  businesses: { type: [BusinessesSchema], default: [] },
  externalDbs: [{ type: Types.ObjectId, ref: 'ExternalDb', default: [] }],
  // Nombre de la BD física donde viven los datos (plano de datos) de esta empresa.
  // Opcional: las empresas existentes lo reciben vía script de backfill.
  dataDbName: { type: String, index: true },
  authorizationRevision: { type: Number, default: 0 },
  advancedSettingsRevision: { type: Number, default: 0, select: false },
  reportDataRevision: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

// Apply common toJSON transform
externalBdTransformer(CompanySchema);

export const Company = model<ICompany>('Company', CompanySchema);

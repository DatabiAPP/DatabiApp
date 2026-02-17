import { Schema, model, Types } from 'mongoose';
import { type ICompany } from '@ikxvxn/databi-sharedtypes';
import { externalBdTransformer } from '../utils/modelUtils.ts';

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
  roles: { type: [RoleSchema], default: [] },
  accessibleTables: [{ type: Types.ObjectId, ref: 'ExternalDb', default: [] }],
  recipes: { type: [RecipeSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
});

const CompanySchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true, index: true },
  businesses: { type: [BusinessesSchema], default: [] }, // empresas bajo su cargo
  externalDbs: [{ type: Types.ObjectId, ref: 'ExternalDb', default: [] }], // bases de datos externas asociadas
  createdAt: { type: Date, default: Date.now },
});

// Apply common toJSON transform
externalBdTransformer(CompanySchema);

export const Company = model<ICompany>('Company', CompanySchema);

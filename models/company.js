const { Schema, model, Types } = require('mongoose');

const PermissionSchema = new Schema({
  name: { type: String, required: true } // ej: "read_reports", "write_config"
}, { _id: false });

const RoleSchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true },
  permissions: { type: [PermissionSchema], default: [] }
}, { timestamps: true });

const RecipeSchema = new Schema({
  
  name: { type: String, required: true },
  description: { type: String },
  queryTemplate: { type: Schema.Types.Mixed, required: true }, // plantilla/JSON de la consulta
}, { timestamps: true });

const BusinessesSchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true, index: true },
  roles: { type: [RoleSchema], default: [] }, 
  recipes: { type: [RecipeSchema], default: [] }, 
  createdAt: { type: Date, default: Date.now },
});

const CompanySchema = new Schema({
  _id: { type: Types.ObjectId, auto: true },
  name: { type: String, required: true, index: true },
  businessesId: { type: [BusinessesSchema], default: [] }, // empresas bajo su cargo
  createdAt: { type: Date, default: Date.now },
});

module.exports = model('Company', CompanySchema);
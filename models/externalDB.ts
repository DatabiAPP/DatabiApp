import mongoose from 'mongoose';

const { Schema, model, Types } = mongoose;

const ParamSchema = new Schema({
  name: { type: String, required: true },   
  alias: { type: String},   
  type: { type: String, required: true }, // ej: "string", "number", "date"
  sourceRef: { type: String } // opcional: referencia opcional a otro id en alguna colección importada
}, { _id: false });

const TableSchema = new Schema({
  name: { type: String, required: true },
  alias: { type: String},   
  params: { type: [ParamSchema], default: [] },
  lastSync: { type: Date },
  syncField: { type: String }, // campo de tipo fecha para sincronizaciones incrementales
  data: { type: Schema.Types.Mixed, default: {} } 
}, { _id: false })

//Véase Business como un negocio dentro de una empresa (Company)
const ExternalDbSchema = new Schema({
  businessId: { type: Types.ObjectId, ref: 'Business', required: true, index: true },
  name: { type: String, required: true },
  typeOfOrigin: { type: String, default:'quickbooks_desktop' },
  endpointUrl: { type: String, required: true },
  auth: { type: Schema.Types.Mixed }, // ej: { type: ('basic', 'user', ...), credentials: (user/password, token, ...) }
  tables: { type: [TableSchema], default: [] }, 
  createdAt: { type: Date, default: Date.now },
});

const ExternalDb = model('ExternalDb', ExternalDbSchema);

export default ExternalDb;

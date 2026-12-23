import mongoose, { Schema, model, type Model } from 'mongoose';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

const VirtualParamSchema = new Schema<VirtualParam & { revision: number }>(
  {
    externalDbId: {
      type: String,
      ref: 'ExternalDb',
      required: true,
      index: true,
    },
    tableName: {
      type: String,
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    parameterType: {
      type: String,
      required: true,
      // numeric_continuous, numeric_discrete, category, geolocation, text
    },
    populationMethod: {
      type: String,
      required: true,
      // manual, excel, logical_rule
    },
    syncMethod: {
      type: String,
      // default_value, empty, automatic_rule
    },
    categories: {
      type: [String],
    },
    discreteCount: {
      type: Number,
    },
    status: {
      type: String,
      required: true,
      // configuring, initializing, running, error, deleting
      default: 'configuring',
      index: true,
    },
    errorMessage: {
      type: String,
    },
    defaultValue: {
      type: Schema.Types.Mixed,
    },
    expression: {
      type: String,
    },
    revision: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: 'virtualparams',
  }
);

// Índice único: (externalDbId, tableName, name) para evitar duplicados por tabla
VirtualParamSchema.index(
  { externalDbId: 1, tableName: 1, name: 1 },
  { unique: true, sparse: true }
);

// Serialización para el cliente: _id → id, sin __v.
VirtualParamSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform(_doc, ret: Record<string, unknown>) {
    if (typeof ret.revision !== 'number') ret.revision = 0;
    delete ret._id;
    return ret;
  },
});

// Guard pattern para Mongoose 8.x (evita OverwriteModelError en hot-reload)
const VirtualParamModel: Model<VirtualParam> =
  (mongoose.models?.VirtualParam as Model<VirtualParam> | undefined) ||
  model<VirtualParam>('VirtualParam', VirtualParamSchema);

export default VirtualParamModel;

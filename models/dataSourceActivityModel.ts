import mongoose, { Schema, type Model } from 'mongoose';

export interface IDataSourceActivity extends mongoose.Document {
  externalDbId: mongoose.Types.ObjectId;
  companyId: mongoose.Types.ObjectId;
  eventType: 'configUpdated';
  timestamp: Date;
  executedBy?: string;
  changedFields: string[];
  createdAt: Date;
  updatedAt: Date;
}

const DataSourceActivitySchema = new Schema<IDataSourceActivity>(
  {
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    eventType: { type: String, enum: ['configUpdated'], required: true },
    timestamp: { type: Date, required: true },
    executedBy: { type: String, maxlength: 254 },
    changedFields: { type: [String], required: true, default: [] },
  },
  { timestamps: true }
);

DataSourceActivitySchema.index({ companyId: 1, externalDbId: 1, timestamp: -1 });

export const DataSourceActivity =
  (mongoose.models.DataSourceActivity as Model<IDataSourceActivity> | undefined) ??
  mongoose.model<IDataSourceActivity>('DataSourceActivity', DataSourceActivitySchema);

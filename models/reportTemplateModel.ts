import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IReportTemplate extends Document {
  companyId: mongoose.Types.ObjectId;
  name: string;
  module: string;
  reportKey: string;
  externalDbId: mongoose.Types.ObjectId;
  filters: Record<string, unknown>;
  visibleColumns: string[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ReportTemplateSchema = new Schema<IReportTemplate>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    module: { type: String, required: true, trim: true, maxlength: 80 },
    reportKey: { type: String, required: true, trim: true },
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true, index: true },
    filters: { type: Schema.Types.Mixed, required: true, default: {} },
    visibleColumns: { type: [String], required: true, default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

ReportTemplateSchema.index({ companyId: 1, updatedAt: -1 });

ReportTemplateSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
  },
});

export const ReportTemplate =
  (mongoose.models.ReportTemplate as Model<IReportTemplate> | undefined) ??
  mongoose.model<IReportTemplate>('ReportTemplate', ReportTemplateSchema);

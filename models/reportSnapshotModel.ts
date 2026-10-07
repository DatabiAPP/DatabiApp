import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { ReportTemplateSnapshotFormat } from '../reports/snapshotTypes.js';
export type ReportSnapshotStatus = 'pending' | 'completed' | 'failed';

export interface IReportSnapshot extends Document {
  companyId: mongoose.Types.ObjectId;
  templateId: mongoose.Types.ObjectId;
  requestedBy: mongoose.Types.ObjectId;
  format: ReportTemplateSnapshotFormat;
  status: ReportSnapshotStatus;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  blobPathname?: string;
  generatedAt?: Date;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ReportSnapshotSchema = new Schema<IReportSnapshot>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    templateId: { type: Schema.Types.ObjectId, ref: 'ReportTemplate', required: true, index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    format: { type: String, enum: ['csv', 'xlsx', 'pdf'], required: true },
    status: { type: String, enum: ['pending', 'completed', 'failed'], required: true, default: 'pending' },
    fileUrl: { type: String },
    fileName: { type: String },
    fileSize: { type: Number },
    blobPathname: { type: String },
    generatedAt: { type: Date },
    errorMessage: { type: String, maxlength: 1000 },
  },
  { timestamps: true }
);

ReportSnapshotSchema.index({ companyId: 1, createdAt: -1 });

ReportSnapshotSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
  },
});

export const ReportSnapshot =
  (mongoose.models.ReportSnapshot as Model<IReportSnapshot> | undefined) ??
  mongoose.model<IReportSnapshot>('ReportSnapshot', ReportSnapshotSchema);

import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { ReportSnapshotExportSection, ReportSnapshotStatus } from '@ikxvxn/databi-sharedtypes';
import type { ReportTemplateSnapshotFormat } from '../reports/snapshotTypes.js';
import { reportAmountScaleSchema, reportNumberFormatSchema, type ReportAmountScale, type ReportNumberFormat } from '../reports/reportNumberFormat.js';
export type { ReportSnapshotStatus } from '@ikxvxn/databi-sharedtypes';

export interface IReportSnapshot extends Document {
  companyId: mongoose.Types.ObjectId;
  templateId?: mongoose.Types.ObjectId;
  requestedBy: mongoose.Types.ObjectId;
  reportKey: string;
  externalDbId: mongoose.Types.ObjectId;
  reportName: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
  exportRows?: ReportSnapshotExportSection['rows'];
  exportColumns?: ReportSnapshotExportSection['columns'];
  exportSections?: ReportSnapshotExportSection[];
  format: ReportTemplateSnapshotFormat;
  numberFormat?: ReportNumberFormat;
  amountScale?: ReportAmountScale;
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
    templateId: { type: Schema.Types.ObjectId, ref: 'ReportTemplate', index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reportKey: { type: String, required: true },
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true },
    reportName: { type: String, required: true },
    filters: { type: Schema.Types.Mixed, required: true, default: {} },
    visibleColumns: { type: [String], required: true, default: [] },
    exportRows: { type: [Schema.Types.Mixed], default: undefined },
    exportColumns: {
      type: [
        {
          key: String,
          label: String,
          format: { type: String, enum: ['currency', 'number', 'percent'] },
        },
      ],
      default: undefined,
    },
    exportSections: { type: [Schema.Types.Mixed], default: undefined },
    format: { type: String, enum: ['xlsx', 'pdf'], required: true },
    numberFormat: { type: String, enum: reportNumberFormatSchema.options },
    amountScale: { type: String, enum: reportAmountScaleSchema.options },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      required: true,
      default: 'pending',
    },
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

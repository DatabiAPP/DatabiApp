import mongoose, { Schema, type Model } from 'mongoose';
import type {
  SyncProcessingPhase,
  SyncRunStatus,
  SyncTableStatus,
  SyncTrigger,
} from '@ikxvxn/databi-sharedtypes';

export interface ISyncRunTable {
  name: string;
  status: SyncTableStatus;
  phase?: SyncProcessingPhase;
  processedRows: number;
  insertedRows: number;
  updatedRows: number;
  totalRows?: number;
  progressPercent?: number;
  startedAt?: Date;
  lastUpdatedAt?: Date;
  completedAt?: Date;
  errorCode?: string;
  errorMessage?: string;
  attempt: number;
}

export interface ISyncRun extends mongoose.Document {
  externalDbId: mongoose.Types.ObjectId;
  companyId: mongoose.Types.ObjectId;
  requestedBy?: mongoose.Types.ObjectId;
  trigger: SyncTrigger;
  status: SyncRunStatus;
  startedAt: Date;
  lastUpdatedAt: Date;
  completedAt?: Date;
  totalTables: number;
  completedTableCount: number;
  failedTableCount: number;
  totalProcessedRows: number;
  totalInsertedRows: number;
  totalUpdatedRows: number;
  totalRows?: number;
  progressPercent?: number;
  errorSummary?: string;
  tables: ISyncRunTable[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ISyncTableAttempt extends mongoose.Document {
  runId: mongoose.Types.ObjectId;
  externalDbId: mongoose.Types.ObjectId;
  companyId: mongoose.Types.ObjectId;
  tableName: string;
  attempt: number;
  status: SyncTableStatus;
  phase?: SyncProcessingPhase;
  processedRows: number;
  insertedRows: number;
  updatedRows: number;
  totalRows?: number;
  startedAt: Date;
  lastUpdatedAt: Date;
  completedAt?: Date;
  errorCode?: string;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SyncRunTableSchema = new Schema<ISyncRunTable>(
  {
    name: { type: String, required: true },
    status: { type: String, required: true, default: 'pending' },
    phase: { type: String },
    processedRows: { type: Number, required: true, default: 0, min: 0 },
    insertedRows: { type: Number, required: true, default: 0, min: 0 },
    updatedRows: { type: Number, required: true, default: 0, min: 0 },
    totalRows: { type: Number, min: 0 },
    progressPercent: { type: Number, min: 0, max: 100 },
    startedAt: { type: Date },
    lastUpdatedAt: { type: Date },
    completedAt: { type: Date },
    errorCode: { type: String, maxlength: 120 },
    errorMessage: { type: String, maxlength: 2000 },
    attempt: { type: Number, required: true, default: 0, min: 0 },
  },
  { _id: false }
);

const SyncRunSchema = new Schema<ISyncRun>(
  {
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true, index: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    trigger: { type: String, required: true },
    status: { type: String, required: true, default: 'pending' },
    startedAt: { type: Date, required: true },
    lastUpdatedAt: { type: Date, required: true },
    completedAt: { type: Date },
    totalTables: { type: Number, required: true, min: 0 },
    completedTableCount: { type: Number, required: true, default: 0, min: 0 },
    failedTableCount: { type: Number, required: true, default: 0, min: 0 },
    totalProcessedRows: { type: Number, required: true, default: 0, min: 0 },
    totalInsertedRows: { type: Number, required: true, default: 0, min: 0 },
    totalUpdatedRows: { type: Number, required: true, default: 0, min: 0 },
    totalRows: { type: Number, min: 0 },
    progressPercent: { type: Number, min: 0, max: 100 },
    errorSummary: { type: String, maxlength: 2000 },
    tables: { type: [SyncRunTableSchema], required: true, default: [] },
  },
  { timestamps: true }
);

SyncRunSchema.index({ companyId: 1, externalDbId: 1, startedAt: -1 });
SyncRunSchema.index({ companyId: 1, status: 1, lastUpdatedAt: -1 });

const SyncTableAttemptSchema = new Schema<ISyncTableAttempt>(
  {
    runId: { type: Schema.Types.ObjectId, ref: 'SyncRun', required: true, index: true },
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true, index: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    tableName: { type: String, required: true },
    attempt: { type: Number, required: true, min: 1 },
    status: { type: String, required: true },
    phase: { type: String },
    processedRows: { type: Number, required: true, default: 0, min: 0 },
    insertedRows: { type: Number, required: true, default: 0, min: 0 },
    updatedRows: { type: Number, required: true, default: 0, min: 0 },
    totalRows: { type: Number, min: 0 },
    startedAt: { type: Date, required: true },
    lastUpdatedAt: { type: Date, required: true },
    completedAt: { type: Date },
    errorCode: { type: String, maxlength: 120 },
    errorMessage: { type: String, maxlength: 2000 },
  },
  { timestamps: true }
);

SyncTableAttemptSchema.index({ runId: 1, tableName: 1, attempt: 1 }, { unique: true });

export const SyncRun =
  (mongoose.models.SyncRun as Model<ISyncRun> | undefined) ??
  mongoose.model<ISyncRun>('SyncRun', SyncRunSchema);

export const SyncTableAttempt =
  (mongoose.models.SyncTableAttempt as Model<ISyncTableAttempt> | undefined) ??
  mongoose.model<ISyncTableAttempt>('SyncTableAttempt', SyncTableAttemptSchema);

export interface ISyncTableRowSnapshot extends mongoose.Document {
  runId: mongoose.Types.ObjectId;
  externalDbId: mongoose.Types.ObjectId;
  companyId: mongoose.Types.ObjectId;
  tableName: string;
  rowKey: string;
  values: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const SyncTableRowSnapshotSchema = new Schema<ISyncTableRowSnapshot>(
  {
    runId: { type: Schema.Types.ObjectId, ref: 'SyncRun', required: true, index: true },
    externalDbId: { type: Schema.Types.ObjectId, ref: 'ExternalDb', required: true, index: true },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    tableName: { type: String, required: true },
    rowKey: { type: String, required: true },
    values: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

SyncTableRowSnapshotSchema.index({ runId: 1, tableName: 1, rowKey: 1 }, { unique: true });

export const SyncTableRowSnapshot =
  (mongoose.models.SyncTableRowSnapshot as Model<ISyncTableRowSnapshot> | undefined) ??
  mongoose.model<ISyncTableRowSnapshot>('SyncTableRowSnapshot', SyncTableRowSnapshotSchema);

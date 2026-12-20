import { Schema, type Connection, type Document, type Model } from 'mongoose';
import { LOG_CATEGORIES, type LogActor, type LogCategory, type LogResourceContext, type LogResult } from '@ikxvxn/databi-sharedtypes';

export interface ILogChange {
  id: string;
  index: number;
  groupId?: string;
  entity?: { type: string; id?: string; label?: string };
  field: string;
  outcome?: 'changed' | 'rejected';
  label?: string;
  before?: unknown;
  after?: unknown;
}

export interface ILogEvent extends Document {
  eventId: string;
  companyId: string;
  occurredAt: Date;
  category: LogCategory;
  actionCode: string;
  result: LogResult;
  actor: LogActor;
  entity?: { type: string; id?: string; label?: string };
  rowTable?: string;
  context?: LogResourceContext;
  bulk: boolean;
  correlationId?: string;
  relatedEventId?: string;
  changeCount: number;
  fields: string[];
  changes: ILogChange[];
  detailsPurgedAt?: Date;
  detailsDeletedAt?: Date;
  traces?: string[];
}

export interface ILogRetention extends Document {
  companyId: string;
  detailDays: number;
  eventMonths: number;
  revision: number;
}

export interface ILogRestorePreview extends Document {
  previewId: string;
  companyId: string;
  actorId: string;
  sourceId: string;
  targetUserId: string;
  operation: 'assign' | 'change' | 'revoke';
  oldRoleKey?: string;
  newRoleKey?: string;
  expectedRoleKey?: string;
  expiresAt: Date;
}

const LogRecordSchema = new Schema(
  {},
  { collection: 'logs', discriminatorKey: 'recordType', timestamps: true, strict: 'throw' }
);
LogRecordSchema.index({ recordType: 1, companyId: 1, occurredAt: -1, _id: -1 });
LogRecordSchema.index({ recordType: 1, companyId: 1, category: 1, occurredAt: -1, _id: -1 });
LogRecordSchema.index({ recordType: 1, companyId: 1, category: 1, actionCode: 1, occurredAt: -1, _id: -1 });
LogRecordSchema.index({ recordType: 1, companyId: 1, occurredAt: 1, eventId: 1 });
LogRecordSchema.index(
  {
    recordType: 1,
    companyId: 1,
    category: 'text',
    actionCode: 'text',
    result: 'text',
    'actor.type': 'text',
    'entity.type': 'text',
    fields: 'text',
  },
  { name: 'company_event_summary_search', default_language: 'none' }
);
LogRecordSchema.index(
  { recordType: 1, eventId: 1 },
  { unique: true, partialFilterExpression: { eventId: { $exists: true } } }
);
LogRecordSchema.index(
  { recordType: 1, companyId: 1 },
  { unique: true, partialFilterExpression: { recordType: 'retention_settings', companyId: { $exists: true } } }
);
LogRecordSchema.index(
  { previewId: 1 },
  { unique: true, partialFilterExpression: { previewId: { $exists: true } } }
);
LogRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
LogRecordSchema.index({ recordType: 1, createdAt: 1, _id: 1 });

const LogChangeSchema = new Schema(
  {
    id: { type: String, required: true, immutable: true },
    index: { type: Number, required: true, immutable: true },
    groupId: { type: String, immutable: true },
    entity: { type: new Schema({ type: String, id: String, label: String }, { _id: false, strict: 'throw' }), immutable: true },
    field: { type: String, required: true, immutable: true },
    outcome: { type: String, enum: ['changed', 'rejected'], immutable: true },
    label: { type: String, immutable: true },
    before: { type: Schema.Types.Mixed, immutable: true },
    after: { type: Schema.Types.Mixed, immutable: true },
  },
  { _id: false, strict: 'throw' }
);

const LogEventSchema = new Schema<ILogEvent>(
  {
    eventId: { type: String, required: true, immutable: true },
    companyId: { type: String, required: true, immutable: true },
    occurredAt: { type: Date, required: true, immutable: true },
    category: { type: String, required: true, enum: LOG_CATEGORIES, immutable: true },
    actionCode: { type: String, required: true, immutable: true },
    result: { type: String, required: true, enum: ['success', 'denied', 'failure', 'conflict'], immutable: true },
    actor: {
      type: new Schema({ type: { type: String, enum: ['user', 'system'], required: true }, id: String, name: String }, { _id: false, strict: 'throw' }),
      required: true,
      immutable: true,
    },
    entity: {
      type: new Schema({ type: String, id: String, label: String }, { _id: false, strict: 'throw' }),
      immutable: true,
    },
    rowTable: { type: String, immutable: true },
    context: {
      type: new Schema({
        dataSource: { type: new Schema({ type: String, id: String, label: String }, { _id: false, strict: 'throw' }) },
        table: String,
        report: { type: new Schema({ type: String, id: String, label: String }, { _id: false, strict: 'throw' }) },
      }, { _id: false, strict: 'throw' }),
      immutable: true,
    },
    bulk: { type: Boolean, default: false, immutable: true },
    correlationId: { type: String, immutable: true },
    relatedEventId: { type: String, immutable: true },
    changeCount: { type: Number, required: true, default: 0, immutable: true },
    fields: { type: [String], default: [], immutable: true },
    changes: { type: [LogChangeSchema], default: [] },
    detailsPurgedAt: { type: Date },
    detailsDeletedAt: { type: Date },
    traces: { type: [String], default: undefined },
  },
  { strict: 'throw' }
);

const LogRetentionSchema = new Schema<ILogRetention>(
  {
    companyId: { type: String, required: true },
    detailDays: { type: Number, required: true, min: 1, max: 365 },
    eventMonths: { type: Number, required: true, min: 1, max: 24 },
    revision: { type: Number, required: true, min: 0 },
  },
  { strict: 'throw' }
);

const LogRestorePreviewSchema = new Schema<ILogRestorePreview>(
  {
    previewId: { type: String, required: true, immutable: true },
    companyId: { type: String, required: true, immutable: true },
    actorId: { type: String, required: true, immutable: true },
    sourceId: { type: String, required: true, immutable: true },
    targetUserId: { type: String, required: true, immutable: true },
    operation: { type: String, enum: ['assign', 'change', 'revoke'], required: true, immutable: true },
    oldRoleKey: { type: String, immutable: true },
    newRoleKey: { type: String, immutable: true },
    expectedRoleKey: { type: String, immutable: true },
    expiresAt: { type: Date, required: true, immutable: true },
  },
  { strict: 'throw' }
);

function modelFor<T extends Document>(
  connection: Connection,
  baseModel: Model<unknown>,
  name: string,
  schema: Schema<T>,
  recordType: string
): Model<T> {
  return (connection.models[name] as Model<T> | undefined) ?? baseModel.discriminator<T>(name, schema, recordType);
}

export function getLogModels(connection: Connection) {
  const baseModel = (connection.models.LogRecord as Model<unknown> | undefined) ??
    connection.model<unknown>('LogRecord', LogRecordSchema, 'logs');

  return {
    LogEvent: modelFor(connection, baseModel, 'LogEvent', LogEventSchema, 'company_event'),
    LogRetention: modelFor(connection, baseModel, 'LogRetention', LogRetentionSchema, 'retention_settings'),
    LogRestorePreview: modelFor(connection, baseModel, 'LogRestorePreview', LogRestorePreviewSchema, 'restore_preview'),
  };
}

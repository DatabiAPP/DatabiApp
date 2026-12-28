import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { waitUntil } from '@vercel/functions';
import mongoose, { type ClientSession } from 'mongoose';
import type {
  LogActor,
  LogCategory,
  LogChange,
  LogResourceContext,
  LogResult,
} from '@ikxvxn/databi-sharedtypes';
import { Company } from '../models/companyModel.js';
import { getLogModels } from '../models/logEventModel.js';
import { getTenantConnection, defaultTenantDbName } from '../utils/tenantConnection.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { logger } from '../utils/logger.js';
import {
  isResourceNameLabel,
  omitPaginationFromReportFilters,
  redactTraceLine,
} from '../utils/logSafety.js';
import { encryptLogName } from '../utils/encryptationUtils.js';

const ALLOWED_FIELDS: Readonly<Record<string, ReadonlySet<string>>> = {
  company_profile: new Set(['name', 'companyType', 'phone', 'idNumber', 'economicActivity', 'geo']),
  company_business: new Set(['business']),
  company_required_parameters: new Set(['parameterNames']),
  company_advanced_settings: new Set([
    'dataSource', 'multiCurrency', 'currencies', 'baseCurrency', 'currencyLinks',
    'consolidatedCustomer', 'enabledItemTypes', 'sourceHomeCurrencies',
  ]),
  sync_run: new Set(['status']),
  data_source_table: new Set(['configuration']),
  data_source: new Set(['name', 'status', 'syncMode', 'automaticSyncMode', 'endpointUrl', 'auth', 'typeOfOrigin', 'homeCurrency']),
  virtual_parameter_value: new Set(['value']),
  virtual_parameter: new Set([
    'name',
    'type',
    'status',
    'populationMethod',
    'syncMethod',
    'categories',
    'discreteCount',
    'defaultValue',
    'expression',
    'category',
  ]),
  report_template: new Set(['name', 'module', 'reportKey', 'filterCount', 'externalDbId']),
  report: new Set(['filters', 'visibleColumns']),
  report_snapshot: new Set(['filters', 'visibleColumns']),
  company_membership: new Set(['roleKey']),
  managed_user: new Set(['name', 'email']),
  company_role: new Set(['name', 'grant']),
  authorization_policy: new Set(['grant', 'sourceRevision']),
  retention_settings: new Set(['detailDays', 'eventMonths']),
};
const SENSITIVE_KEY =
  /password|hash|secret|token|credential|cookie|authorization|endpoint|url|stack|trace|body/i;
const MAX_VALUE_LENGTH = 500;
const MAX_CHANGES = 2000;

const DEFAULT_ENTITY_TYPE_BY_CATEGORY: Readonly<Record<LogCategory, string>> = {
  parameters: 'virtual_parameter',
  data_sources: 'data_source',
  companies: 'company_profile',
  users: 'managed_user',
  roles: 'authorization_policy',
  reports: 'report',
  data: 'data_record',
  advanced_activity: 'report',
  activity_records: 'log',
};

const ENTITY_TYPE_BY_ACTION_PREFIX = [
  ['data_source.sync.', 'sync_run'],
  ['report.export.', 'report'],
  ['report.query.', 'report'],
  ['report_snapshot.', 'report_snapshot'],
  ['report_template.', 'report_template'],
  ['virtual_parameter.', 'virtual_parameter'],
  ['data_source.', 'data_source'],
  ['company_membership.', 'company_membership'],
  ['company_business.', 'company_business'],
  ['company_required_parameters.', 'company_required_parameters'],
  ['company_advanced_settings.', 'company_advanced_settings'],
  ['managed_user.', 'managed_user'],
  ['company.', 'company_profile'],
  ['company_role.', 'company_role'],
  ['authorization.policy.', 'authorization_policy'],
  ['logs.retention.', 'retention_settings'],
    ['logs.', 'log'],
    ['data_record.', 'data_record'],
    ['auth.', 'managed_user'],
  ['retention.', 'retention_settings'],
] as const;

export function isAllowedLogField(field: string) {
  return Object.values(ALLOWED_FIELDS).some(fields => fields.has(field));
}

export function getAllowedLogEntityTypes(): string[] {
  return Object.keys(ALLOWED_FIELDS);
}

export function getLogEntityType(category: LogCategory, actionCode: string) {
  return ENTITY_TYPE_BY_ACTION_PREFIX.find(([prefix]) => actionCode.startsWith(prefix))?.[1]
    ?? DEFAULT_ENTITY_TYPE_BY_CATEGORY[category];
}

export interface CompanyLogInput {
  eventId?: string;
  companyId: string;
  dataDbName?: string;
  occurredAt?: Date;
  category: LogCategory;
  actionCode: string;
  result: LogResult;
  actor: LogActor;
  entity?: { type: string; id?: string; label?: string };
  rowTable?: string;
  context?: LogResourceContext;
  bulk?: boolean;
  logWithoutChanges?: boolean;
  correlationId?: string;
  relatedEventId?: string;
  changes?: readonly (LogChange & { groupId?: string })[];
  traces?: readonly string[];
}

type SanitizedCompanyLogInput = Omit<
  CompanyLogInput,
  'eventId' | 'occurredAt' | 'changes' | 'traces'
> & {
  eventId: string;
  occurredAt: Date;
  changes: Array<LogChange & { groupId?: string }>;
  traces?: string[];
};

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return redactTraceLine(value).slice(0, MAX_VALUE_LENGTH);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 100).map(item => sanitizeValue(item, depth + 1));
  if (!value || typeof value !== 'object' || depth >= 3) return undefined;

  const safe: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) continue;
    const cleaned = sanitizeValue(nested, depth + 1);
    if (cleaned !== undefined) safe[key] = cleaned;
  }
  return safe;
}

function sanitizeReportAuditValue(value: unknown, depth = 0, nodeCount = { value: 0 }): unknown {
  nodeCount.value += 1;
  if (nodeCount.value > 10_000 || depth > 6) {
    throw new TypeError('Report audit values exceed the supported JSON limits');
  }
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Report audit numbers must be finite');
    return value;
  }
  if (typeof value === 'string') return redactTraceLine(value);
  if (Array.isArray(value)) {
    return value.map(item => sanitizeReportAuditValue(item, depth + 1, nodeCount));
  }
  if (!value || typeof value !== 'object') {
    throw new TypeError('Report audit values must be JSON-safe');
  }

  const safe: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) continue;
    safe[key] = sanitizeReportAuditValue(nested, depth + 1, nodeCount);
  }
  return safe;
}

function safeText(value: string | undefined, maxLength: number) {
  return value === undefined ? undefined : redactTraceLine(value).slice(0, maxLength);
}

function safeEncryptedName(value: string | undefined, maxLength: number) {
  const safe = safeText(value, maxLength);
  return safe ? encryptLogName(safe) : undefined;
}

function safeEncryptedReportValue(value: unknown) {
  const safe = sanitizeReportAuditValue(value);
  const serialized = JSON.stringify(safe);
  if (serialized === undefined) throw new TypeError('Report audit values must be serializable');
  return encryptLogName(serialized);
}

function resourceNameFromChanges(changes: readonly LogChange[] | undefined, entityType?: string) {
  if (entityType === 'data_record' || entityType === 'virtual_parameter_value') {
    const rowLabels = [...new Set(changes?.flatMap(change => change.entity?.label ? [change.entity.label] : []) ?? [])];
    if (rowLabels.length === 1) return rowLabels[0];
  }
  const nameChange = changes?.find(change =>
    change.field === 'name' || (change.field === 'value' && isResourceNameLabel(change.label))
  );
  const value = nameChange && 'after' in nameChange ? nameChange.after : nameChange?.before;
  return typeof value === 'string' ? value : undefined;
}

function hasLogChange(change: LogChange): boolean {
  if (change.outcome === 'rejected') return true;
  const hasBefore = 'before' in change;
  const hasAfter = 'after' in change;
  return hasBefore !== hasAfter || (hasBefore && !isDeepStrictEqual(change.before, change.after));
}

function sanitizeCompanyLogInput(input: CompanyLogInput): SanitizedCompanyLogInput {
  const eventId = input.eventId ?? randomUUID();
  const entity = input.entity ?? { type: getLogEntityType(input.category, input.actionCode) };
  const allowedFields = ALLOWED_FIELDS[entity.type];
  const entityLabel = entity.label ??
    (input.bulk ? undefined : resourceNameFromChanges(input.changes, entity.type));
  const encryptDataRecordId =
    input.category === 'advanced_activity' &&
    input.actionCode === 'data_record.detail_viewed' &&
    entity.type === 'data_record';
  const isEncryptedReportField = (change: LogChange) =>
    ['report', 'report_snapshot'].includes(change.entity?.type ?? entity.type) &&
    (change.field === 'filters' || change.field === 'visibleColumns');
  const changes = (input.changes ?? [])
    .slice(0, MAX_CHANGES)
    .filter(change =>
      (change.entity?.type ? ALLOWED_FIELDS[change.entity.type] : allowedFields)?.has(change.field)
    )
    .map(change =>
      change.field !== 'filters'
        ? change
        : {
            ...change,
            ...('before' in change ? { before: omitPaginationFromReportFilters(change.before) } : {}),
            ...('after' in change ? { after: omitPaginationFromReportFilters(change.after) } : {}),
          }
    )
    .filter(hasLogChange)
    .map(change => ((change.entity?.type ?? entity.type) === 'company_profile' &&
      ['phone', 'idNumber', 'geo', 'economicActivity'].includes(change.field)) ||
      ((change.entity?.type ?? entity.type) === 'company_advanced_settings' &&
      change.field === 'sourceHomeCurrencies') ||
      ((change.entity?.type ?? entity.type) === 'data_source' &&
      ['endpointUrl', 'auth'].includes(change.field)) ? {
        id: change.field,
        field: change.field,
        after: true,
      } : ({
      id: change.id.slice(0, 160),
      ...(change.groupId ? { groupId: safeEncryptedName(change.groupId, 500) } : {}),
      ...(change.entity?.type
        ? {
            entity: {
              type: change.entity.type,
              ...(change.entity.id ? { id: change.entity.id.slice(0, 160) } : {}),
              ...(change.entity.label ? { label: safeEncryptedName(change.entity.label, 160) } : {}),
            },
          }
        : {}),
      field: change.field,
      ...(change.outcome ? { outcome: change.outcome } : {}),
      ...(change.label ? {
        label: (change.entity?.type ?? entity.type) === 'virtual_parameter_value' && change.field === 'value'
          ? safeEncryptedName(change.label, 160)
          : safeText(change.label, 160),
      } : {}),
      ...('before' in change ? { before: isEncryptedReportField(change)
        ? safeEncryptedReportValue(change.before)
        : (change.field === 'name' ||
          (change.field === 'value' && isResourceNameLabel(change.label))) && typeof change.before === 'string'
          ? safeEncryptedName(change.before, MAX_VALUE_LENGTH)
          : sanitizeValue(change.before) } : {}),
      ...('after' in change ? { after: isEncryptedReportField(change)
        ? safeEncryptedReportValue(change.after)
        : (change.field === 'name' ||
          (change.field === 'value' && isResourceNameLabel(change.label))) && typeof change.after === 'string'
          ? safeEncryptedName(change.after, MAX_VALUE_LENGTH)
          : sanitizeValue(change.after) } : {}),
    }));
  return {
    eventId,
    companyId: input.companyId,
    ...(input.dataDbName ? { dataDbName: input.dataDbName } : {}),
    occurredAt: input.occurredAt ?? new Date(),
    category: input.category,
    actionCode: input.actionCode.slice(0, 100),
    result: input.result,
    actor:
      input.actor.type === 'system'
        ? { type: 'system' }
        : { type: 'user', ...(input.actor.id ? { id: input.actor.id.slice(0, 100) } : {}) },
    entity: {
      type: entity.type.slice(0, 80),
      ...(entity.id
        ? { id: encryptDataRecordId && input.rowTable
            ? encryptLogName(`row:${entity.id}`)
            : encryptDataRecordId ? safeEncryptedName(entity.id, 500) : entity.id.slice(0, 160) }
        : {}),
      ...(entityLabel ? { label: safeEncryptedName(entityLabel, 160) } : {}),
    },
    ...(encryptDataRecordId && input.rowTable
      ? { rowTable: encryptLogName(`table:${input.rowTable}`) }
      : {}),
    ...(input.context
      ? {
          context: {
            ...(input.context.dataSource
              ? {
                  dataSource: {
                    type: input.context.dataSource.type.slice(0, 80),
                    ...(input.context.dataSource.id
                      ? { id: input.context.dataSource.id.slice(0, 160) }
                      : {}),
                    ...(input.context.dataSource.label
                      ? { label: safeEncryptedName(input.context.dataSource.label, 160) }
                      : {}),
                  },
                }
              : {}),
            ...(input.context.table ? { table: safeEncryptedName(input.context.table, 160) } : {}),
            ...(input.context.report ? {
              report: {
                type: input.context.report.type.slice(0, 80),
                ...(input.context.report.id ? { id: input.context.report.id.slice(0, 160) } : {}),
                ...(input.context.report.label ? { label: safeEncryptedName(input.context.report.label, 160) } : {}),
              },
            } : {}),
          },
        }
      : {}),
    ...(input.bulk ? { bulk: true } : {}),
    ...(input.correlationId ? { correlationId: input.correlationId.slice(0, 100) } : {}),
    ...(input.relatedEventId ? { relatedEventId: input.relatedEventId.slice(0, 100) } : {}),
    changes,
    ...(input.traces?.length ? { traces: input.traces.slice(0, 20).map(redactTraceLine) } : {}),
  };
}

async function tenantModels(companyId: string, dataDbName?: string) {
  const company = dataDbName
    ? null
    : await Company.findById(companyId).select('dataDbName').lean().exec();
  assertOrThrow(dataDbName || company, 404, getServerTexts().ERR_COMPANY_NOT_FOUND);
  const connection = getTenantConnection(
    dataDbName || company?.dataDbName || defaultTenantDbName(companyId)
  );
  return { connection, models: getLogModels(connection) };
}

async function persistCompanyLog(input: CompanyLogInput, session: ClientSession) {
  const safeInput = sanitizeCompanyLogInput(input);
  const { eventId } = safeInput;
  const { models } = await tenantModels(safeInput.companyId, safeInput.dataDbName);
  if (await models.LogEvent.exists({ eventId }).session(session)) return eventId;

  const changes = safeInput.changes.map((change, index) => ({
    index,
    id: change.id,
    ...(change.groupId ? { groupId: change.groupId } : {}),
    ...(change.entity ? { entity: change.entity } : {}),
    field: change.field,
    ...(change.outcome ? { outcome: change.outcome } : {}),
    ...(change.label ? { label: change.label } : {}),
    ...('before' in change ? { before: change.before } : {}),
    ...('after' in change ? { after: change.after } : {}),
  }));
  const fields = [...new Set(changes.map(change => change.field))];
  await models.LogEvent.create(
    [
      {
        eventId,
        companyId: safeInput.companyId,
        occurredAt: safeInput.occurredAt,
        category: safeInput.category,
        actionCode: safeInput.actionCode,
        result: safeInput.result,
        actor: safeInput.actor,
        ...(safeInput.entity ? { entity: safeInput.entity } : {}),
        ...(safeInput.rowTable ? { rowTable: safeInput.rowTable } : {}),
        ...(safeInput.context ? { context: safeInput.context } : {}),
        bulk: safeInput.bulk === true,
        ...(safeInput.correlationId ? { correlationId: safeInput.correlationId } : {}),
        ...(safeInput.relatedEventId ? { relatedEventId: safeInput.relatedEventId } : {}),
        changeCount: changes.length,
        fields,
        changes,
        ...(safeInput.traces?.length ? { traces: safeInput.traces } : {}),
      },
    ],
    { session }
  );
  return eventId;
}

export async function withCompanyLog<T>(
  input: CompanyLogInput & { category: 'data' },
  mutate: (session: ClientSession) => Promise<T>,
  getChanges?: (result: NoInfer<T>) => readonly LogChange[],
  resolveOverrides?: (result: NoInfer<T>) => Partial<Pick<CompanyLogInput, 'entity'>>
): Promise<{ eventId: string; result: T }> {
  const eventId = input.eventId ?? randomUUID();
  const { connection, models } = await tenantModels(input.companyId, input.dataDbName);
  await models.LogEvent.init();
  const session = await connection.startSession();
  let result!: T;
  try {
    await session.withTransaction(async () => {
      result = await mutate(session);
      const changes = getChanges ? getChanges(result) : input.changes;
      const overrides = resolveOverrides ? resolveOverrides(result) : undefined;
      // Redaction can remove every delta from a real mutation.
      if (input.logWithoutChanges || changes === undefined || changes.some(hasLogChange)) {
        await persistCompanyLog({ ...input, ...overrides, eventId, changes }, session);
      }
    });
  } finally {
    await session.endSession();
  }
  return { eventId, result };
}

export async function recordCompanyLog(input: CompanyLogInput): Promise<string> {
  const { connection, models } = await tenantModels(input.companyId, input.dataDbName);
  await models.LogEvent.init();
  const session = await connection.startSession();
  const eventId = input.eventId ?? randomUUID();
  try {
    await session.withTransaction(() => persistCompanyLog({ ...input, eventId }, session));
  } finally {
    await session.endSession();
  }
  return eventId;
}

export async function recordCommittedCompanyLog(input: CompanyLogInput): Promise<void> {
  try {
    await recordCompanyLog(input);
  } catch (error: unknown) {
    logger.error({
      event: 'company_log.committed_write_failed',
      companyId: input.companyId,
      actionCode: input.actionCode,
      correlationId: input.correlationId,
      code: (error as { code?: string })?.code,
    });
  }
}

export async function withCompanyLogAfterCommit<T>(
  input: CompanyLogInput | ((result: NoInfer<T>) => CompanyLogInput | null),
  mutate: (session: ClientSession) => Promise<T>
): Promise<T> {
  const result = await runWithCompanyLogs(mutate);
  const event = typeof input === 'function' ? input(result) : input;
  if (event) await recordCommittedCompanyLog(event);
  return result;
}

export function companyAssignmentLog(input: {
  companyId: string;
  actorId: string;
  targetUserId: string;
  targetUserLabel?: string;
  action: 'assign' | 'change' | 'revoke';
  oldRoleKey?: string;
  newRoleKey?: string;
  relatedEventId?: string;
  dataDbName?: string;
}): CompanyLogInput {
  return {
    ...(input.relatedEventId ? { eventId: `restore:${input.relatedEventId}` } : {}),
    companyId: input.companyId,
    dataDbName: input.dataDbName,
    category: 'users',
    actionCode: input.relatedEventId ? 'company_membership.restored' : `company_membership.${input.action}`,
    result: 'success',
    actor: { type: 'user', id: input.actorId },
    entity: {
      type: 'company_membership',
      id: input.targetUserId,
      ...(input.targetUserLabel ? { label: input.targetUserLabel } : {}),
    },
    relatedEventId: input.relatedEventId,
    changes: [{
      id: 'roleKey',
      field: 'roleKey',
      ...(input.oldRoleKey !== undefined ? { before: input.oldRoleKey } : {}),
      ...(input.newRoleKey !== undefined ? { after: input.newRoleKey } : {}),
    }],
  };
}

export type AddCompanyLog = (event: CompanyLogInput) => void;

export async function runWithCompanyLogs<T>(
  mutate: (session: ClientSession, addEvent: AddCompanyLog) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  const committed = await session.withTransaction(async () => {
    // Each transaction attempt owns its events; a retry discards the previous attempt's events.
    const events: CompanyLogInput[] = [];
    const result = await mutate(session, event => { events.push(event); });
    return { events, result };
  }).finally(() => session.endSession());
  for (const event of committed.events) await recordCommittedCompanyLog(event);
  return committed.result;
}

export function recordCompanyLogWithLowLatency(input: CompanyLogInput): void {
  const write = () =>
    recordCompanyLog(input).catch((error: unknown) => {
      logger.warn({
        event: 'company_log.deferred_write_failed',
        companyId: input.companyId,
        actionCode: input.actionCode,
        code: (error as { code?: string })?.code,
      });
    });
  if (process.env.VERCEL) {
    waitUntil(write());
  } else {
    setImmediate(() => void write());
  }
}

export function getCompanyLogModels(companyId: string) {
  return tenantModels(companyId);
}

export function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

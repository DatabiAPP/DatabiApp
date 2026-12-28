import { getTableAliasEntry, getTableAliasesForOrigin } from '@ikxvxn/databi-sharedtypes';
import { Types } from 'mongoose';
import type {
  LogCategory,
  LogChange,
  LogChangePage,
  LogChangeRow,
  LogDetailResponse,
  LogEntityReference,
  LogListItem,
  LogListQuery,
  LogListResponse,
  LogResourceContext,
  LogRetentionSettings,
  LogRetentionUpdate,
  LogRestorePreview,
  LogRestoreRequest,
  LogRestoreResult,
  LogRestoreMode,
  LogViewedRow,
} from '@ikxvxn/databi-sharedtypes';
import type { ILogEvent } from '../models/logEventModel.js';
import { AuthorizationAssignment } from '../models/authorizationModels.js';
import { companyAuthorizationFacade } from './companyAuthorizationFacade.js';
import {
  assignCompanyUsers,
  removeCompanyAssignment,
  rolesForOrganization,
  setCompanyAssignment,
} from './authorizationService.js';
import { randomUUID } from 'node:crypto';
import { User } from '../models/userModel.js';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { ReportTemplate } from '../models/reportTemplateModel.js';
import { ReportSnapshot } from '../models/reportSnapshotModel.js';
import { AuthorizationRole } from '../models/authorizationModels.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { decryptLogName } from '../utils/encryptationUtils.js';
import { getAliasForColumnName } from '../utils/fileUtils.js';
import {
  isResourceNameLabel,
  omitPaginationFromReportFilters,
  redactTraceLine,
} from '../utils/logSafety.js';
import { resolveOriginKey } from '../utils/modelUtils.js';
import { getTableData, getTableSchema } from './tableDataService.js';
import { getExternalDbOrThrow } from './externalDbService.js';
import {
  executeItemReferenceAggregate,
  getItemReferenceReadStages,
  getItemTypeReadFilter,
} from './itemTypeReadService.js';
import { resolveTenantModel } from './virtualParamService.js';
import {
  addDays,
  addMonths,
  getLogEntityType,
  isAllowedLogField,
  getCompanyLogModels,
  recordCommittedCompanyLog,
} from './logService.js';

const DEFAULT_RETENTION = { detailDays: 30, eventMonths: 6, revision: 0 };
const BULK_CHANGE_PAGE_SIZE = 25;
type LogListResponseWithDetails = LogListResponse & {
  details?: Record<string, LogDetailResponse>;
};

function canReadEventDetails(
  category: LogCategory,
  canReadChanges: boolean,
  canReadAdvancedActivity: boolean
) {
  return category === 'advanced_activity' ? canReadAdvancedActivity : canReadChanges;
}

function canReadEventResourceNames(
  category: LogCategory,
  canReadResourceNames: boolean,
  canReadAdvancedActivity: boolean
) {
  return category === 'advanced_activity' ? canReadAdvancedActivity : canReadResourceNames;
}

function isMultiRowParameterValueUpdate(
  event: Pick<ILogEvent, 'actionCode' | 'bulk' | 'changes' | 'entity'>
): boolean {
  if (event.bulk === true) return false;
  if (event.entity?.type === 'data_record') return false;
  if (
    event.actionCode !== 'data_record.updated' &&
    event.actionCode !== 'virtual_parameter.values_updated'
  ) {
    return false;
  }
  const changes = event.changes ?? [];
  if (changes.length < 2) return false;
  if (!changes.every(change => change.entity?.type === 'virtual_parameter_value')) return false;
  const distinctRowIds = new Set(changes.map(change => change.id).filter(Boolean));
  return distinctRowIds.size > 1;
}

async function resolveMissingMultiRowLabels(
  events: readonly ILogEvent[],
  companyId: string,
  lang?: string
): Promise<Map<string, Map<string, string>>> {
  const result = new Map<string, Map<string, string>>();
  const candidates = events.filter(event => {
    if (!isMultiRowParameterValueUpdate(event)) return false;
    const sourceId = event.context?.dataSource?.id;
    const encryptedTable = event.context?.table;
    if (!sourceId || !encryptedTable || !Types.ObjectId.isValid(sourceId)) return false;
    return (event.changes ?? []).some(change => !change.entity?.label && Boolean(change.id));
  });
  if (!candidates.length) return result;
  const sourceIds = [...new Set(candidates.map(event => event.context!.dataSource!.id!))];
  const sources = await ExternalDb.find({ _id: { $in: sourceIds }, companyId })
    .select('_id companyId typeOfOrigin tables')
    .lean<ViewedRowDescriptor['source'][]>()
    .exec();
  const sourcesById = new Map(sources.map(source => [String(source._id), source]));
  type Group = {
    sourceId: string;
    source: ViewedRowDescriptor['source'];
    tableName: string;
    keyName: string;
    nameField: string;
    entries: Array<{ eventId: string; changeId: string; rowKey: string }>;
  };
  const groups = new Map<string, Group>();
  for (const event of candidates) {
    const sourceId = event.context!.dataSource!.id!;
    const source = sourcesById.get(sourceId);
    if (!source) continue;
    const origin = resolveOriginKey(String(source.typeOfOrigin));
    const displayTable = tryDecryptLogName(event.context!.table!);
    if (!displayTable) continue;
    const matches = (source.tables ?? []).filter(table =>
      table.name === displayTable ||
      (getTableAliasEntry(origin, table.name, lang)?.alias ?? table.name) === displayTable
    );
    if (matches.length !== 1) continue;
    const table = matches[0];
    const key = table.params?.find(param => param.isKey);
    const aliasEntry = getTableAliasEntry(origin, table.name, lang);
    const nameField = table.params?.find(param => {
      if (param.isKey) return false;
      const configuredLabel = aliasEntry?.fields?.[param.name] ?? aliasEntry?.paramAliases?.[param.name];
      return isResourceNameLabel(configuredLabel ?? param.name);
    })?.name;
    if (!key || !nameField) continue;
    const groupKey = `${sourceId}::${table.name}`;
    const group = groups.get(groupKey) ?? {
      sourceId,
      source,
      tableName: table.name,
      keyName: key.name,
      nameField,
      entries: [],
    };
    for (const change of event.changes ?? []) {
      if (change.entity?.label || !change.id) continue;
      group.entries.push({ eventId: String(event.eventId), changeId: change.id, rowKey: change.id });
    }
    if (group.entries.length) groups.set(groupKey, group);
  }
  await Promise.all([...groups.values()].map(async group => {
    try {
      const { dataModel } = await resolveTenantModel(group.sourceId, group.tableName, lang);
      const itemFilter = await getItemTypeReadFilter(group.source, group.tableName);
      const keyValues: unknown[] = [];
      for (const entry of group.entries) {
        keyValues.push(entry.rowKey);
        if (entry.rowKey.trim() !== '') {
          const numeric = Number(entry.rowKey);
          if (Number.isFinite(numeric)) keyValues.push(numeric);
        }
      }
      const keyMatch = { [group.keyName]: { $in: [...new Set(keyValues)] } };
      const matchFilter = Object.keys(itemFilter).length
        ? { $and: [keyMatch, itemFilter] }
        : keyMatch;
      const docs = await dataModel
        .find(matchFilter)
        .select({ [group.keyName]: 1, [group.nameField]: 1 })
        .lean<Record<string, unknown>[]>()
        .exec();
      const labelsByKey = new Map<string, string>();
      for (const doc of docs) {
        const rawKey = doc[group.keyName];
        const rawName = doc[group.nameField];
        if (rawKey !== undefined && rawKey !== null && typeof rawName === 'string' && rawName.trim()) {
          labelsByKey.set(String(rawKey), rawName.trim());
        }
      }
      for (const entry of group.entries) {
        const label = labelsByKey.get(entry.rowKey);
        if (!label) continue;
        const eventMap = result.get(entry.eventId) ?? new Map<string, string>();
        eventMap.set(entry.changeId, label);
        result.set(entry.eventId, eventMap);
      }
    } catch {
      // Fail safe: keep generic row labels on transient read errors without exposing IDs.
    }
  }));
  return result;
}

function applyResolvedMultiRowLabels(
  rows: readonly LogChangeRow[],
  rawChanges: readonly ILogEvent['changes'][number][],
  eventRowLabels: ReadonlyMap<string, string> | undefined,
  startOffset = 0
): LogChangeRow[] {
  if (!eventRowLabels?.size) return [...rows];
  let offset = startOffset;
  return rows.map(row => {
    const rawFirstChange = rawChanges[offset];
    offset += row.changes.length;
    const resolvedRowLabel = rawFirstChange?.id
      ? eventRowLabels.get(rawFirstChange.id)
      : undefined;
    if (
      resolvedRowLabel &&
      (!row.entity?.label || row.entity.isGenericLabel || row.entity.type === 'virtual_parameter_value')
    ) {
      return { ...row, entity: { type: 'data_record' as const, label: resolvedRowLabel } };
    }
    return row;
  });
}

function buildLogChangeRows(
  eventId: string,
  changes: readonly ILogEvent['changes'][number][],
  fallbackEntity?: LogEntityReference
): LogChangeRow[] {
  const groups = new Map<string, ILogEvent['changes'][number][]>();
  changes.forEach((change, index) => {
    const key = change.groupId ? decryptLogName(change.groupId) : `change:${index}`;
    const group = groups.get(key);
    if (group) group.push(change);
    else groups.set(key, [change]);
  });
  return [...groups.values()].map((group, index) => {
    const rowChanges = group.map(change => ({
      id: `${eventId}:${change.index}`,
      entity: change.entity ?? fallbackEntity,
      field: change.field,
      ...(change.outcome ? { outcome: change.outcome } : {}),
      ...(change.label ? { label: change.label } : {}),
      ...('before' in change ? { before: change.before } : {}),
      ...('after' in change ? { after: change.after } : {}),
    }));
    return {
      id: `row:${index}`,
      entity: rowChanges[0]?.entity ?? fallbackEntity,
      changes: rowChanges,
    };
  });
}

async function projectLogChangeRows(
  rows: readonly LogChangeRow[],
  canReadResourceNames: boolean,
  lang?: string,
  columnLabelFor?: (change: ILogEvent['changes'][number]) => string | undefined,
  companyId?: string
): Promise<LogChangeRow[]> {
  const changes = rows.flatMap(row => row.changes);
  const [values, changeReferences, rowReferences] = await Promise.all([
    projectResourceValues(changes, canReadResourceNames, lang, undefined, companyId),
    projectNamedReferences([], changes.map(change => change.entity), canReadResourceNames, lang),
    projectNamedReferences([], rows.map(row => row.entity), canReadResourceNames, lang),
  ]);
  let offset = 0;
  return rows.map((row, rowIndex) => {
    const start = offset;
    offset += row.changes.length;
    return {
      ...row,
      ...(rowReferences.references[rowIndex] ? { entity: rowReferences.references[rowIndex] } : {}),
      changes: values.slice(start, offset).map((change, index) => ({
        ...change,
        ...(columnLabelFor?.(row.changes[index] as ILogEvent['changes'][number])
          ? { label: columnLabelFor(row.changes[index] as ILogEvent['changes'][number]) }
          : {}),
        ...(changeReferences.references[start + index]
          ? { entity: changeReferences.references[start + index] }
          : {}),
      })),
    };
  });
}

function getLogChangeColumn(change: ILogEvent['changes'][number]) {
  return change.entity?.type === 'virtual_parameter_value' && change.field === 'value' && change.label
    ? decryptLogName(change.label)
    : change.label ?? change.field;
}

function getProjectedLogChangeColumn(
  change: ILogEvent['changes'][number],
  canReadResourceNames: boolean,
  lang?: string
) {
  const field = getLogChangeColumn(change);
  if (canReadResourceNames) return field;
  if (change.field === 'name' || (change.field === 'value' && isResourceNameLabel(field))) {
    return getServerTexts(lang).LOG_GENERIC_FIELD;
  }
  return isAllowedLogField(change.field) ? field : getServerTexts(lang).LOG_GENERIC_FIELD;
}

function getBulkColumnIdentity(change: Pick<ILogEvent['changes'][number], 'field' | 'label' | 'entity'>) {
  return JSON.stringify([change.field, getLogChangeColumn(change as ILogEvent['changes'][number])]);
}

function getBulkChangeColumnProjection(
  changes: readonly ILogEvent['changes'][number][],
  canReadResourceNames: boolean,
  lang?: string
) {
  const labelsByIdentity = new Map<string, string>();
  const usedLabels = new Set<string>();
  const columns: string[] = [];

  for (const change of changes) {
    const identity = getBulkColumnIdentity(change);
    if (labelsByIdentity.has(identity)) continue;

    const projectedLabel = getProjectedLogChangeColumn(change, canReadResourceNames, lang);
    let label = projectedLabel;
    let suffix = 2;
    while (usedLabels.has(label)) {
      label = `${projectedLabel} ${suffix}`;
      suffix += 1;
    }
    labelsByIdentity.set(identity, label);
    usedLabels.add(label);
    columns.push(label);
  }

  return {
    columns,
    labelFor(change: Pick<ILogEvent['changes'][number], 'field' | 'label' | 'entity'>) {
      return labelsByIdentity.get(getBulkColumnIdentity(change));
    },
  };
}

function isUserReference(reference: LogEntityReference) {
  return reference.type === 'company_membership' || reference.type === 'managed_user';
}

type ParameterLocalizationContext = {
  typeOfOrigin?: string;
  tableName: string;
};

function resolveTableAliasEntry(
  typeOfOrigin: string | undefined,
  tableName: string,
  lang?: string
) {
  const origin = resolveOriginKey(typeOfOrigin);
  if (origin === undefined) return undefined;
  const tableAliases = getTableAliasesForOrigin(origin, lang);
  const normalizedTableName = tableName.trim().toLowerCase();
  return getTableAliasEntry(origin, tableName, lang) ??
    Object.entries(tableAliases ?? {}).find(([name, entry]) =>
      name.trim().toLowerCase() === normalizedTableName ||
      entry.alias.trim().toLowerCase() === normalizedTableName
    )?.[1];
}

function getLocalizedTableName(
  tableName: string,
  typeOfOrigin: string | undefined,
  lang?: string
) {
  return resolveTableAliasEntry(typeOfOrigin, tableName, lang)?.alias ?? tableName;
}

function getLocalizedParameterName(
  name: string,
  typeOfOrigin: string | undefined,
  tableName: string,
  lang?: string
) {
  const tableEntry = resolveTableAliasEntry(typeOfOrigin, tableName, lang);
  const aliases = tableEntry?.paramAliases;
  const exactAlias = getAliasForColumnName(aliases, name);
  return exactAlias !== name
    ? exactAlias
    : Object.entries(aliases ?? {}).find(([key]) => key.trim().toLowerCase() === name.trim().toLowerCase())?.[1] ?? name;
}

function getLocalizedLogicalExpression(
  expression: string,
  typeOfOrigin: string | undefined,
  tableName: string,
  lang?: string
) {
  const tableEntry = resolveTableAliasEntry(typeOfOrigin, tableName, lang);
  if (!tableEntry) return expression;
  return expression.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, token => {
    const fieldAlias = getAliasForColumnName(tableEntry.fields, token);
    if (fieldAlias !== token) return fieldAlias;
    return getLocalizedParameterName(token, typeOfOrigin, tableName, lang);
  });
}

async function projectNamedReferences(
  items: LogListItem[],
  references: Array<LogEntityReference | undefined>,
  canReadResourceNames: boolean,
  lang?: string
) {
  const text = getServerTexts(lang);
  const idsFor = (types: readonly string[]) => [...new Set(references.flatMap(reference =>
    reference && types.includes(reference.type) && reference.id && Types.ObjectId.isValid(reference.id)
      ? [reference.id]
      : []
  ))];
  const parameterIds = canReadResourceNames ? idsFor(['virtual_parameter', 'virtual_parameter_value']) : [];
  const userIds = canReadResourceNames ? [...new Set([
    ...items.flatMap(item => item.actor.type === 'user' && item.actor.id ? [item.actor.id] : []),
    ...idsFor(['company_membership', 'managed_user']),
  ].filter(Types.ObjectId.isValid))] : [];
  const companyIds = canReadResourceNames ? idsFor(['company_profile']) : [];
  const templateIds = canReadResourceNames ? idsFor(['report_template']) : [];
  const snapshotIds = canReadResourceNames ? idsFor(['report_snapshot']) : [];
  const [users, companies, parameters, templates, snapshots] = canReadResourceNames
    ? await Promise.all([
        userIds.length ? User.find({ _id: { $in: userIds } }).select('_id name').lean().exec() : [],
        companyIds.length ? Company.find({ _id: { $in: companyIds } }).select('_id name').lean().exec() : [],
        parameterIds.length ? VirtualParamModel.find({ _id: { $in: parameterIds } }).select('_id name externalDbId tableName').lean().exec() : [],
        templateIds.length ? ReportTemplate.find({ _id: { $in: templateIds } }).select('_id name').lean().exec() : [],
        snapshotIds.length ? ReportSnapshot.find({ _id: { $in: snapshotIds } }).select('_id reportName').lean().exec() : [],
      ])
    : [[], [], [], [], []];
  const dataSourceIds = canReadResourceNames ? [...new Set([
    ...idsFor(['data_source']),
    ...items.flatMap(item => item.context?.dataSource?.id ? [item.context.dataSource.id] : []),
    ...parameters.map(parameter => String(parameter.externalDbId)),
  ].filter(Types.ObjectId.isValid))] : [];
  const dataSources = dataSourceIds.length
    ? await ExternalDb.find({ _id: { $in: dataSourceIds } }).select('_id name typeOfOrigin').lean().exec()
    : [];
  const parametersById = new Map(parameters.map(parameter => [String(parameter._id), parameter]));
  const sourcesById = new Map(dataSources.map(source => [String(source._id), source]));
  const parameterContextsById = new Map(items.flatMap(item =>
    item.entity?.type === 'virtual_parameter' && item.entity.id && item.context
      ? [[item.entity.id, item.context] as const]
      : []
  ));
  const namesByType = new Map<string, string>();
  for (const user of users) namesByType.set(`user:${String(user._id)}`, user.name);
  for (const company of companies) namesByType.set(`company_profile:${String(company._id)}`, company.name);
  for (const source of dataSources) namesByType.set(`data_source:${String(source._id)}`, source.name);
  for (const parameter of parameters) {
    const source = sourcesById.get(String(parameter.externalDbId));
    namesByType.set(
      `virtual_parameter:${String(parameter._id)}`,
      getLocalizedParameterName(parameter.name, source?.typeOfOrigin, parameter.tableName, lang)
    );
  }
  for (const template of templates) namesByType.set(`report_template:${String(template._id)}`, template.name);
  for (const snapshot of snapshots) namesByType.set(`report_snapshot:${String(snapshot._id)}`, snapshot.reportName);
  const names = new Map(userIds.map(id => [id, namesByType.get(`user:${id}`) ?? '']));
  const projectReference = (
    reference: LogEntityReference,
    fallbackContext?: LogResourceContext
  ): LogEntityReference => {
    if (reference.type === 'log') return { type: 'log' };
    const genericLabel = (text.LOG_ENTITY_TYPE_LABELS as Record<string, string>)[reference.type]
      ?? text.LOG_GENERIC_RESOURCE;
    if (!canReadResourceNames) return { type: reference.type, label: genericLabel, isGenericLabel: true };
    const type = isUserReference(reference)
      ? 'user'
      : reference.type === 'virtual_parameter_value' ? 'virtual_parameter' : reference.type;
    const parameter = reference.type === 'virtual_parameter' && reference.id
      ? parametersById.get(reference.id)
      : undefined;
    const parameterContext = (reference.id ? parameterContextsById.get(reference.id) : undefined) ?? fallbackContext;
    const parameterName = reference.label
      ? decryptLogName(reference.label)
      : (reference.id ? namesByType.get(`${type}:${reference.id}`) : undefined);
    const parameterTable = parameterContext?.table
      ? decryptLogName(parameterContext.table)
      : parameter?.tableName;
    const parameterSourceId = parameterContext?.dataSource?.id ??
      (parameter ? String(parameter.externalDbId) : undefined);
    const parameterSource = parameterSourceId ? sourcesById.get(parameterSourceId) : undefined;
    const resolvedLabel = reference.type === 'virtual_parameter' && parameterName && parameterTable
      ? getLocalizedParameterName(parameterName, parameterSource?.typeOfOrigin, parameterTable, lang)
      : parameterName;
    return {
      type: reference.type,
      label: resolvedLabel || genericLabel,
      ...(resolvedLabel ? {} : { isGenericLabel: true }),
    };
  };
  return {
    items: items.map(item => {
      const parameterReference = canReadResourceNames
        ? item.entity && ['virtual_parameter', 'virtual_parameter_value'].includes(item.entity.type) &&
          item.entity.id && parametersById.has(item.entity.id) ? item.entity : undefined
        : undefined;
      const parameter = parameterReference?.id ? parametersById.get(parameterReference.id) : undefined;
      const sourceId = parameter ? String(parameter.externalDbId) : undefined;
      const source = sourceId ? sourcesById.get(sourceId) : undefined;
      const context: LogResourceContext | undefined = item.context ?? (parameter ? {
        ...(sourceId ? {
          dataSource: {
            type: 'data_source' as const,
            id: sourceId,
            ...(sourcesById.get(sourceId)?.name ? { label: sourcesById.get(sourceId)!.name } : {}),
          },
        } : {}),
        table: getLocalizedTableName(parameter.tableName, source?.typeOfOrigin, lang),
      } : undefined);
      const contextSourceId = context?.dataSource?.id ?? sourceId;
      const contextSource = contextSourceId ? sourcesById.get(contextSourceId) : undefined;
      return {
        ...item,
        actor: item.actor.type === 'user'
          ? {
              type: 'user' as const,
              name: canReadResourceNames
                ? names.get(item.actor.id ?? '') || text.LOG_REDACTED_ACTOR
                : text.LOG_REDACTED_ACTOR,
            }
          : item.actor,
        ...(item.entity ? { entity: projectReference(item.entity, context) } : {}),
        ...(context ? { context: {
          ...(context.dataSource
            ? { dataSource: {
                ...projectReference(context.dataSource),
                ...(canReadResourceNames && context.dataSource.id
                  ? { id: context.dataSource.id }
                  : {}),
              } }
            : {}),
          ...(context.table
            ? { table: canReadResourceNames
                ? getLocalizedTableName(decryptLogName(context.table), contextSource?.typeOfOrigin, lang)
                : text.LOG_REDACTED_TABLE }
            : {}),
          ...(context.report
            ? { report: {
                ...projectReference(context.report),
                ...(canReadResourceNames && context.report.id
                  ? { id: context.report.id }
                  : {}),
              } }
            : {}),
        } } : {}),
      };
    }),
    references: references.map(reference => reference && projectReference(reference)),
    parameterContexts: items.map(item => {
      if (!canReadResourceNames) return undefined;
      const parameter = item.entity?.type === 'virtual_parameter' && item.entity.id
        ? parametersById.get(item.entity.id)
        : undefined;
      const rawTable = item.context?.table
        ? decryptLogName(item.context.table)
        : parameter?.tableName;
      if (!rawTable) return undefined;
      const sourceId = item.context?.dataSource?.id ?? (parameter ? String(parameter.externalDbId) : undefined);
      const source = sourceId ? sourcesById.get(sourceId) : undefined;
      return { typeOfOrigin: source?.typeOfOrigin, tableName: rawTable } satisfies ParameterLocalizationContext;
    }),
  };
}

async function projectResourceValues(
  changes: LogChange[],
  canReadResourceNames: boolean | readonly boolean[],
  lang?: string,
  parameterContexts?: ReadonlyArray<ParameterLocalizationContext | undefined>,
  companyId?: string
): Promise<LogChange[]> {
  if (Array.isArray(canReadResourceNames)) {
    const groups = new Map<boolean, Array<{ change: LogChange; index: number }>>();
    changes.forEach((change, index) => {
      const allowed = canReadResourceNames[index] === true;
      const group = groups.get(allowed) ?? [];
      group.push({ change, index });
      groups.set(allowed, group);
    });
    const projected = new Array<LogChange>(changes.length);
    await Promise.all([...groups.entries()].map(async ([allowed, group]) => {
      const values = await projectResourceValues(
        group.map(item => item.change),
        allowed,
        lang,
        parameterContexts ? group.map(item => parameterContexts[item.index]) : undefined,
        companyId
      );
      group.forEach((item, index) => { projected[item.index] = values[index]; });
    }));
    return projected;
  }
  const text = getServerTexts(lang);
  const redactedValue = text.LOG_REDACTED_VALUE;
  const referenceFields = new Set(['roleKey', 'externalDbId']);
  if (!canReadResourceNames) {
    return changes.map(change => {
      const fieldLabel = change.field === 'value' && change.label
        ? decryptLogName(change.label)
        : change.label;
      const { label: _label, ...safeChange } = change;
      const projectedChange = {
        ...safeChange,
        label: getProjectedLogChangeColumn(change as ILogEvent['changes'][number], false, lang),
      };
      if (change.field === 'name' ||
        (change.field === 'value' && isResourceNameLabel(fieldLabel))) {
        return {
          ...projectedChange,
          ...('before' in change && change.before !== null ? { before: text.LOG_REDACTED_RESOURCE_NAME } : {}),
          ...('after' in change && change.after !== null ? { after: text.LOG_REDACTED_RESOURCE_NAME } : {}),
        };
      }
      return referenceFields.has(change.field) ? {
          ...projectedChange,
          ...('before' in change && change.before !== null ? { before: redactedValue } : {}),
          ...('after' in change && change.after !== null ? { after: redactedValue } : {}),
        } : projectedChange;
    });
  }
  const roleKeys = [...new Set(changes
    .filter(change => change.field === 'roleKey')
    .flatMap(change => [change.before, change.after])
    .filter((value): value is string => typeof value === 'string'))];
  const sourceIds = [...new Set(changes
    .filter(change => change.field === 'externalDbId')
    .flatMap(change => [change.before, change.after])
    .filter((value): value is string => typeof value === 'string' && Types.ObjectId.isValid(value)))];
  const companyDoc = roleKeys.length && companyId && Types.ObjectId.isValid(companyId)
    ? await Company.findById(companyId).select('organizationId').lean<{ organizationId?: Types.ObjectId } | null>().exec()
    : null;
  const roleFilter = {
    key: { $in: roleKeys },
    ...(companyDoc?.organizationId ? rolesForOrganization(String(companyDoc.organizationId), companyId) : {}),
  };
  const [roles, sources] = await Promise.all([
    roleKeys.length ? AuthorizationRole.find(roleFilter).select('key name').lean().exec() : [],
    sourceIds.length ? ExternalDb.find({ _id: { $in: sourceIds } }).select('_id name').lean().exec() : [],
  ]);
  const roleNames = new Map(roles.map(role => [role.key, role.name]));
  const sourceNames = new Map(sources.map(source => [String(source._id), source.name]));
  return changes.map((change, index) => {
    const parameterContext = parameterContexts?.[index];
    const projectedChange = change.field === 'value' && change.label
      ? { ...change, label: decryptLogName(change.label) }
      : change;
    const names = change.field === 'roleKey' ? roleNames : change.field === 'externalDbId' ? sourceNames : undefined;
    const decodeReportValue = (field: string, value: unknown) => {
      if (typeof value !== 'string') throw new TypeError('Encrypted report audit value must be a string');
      const decrypted = decryptLogName(value);
      const parsed = JSON.parse(decrypted) as unknown;
      return field === 'filters' ? omitPaginationFromReportFilters(parsed) : parsed;
    };
    const decodedChange = ['filters', 'visibleColumns'].includes(change.field)
      ? {
          ...projectedChange,
          ...('before' in change ? { before: decodeReportValue(change.field, change.before) } : {}),
          ...('after' in change ? { after: decodeReportValue(change.field, change.after) } : {}),
        }
      : projectedChange;
    const localizeParamNameValue = (value: unknown) => {
      if (typeof value !== 'string') return value;
      const decrypted = decryptLogName(value);
      return parameterContext && change.entity?.type === 'virtual_parameter' && change.field === 'name'
        ? getLocalizedParameterName(decrypted, parameterContext.typeOfOrigin, parameterContext.tableName, lang)
        : decrypted;
    };
    if (!names) {
      if (change.field === 'name' ||
        (change.field === 'value' && isResourceNameLabel(projectedChange.label))) {
        return {
          ...projectedChange,
          ...('before' in change ? { before: localizeParamNameValue(change.before) } : {}),
          ...('after' in change ? { after: localizeParamNameValue(change.after) } : {}),
        };
      }
      if (change.field === 'expression' && change.entity?.type === 'virtual_parameter' && parameterContext) {
        return {
          ...decodedChange,
          ...('before' in change && typeof change.before === 'string'
            ? { before: getLocalizedLogicalExpression(change.before, parameterContext.typeOfOrigin, parameterContext.tableName, lang) }
            : {}),
          ...('after' in change && typeof change.after === 'string'
            ? { after: getLocalizedLogicalExpression(change.after, parameterContext.typeOfOrigin, parameterContext.tableName, lang) }
            : {}),
        };
      }
      return decodedChange;
    }
    const projectValue = (value: unknown) => typeof value === 'string' ? names.get(value) ?? redactedValue : value;
    return {
      ...projectedChange,
      ...('before' in change ? { before: projectValue(change.before) } : {}),
      ...('after' in change ? { after: projectValue(change.after) } : {}),
    };
  });
}

function tryDecryptLogName(value: string): string | undefined {
  try {
    return decryptLogName(value);
  } catch {
    return undefined;
  }
}

type ViewedRowDescriptor = {
  eventId: string;
  sourceId: string;
  tableName: string;
  keyName: string;
  rowKey: string;
  source: { _id: unknown; companyId: unknown; typeOfOrigin?: unknown; tables?: Array<{ name: string; params?: Array<{ name: string; isKey?: boolean }> }> };
};

function resolveViewedRowDescriptor(
  event: Pick<ILogEvent, 'eventId' | 'context' | 'entity' | 'rowTable'>,
  source: ViewedRowDescriptor['source'] | undefined,
  companyId: string,
  lang?: string
): ViewedRowDescriptor | null {
  const sourceId = event.context?.dataSource?.id;
  const encryptedKey = event.entity?.id;
  const encryptedDisplayTable = event.context?.table;
  if (!sourceId || !encryptedKey || !encryptedDisplayTable || !encryptedKey.startsWith('log:v1:')) {
    return null;
  }
  if (!source || String(source.companyId) !== companyId) return null;
  const origin = resolveOriginKey(String(source.typeOfOrigin));
  const displayTable = tryDecryptLogName(encryptedDisplayTable);
  if (!displayTable) return null;
  const matches = (source.tables ?? []).filter(table =>
    (getTableAliasEntry(origin, table.name, lang)?.alias ?? table.name) === displayTable
  );
  const storedTable = event.rowTable ? tryDecryptLogName(event.rowTable) : undefined;
  if (event.rowTable && (!storedTable || !storedTable.startsWith('table:'))) return null;
  const tableName = storedTable ? storedTable.slice(6) : matches.length === 1 ? matches[0].name : undefined;
  if (!tableName) return null;
  const table = (source.tables ?? []).find(candidate => candidate.name === tableName);
  const key = table?.params?.find(param => param.isKey);
  if (!key) return null;
  const decryptedKey = tryDecryptLogName(encryptedKey);
  if (!decryptedKey || (storedTable && !decryptedKey.startsWith('row:'))) return null;
  const rowKey = storedTable ? decryptedKey.slice(4) : decryptedKey;
  if (!rowKey) return null;
  return { eventId: String(event.eventId), sourceId, tableName, keyName: key.name, rowKey, source };
}

/**
 * Checks whether `data_record.detail_viewed` events on the current page can still be reconstructed.
 * Permanently missing/deleted/legacy/purged references are excluded from `hasDetails`.
 * Transient database/lookup errors fail safe (keep `hasDetails: true`) so the user can see the error or retry.
 */
async function findUnavailableViewedRowEventIds(
  events: ReadonlyArray<Pick<ILogEvent, 'eventId' | 'category' | 'actionCode' | 'context' | 'entity' | 'rowTable'>>,
  companyId: string,
  lang?: string
): Promise<Set<string>> {
  const unavailable = new Set<string>();
  const sourceIds = [...new Set(
    events
      .map(event => event.context?.dataSource?.id)
      .filter((id): id is string => typeof id === 'string' && Types.ObjectId.isValid(id))
  )];
  let sourcesById: Map<string, ViewedRowDescriptor['source']>;
  try {
    const sources = sourceIds.length
      ? await ExternalDb.find({ _id: { $in: sourceIds } })
          .select('_id companyId typeOfOrigin tables')
          .lean<ViewedRowDescriptor['source'][]>()
          .exec()
      : [];
    sourcesById = new Map(sources.map(source => [String(source._id), source]));
  } catch {
    return unavailable;
  }

  const groups = new Map<string, ViewedRowDescriptor[]>();
  for (const event of events) {
    const sourceId = event.context?.dataSource?.id;
    const descriptor = resolveViewedRowDescriptor(
      event,
      sourceId ? sourcesById.get(sourceId) : undefined,
      companyId,
      lang
    );
    if (!descriptor) {
      unavailable.add(String(event.eventId));
      continue;
    }
    const groupKey = `${descriptor.sourceId}:${descriptor.tableName}`;
    const group = groups.get(groupKey) ?? [];
    group.push(descriptor);
    groups.set(groupKey, group);
  }

  await Promise.all([...groups.values()].map(async group => {
    const first = group[0];
    try {
      const { table, dataModel } = await resolveTenantModel(first.sourceId, first.tableName, lang);
      const itemFilter = await getItemTypeReadFilter(first.source, first.tableName);
      const itemStages = await getItemReferenceReadStages(first.source, table);
      const byKeyName = new Map<string, ViewedRowDescriptor[]>();
      for (const descriptor of group) {
        const list = byKeyName.get(descriptor.keyName) ?? [];
        list.push(descriptor);
        byKeyName.set(descriptor.keyName, list);
      }
      for (const [keyName, descriptors] of byKeyName.entries()) {
        const keyValues: unknown[] = [];
        for (const descriptor of descriptors) {
          keyValues.push(descriptor.rowKey);
          if (descriptor.rowKey.trim() !== '') {
            const numeric = Number(descriptor.rowKey);
            if (Number.isFinite(numeric)) keyValues.push(numeric);
          }
        }
        const uniqueKeyValues = [...new Set(keyValues)];
        const matchFilter = Object.keys(itemFilter).length
          ? { $and: [{ [keyName]: { $in: uniqueKeyValues } }, itemFilter] }
          : { [keyName]: { $in: uniqueKeyValues } };
        const foundDocs = itemStages.length
          ? await executeItemReferenceAggregate<Record<string, unknown>>(
              dataModel,
              [
                { $match: matchFilter },
                ...itemStages,
                { $project: { _id: 0, [keyName]: 1 } },
              ],
              lang
            )
          : await dataModel.find(matchFilter).select({ _id: 0, [keyName]: 1 }).lean().exec();
        const foundKeys = new Set(
          foundDocs
            .map(doc => doc[keyName])
            .filter(value => value !== undefined && value !== null)
            .map(value => String(value))
        );
        for (const descriptor of descriptors) {
          if (!foundKeys.has(String(descriptor.rowKey))) {
            unavailable.add(descriptor.eventId);
          }
        }
      }
    } catch {
      // Fail safe on transient read errors so real errors remain visible when opening the modal.
    }
  }));

  return unavailable;
}

function itemFromEvent(event: Pick<ILogEvent, 'eventId' | 'companyId' | 'occurredAt' | 'detailsPurgedAt' | 'category' | 'actionCode' | 'result' | 'actor' | 'entity' | 'context' | 'changeCount' | 'fields' | 'bulk' | 'traces' | 'correlationId' | 'relatedEventId'>, detailCutoff: Date): LogListItem {
  const occurredAt = new Date(event.occurredAt);
  const detailsRetained = occurredAt >= detailCutoff && !event.detailsPurgedAt;
  return {
    id: String(event.eventId),
    companyId: String(event.companyId),
    occurredAt: new Date(event.occurredAt).toISOString(),
    category: event.category,
    actionCode: event.actionCode,
    result: event.result,
    actor: event.actor,
    entity: event.entity ?? { type: getLogEntityType(event.category, event.actionCode) },
    ...(event.context ? { context: event.context } : {}),
    ...(event.relatedEventId ? { relatedEventId: event.relatedEventId } : {}),
    changeCount: event.changeCount,
    hasDetails: detailsRetained && (
      Number(event.changeCount) > 0 || event.bulk === true ||
      (event.category === 'advanced_activity' && event.actionCode === 'data_record.detail_viewed' &&
        Boolean(event.entity?.id && String(event.entity.id).startsWith('log:v1:') &&
          event.context?.table && event.context?.dataSource?.id))
    ),
    hasTraces: detailsRetained && Array.isArray(event.traces) && event.traces.length > 0,
  };
}

function rangeFilter(from: Date, to?: Date) {
  return { $gte: from, ...(to ? { $lte: to } : {}) };
}

export async function getLogPage(
  input: LogListQuery & {
    categories: readonly LogCategory[];
    actionCode?: string;
    search?: string;
    canReadResourceNames?: boolean;
    canReadChanges?: boolean;
    canReadAdvancedActivity?: boolean;
    canReadTraces?: boolean;
    canRestore?: boolean;
    lang?: string;
  }
): Promise<LogListResponseWithDetails> {
  const search = input.search
    ?.normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  const searchFilter = input.search?.trim()
    ? search
      ? { $text: { $search: search, $language: 'none' } }
      : { eventId: { $exists: false } }
    : {};
  const { models } = await getCompanyLogModels(input.companyId);
  const settings = await models.LogRetention.findOne({ companyId: input.companyId }).lean().exec();
  const retention = settings ?? DEFAULT_RETENTION;
  const eventCutoff = addMonths(new Date(), -retention.eventMonths);
  const detailCutoff = addDays(new Date(), -retention.detailDays);
  const from = input.from && new Date(input.from) > eventCutoff ? new Date(input.from) : eventCutoff;
  const occurredAt = rangeFilter(from, input.to ? new Date(input.to) : undefined);
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 25;
  const skip = (page - 1) * pageSize;
  const categoryFilter = input.category
    ? [input.category]
    : [...input.categories];
  const eventFilter = {
    companyId: input.companyId,
    category: { $in: categoryFilter },
    ...(input.actionCode ? { actionCode: input.actionCode } : {}),
    occurredAt,
    ...searchFilter,
  };
  const canReadChanges = input.canReadChanges ?? false;
  const canReadAdvancedActivity = input.canReadAdvancedActivity ?? false;
  const canReadTraces = input.canReadTraces ?? false;
  const excludedFields = [
    ...(!canReadChanges && !canReadAdvancedActivity ? ['changes'] : []),
    ...(!canReadTraces ? ['traces'] : []),
  ].map(field => `-${field}`).join(' ');
  const [events, total] = await Promise.all([
    models.LogEvent.find(eventFilter).select(excludedFields).sort({ occurredAt: -1, _id: -1 }).skip(skip).limit(pageSize).lean().exec(),
    models.LogEvent.countDocuments(eventFilter).exec(),
  ]);
  const items = events.map(event => itemFromEvent(event, detailCutoff));
  const viewedRowCandidates = canReadAdvancedActivity
    ? events.filter((event, index) =>
        items[index].hasDetails === true &&
        event.category === 'advanced_activity' &&
        event.actionCode === 'data_record.detail_viewed'
      )
    : [];
  const unavailableViewedRowIds = viewedRowCandidates.length
    ? await findUnavailableViewedRowEventIds(viewedRowCandidates, input.companyId, input.lang)
    : new Set<string>();
  if (unavailableViewedRowIds.size > 0) {
    items.forEach(item => {
      if (unavailableViewedRowIds.has(item.id)) item.hasDetails = false;
    });
  }
  const detailCandidates = events.map((event, index) => {
    const item = items[index];
    const isBulk = event.bulk === true || isMultiRowParameterValueUpdate(event);
    const expired = Boolean(event.detailsPurgedAt) || new Date(event.occurredAt) < detailCutoff;
    const readChanges = canReadEventDetails(event.category, canReadChanges, canReadAdvancedActivity) &&
      !expired && (event.changeCount > 0 || isBulk);
    const readResourceNames = canReadEventResourceNames(
      event.category,
      input.canReadResourceNames ?? false,
      canReadAdvancedActivity
    );
    const rawChanges: LogChange[] = readChanges && !isBulk
      ? (event.changes ?? []).map((change, changeIndex) => ({
          id: `${event.eventId}:${change.index ?? changeIndex}`,
          entity: change.entity ?? item.entity,
          field: change.field,
          ...(change.outcome ? { outcome: change.outcome } : {}),
          ...(change.label ? { label: change.label } : {}),
          ...('before' in change ? { before: change.before } : {}),
          ...('after' in change ? { after: change.after } : {}),
        }))
      : [];
    const allRows = readChanges && isBulk
      ? buildLogChangeRows(event.eventId, event.changes ?? [], item.entity)
      : [];
    const firstPageRows = allRows.slice(0, BULK_CHANGE_PAGE_SIZE);
    const changesToProject = isBulk
      ? firstPageRows.flatMap(row => row.changes)
      : rawChanges;
    const needsDetail = !expired && (
      readChanges || (canReadTraces && Boolean(event.traces?.length))
    );
    const references: Array<LogEntityReference | undefined> = [
      item.entity,
      item.context?.dataSource,
      item.context?.report,
    ];
    const changeReferenceIndexes: number[] = [];
    const rowReferenceIndexes: number[] = [];
    if (needsDetail && isBulk) {
      firstPageRows.forEach(row => {
        rowReferenceIndexes.push(references.length);
        references.push(row.entity);
        row.changes.forEach(change => {
          changeReferenceIndexes.push(references.length);
          references.push(change.entity);
        });
      });
    } else if (needsDetail) {
      changesToProject.forEach(change => {
        changeReferenceIndexes.push(references.length);
        references.push(change.entity);
      });
    }
    return {
      event,
      item,
      index,
      isBulk,
      expired,
      needsDetail,
      readChanges,
      readResourceNames,
      allRows,
      firstPageRows,
      changesToProject,
      references,
      referenceStart: 0,
      changeReferenceIndexes,
      rowReferenceIndexes,
    };
  });
  let referenceOffset = 0;
  const references = detailCandidates.flatMap(candidate => {
    candidate.referenceStart = referenceOffset;
    candidate.changeReferenceIndexes = candidate.changeReferenceIndexes.map(index => referenceOffset + index);
    candidate.rowReferenceIndexes = candidate.rowReferenceIndexes.map(index => referenceOffset + index);
    referenceOffset += candidate.references.length;
    return candidate.references;
  });
  const projected = await projectNamedReferences(
    items,
    references,
    false,
    input.lang
  );
  const projectedItems = [...projected.items];
  const projectedReferences = [...projected.references];
  const projectedParameterContexts: Array<ParameterLocalizationContext | undefined> = [...projected.parameterContexts];
  const namedCandidates = detailCandidates.filter(candidate => candidate.readResourceNames);
  const resolvedMultiRowLabels = namedCandidates.length
    ? await resolveMissingMultiRowLabels(
        namedCandidates.map(candidate => candidate.event),
        input.companyId,
        input.lang
      )
    : new Map<string, Map<string, string>>();
  if (namedCandidates.length) {
    const namedReferences = namedCandidates.flatMap(candidate => candidate.references);
    const namedProjection = await projectNamedReferences(
      namedCandidates.map(candidate => candidate.item),
      namedReferences,
      true,
      input.lang
    );
    let namedReferenceOffset = 0;
    namedCandidates.forEach((candidate, candidateIndex) => {
      projectedItems[candidate.index] = namedProjection.items[candidateIndex];
      projectedParameterContexts[candidate.index] = namedProjection.parameterContexts[candidateIndex];
      candidate.references.forEach((_, index) => {
        projectedReferences[candidate.referenceStart + index] =
          namedProjection.references[namedReferenceOffset + index];
      });
      namedReferenceOffset += candidate.references.length;
    });
  }
  const projectedChangesByCandidate = detailCandidates.map(candidate => candidate.changesToProject.map((change, index) => ({
    ...change,
    ...(projectedReferences[candidate.changeReferenceIndexes[index]]
      ? { entity: projectedReferences[candidate.changeReferenceIndexes[index]] }
      : {}),
  })));
  const flattenedChanges = projectedChangesByCandidate.flat();
  const projectedValues = await projectResourceValues(
    flattenedChanges,
    detailCandidates.flatMap(candidate =>
      candidate.changesToProject.map(() => candidate.readResourceNames)
    ),
    input.lang,
    detailCandidates.flatMap(candidate =>
      candidate.changesToProject.map(() => projectedParameterContexts[candidate.index])
    ),
    input.companyId
  );
  let valueOffset = 0;
  const details: Record<string, LogDetailResponse> = {};
  for (let candidateIndex = 0; candidateIndex < detailCandidates.length; candidateIndex += 1) {
    const candidate = detailCandidates[candidateIndex];
    const projectedItem = projectedItems[candidate.index];
    const projectedChanges = projectedValues.slice(valueOffset, valueOffset + projectedChangesByCandidate[candidateIndex].length);
    valueOffset += projectedChanges.length;
    if (!candidate.needsDetail) continue;
    const detailStatus = candidate.expired
      ? 'purged'
      : candidate.event.changeCount > 0 || candidate.isBulk || candidate.event.traces?.length
        ? 'available'
        : 'not_applicable';
    const summaryFields = [...new Set((candidate.event.fields?.length
      ? candidate.event.fields
      : (candidate.event.changes ?? []).map(change => change.field)).map(field =>
        candidate.readResourceNames || isAllowedLogField(field)
          ? field
          : getServerTexts(input.lang).LOG_GENERIC_FIELD
      ))];
    const context: LogResourceContext | undefined = candidate.event.context as LogResourceContext | undefined;
    const columnProjection = candidate.isBulk
      ? getBulkChangeColumnProjection(
          candidate.event.changes ?? [],
          candidate.readResourceNames,
          input.lang
        )
      : undefined;
    const eventRowLabels = candidate.readResourceNames
      ? resolvedMultiRowLabels.get(candidate.item.id)
      : undefined;
    const changeRows = candidate.isBulk
      ? applyResolvedMultiRowLabels(
          candidate.firstPageRows.map((row, rowIndex) => {
            const rowChangeStart = candidate.firstPageRows
              .slice(0, rowIndex)
              .reduce((count, previous) => count + previous.changes.length, 0);
            const rowReference = projectedReferences[candidate.rowReferenceIndexes[rowIndex]];
            const changes = projectedChanges
              .slice(rowChangeStart, rowChangeStart + row.changes.length)
              .map((change, index) => {
                const label = columnProjection?.labelFor(
                  row.changes[index] as ILogEvent['changes'][number]
                );
                return label ? { ...change, label } : change;
              });
            return {
              ...row,
              ...(rowReference ? { entity: rowReference } : {}),
              changes,
            };
          }),
          candidate.event.changes ?? [],
          eventRowLabels
        )
      : undefined;
    const safeColumns = columnProjection?.columns;
    const firstPageSize = candidate.isBulk ? BULK_CHANGE_PAGE_SIZE : Math.max(1, candidate.changesToProject.length);
    details[candidate.item.id] = {
      item: projectedItem,
      detailStatus,
      ...(projectedItem.context ? { context: projectedItem.context } : {}),
      ...(candidate.readChanges
        ? {
            summary: { changeCount: candidate.event.changeCount, fields: summaryFields },
            ...(candidate.isBulk
              ? {
                  changeRows,
                  changeColumns: safeColumns,
                  changesPage: { page: 1, pageSize: firstPageSize, total: candidate.allRows.length },
                }
              : { changes: projectedChanges }),
          }
        : {}),
      bulk: candidate.isBulk,
      ...(!candidate.expired && canReadTraces && candidate.event.traces?.length
        ? { traces: candidate.event.traces }
        : {}),
      capabilities: {
        readChanges: candidate.readChanges && detailStatus === 'available' && (candidate.event.changeCount > 0 || candidate.event.bulk),
        readTraces: canReadTraces && !candidate.expired && Boolean(candidate.event.traces?.length),
        restore: (input.canRestore ?? false) && canReadChanges && candidate.event.category === 'users' &&
          candidate.event.entity?.type === 'company_membership' && !candidate.event.relatedEventId &&
          candidate.event.changes?.some(change => change.field === 'roleKey') === true &&
          detailStatus === 'available',
      },
    };
  }

  return {
    items: projectedItems,
    ...(Object.keys(details).length ? { details } : {}),
    page,
    pageSize,
    total,
    categories: categoryFilter,
  };
}

async function findLogItem(
  companyId: string,
  id: string,
  visibleCategories?: readonly LogCategory[]
) {
  const { models } = await getCompanyLogModels(companyId);
  const [event, settings] = await Promise.all([
    models.LogEvent.findOne({
      eventId: id,
      companyId,
      ...(visibleCategories ? { category: { $in: visibleCategories } } : {}),
    }).lean().exec(),
    models.LogRetention.findOne({ companyId }).lean().exec(),
  ]);
  assertOrThrow(event, 404, getServerTexts().ERR_LOG_NOT_FOUND);
  const retention = settings ?? DEFAULT_RETENTION;
  const now = new Date();
  const eventCutoff = addMonths(now, -retention.eventMonths);
  assertOrThrow(event.occurredAt >= eventCutoff, 404, getServerTexts().ERR_LOG_NOT_FOUND);
  return {
    item: itemFromEvent(event, addDays(now, -retention.detailDays)),
    event,
    detailCutoff: addDays(now, -retention.detailDays),
  };
}

export async function getLogItem(
  companyId: string,
  id: string,
  visibleCategories?: readonly LogCategory[],
  canReadResourceNames = false
): Promise<LogListItem> {
  const item = (await findLogItem(companyId, id, visibleCategories)).item;
  return (await projectNamedReferences([item], [item.entity], canReadResourceNames)).items[0];
}

const PRIVATE_ROW_FIELD = /password|passwd|passphrase|contrasena|claveacceso|hash|secret|token|credential|credencial|cookie|authorization|apikey|endpoint|url|stack|trace|body/i;

function projectViewedRowValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return redactTraceLine(value).replace(
      /\b(contraseñas?|contrasenas?|credenciales?)([\s"']*[:=][\s"']*)[^\s,;]+/gi,
      '$1$2[REDACTED]'
    );
  }
  if (Array.isArray(value)) return value.map(projectViewedRowValue);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).flatMap(([key, nested]) => {
      const normalized = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '');
      return key.startsWith('_') || PRIVATE_ROW_FIELD.test(normalized)
        ? []
        : [[key, projectViewedRowValue(nested)]];
    }));
  }
  return value;
}

export async function getLogViewedRow(input: {
  companyId: string;
  id: string;
  canReadAdvancedActivity: boolean;
  lang?: string;
}): Promise<LogViewedRow> {
  const text = getServerTexts(input.lang);
  assertOrThrow(input.canReadAdvancedActivity, 403, text.ERR_COMPANY_ACCESS_DENIED);
  const { event, detailCutoff } = await findLogItem(input.companyId, input.id, ['advanced_activity']);
  assertOrThrow(event.actionCode === 'data_record.detail_viewed', 404, text.ERR_LOG_NOT_FOUND);
  assertOrThrow(!event.detailsPurgedAt && event.occurredAt >= detailCutoff, 410, text.ERR_LOG_DETAIL_PURGED);
  const sourceId = event.context?.dataSource?.id;
  const encryptedKey = event.entity?.id;
  assertOrThrow(sourceId && encryptedKey && event.context?.table, 404, text.ERR_LOG_NOT_FOUND);
  assertOrThrow(encryptedKey.startsWith('log:v1:'), 404, text.ERR_LOG_NOT_FOUND);
  const source = await getExternalDbOrThrow(sourceId, input.lang);
  assertOrThrow(String(source.companyId) === input.companyId, 403, text.ERR_COMPANY_ACCESS_DENIED);
  const origin = resolveOriginKey(String(source.typeOfOrigin));
  const displayTable = decryptLogName(event.context.table);
  const matches = (source.tables ?? []).filter(table =>
    (getTableAliasEntry(origin, table.name, input.lang)?.alias ?? table.name) === displayTable
  );
  const storedTable = event.rowTable ? decryptLogName(event.rowTable) : undefined;
  assertOrThrow(!storedTable || storedTable.startsWith('table:'), 404, text.ERR_LOG_NOT_FOUND);
  const tableName = storedTable ? storedTable.slice(6) : matches.length === 1 ? matches[0].name : undefined;
  assertOrThrow(tableName, 404, text.ERR_LOG_NOT_FOUND);
  const table = (source.tables ?? []).find(candidate => candidate.name === tableName);
  const key = table?.params?.find(param => param.isKey);
  assertOrThrow(key, 404, text.ERR_LOG_NOT_FOUND);
  const decryptedKey = decryptLogName(encryptedKey);
  assertOrThrow(!storedTable || decryptedKey.startsWith('row:'), 404, text.ERR_LOG_NOT_FOUND);
  const rowKey = storedTable ? decryptedKey.slice(4) : decryptedKey;
  const { dataModel } = await resolveTenantModel(sourceId, tableName, input.lang);
  const keyedRow = await dataModel.findOne({ [key.name]: rowKey }).select({ [key.name]: 1 }).lean().exec();
  assertOrThrow(keyedRow && keyedRow[key.name] !== undefined, 404, text.ERR_LOG_NOT_FOUND);
  const [schema, result] = await Promise.all([
    getTableSchema(sourceId, tableName, input.lang),
    getTableData({ externalDbId: sourceId, tableName, page: 1, limit: 1, filters: { [key.name]: keyedRow[key.name] } }, input.lang),
  ]);
  const row = result.data[0];
  assertOrThrow(row, 404, text.ERR_LOG_NOT_FOUND);
  const aliases = getTableAliasEntry(origin, tableName, input.lang);
  const virtual = row.virtualParams && typeof row.virtualParams === 'object' && !Array.isArray(row.virtualParams)
    ? row.virtualParams as Record<string, unknown> : {};
  const fields = (schema.params ?? []).flatMap(param => {
    const label = aliases?.fields?.[param.name] ?? aliases?.paramAliases?.[param.name] ?? param.alias ?? param.name;
    const normalized = `${param.name} ${param.alias ?? ''} ${label}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '');
    if (param.isKey || param.name.startsWith('_') || PRIVATE_ROW_FIELD.test(normalized)) return [];
    const value = Object.prototype.hasOwnProperty.call(virtual, param.name) ? virtual[param.name] : row[param.name];
    return value === undefined ? [] : [{
      label,
      value: projectViewedRowValue(value),
    }];
  });
  return { fields };
}

export async function getLogDetail(input: {
  companyId: string;
  id: string;
  visibleCategories?: readonly LogCategory[];
  canReadChanges: boolean;
  canReadAdvancedActivity?: boolean;
  canReadTraces: boolean;
  canRestore: boolean;
  canReadResourceNames?: boolean;
  lang?: string;
}): Promise<LogDetailResponse> {
  const { item, event, detailCutoff } = await findLogItem(
    input.companyId,
    input.id,
    input.visibleCategories
  );
  const canReadChanges = canReadEventDetails(
    event.category,
    input.canReadChanges,
    input.canReadAdvancedActivity ?? false
  );
  const canReadResourceNames = canReadEventResourceNames(
    event.category,
    input.canReadResourceNames ?? false,
    input.canReadAdvancedActivity ?? false
  );
  const changes = Array.isArray(event.changes) ? event.changes : [];
  const isBulk = event.bulk === true || isMultiRowParameterValueUpdate(event);
  const allRows = isBulk ? buildLogChangeRows(event.eventId, changes, item.entity) : [];
  const pageSize = isBulk ? BULK_CHANGE_PAGE_SIZE : Math.max(1, changes.length);
  const detailChanges = (isBulk ? [] : changes).map((change, index) => ({
    id: `${event.eventId}:${change.index ?? index}`,
    entity: change.entity ?? item.entity,
    field: change.field,
    ...(change.outcome ? { outcome: change.outcome } : {}),
    ...(change.label ? { label: change.label } : {}),
    ...('before' in change ? { before: change.before } : {}),
    ...('after' in change ? { after: change.after } : {}),
  }));
  const context = event.context as LogResourceContext | undefined;
  const projected = await projectNamedReferences(
    [item],
    [item.entity, context?.dataSource, context?.report, ...detailChanges.map(change => change.entity)],
    canReadResourceNames,
    input.lang
  );
  const [projectedItem] = projected.items;
  const [, , , ...projectedChangeEntities] = projected.references;
  const projectedChanges = detailChanges.map((change, index) => ({
    ...change,
    ...(projectedChangeEntities[index] ? { entity: projectedChangeEntities[index] } : {}),
  }));
  const detailsExpired = Boolean(event.detailsPurgedAt) ||
    new Date(event.occurredAt) < detailCutoff;
  const detailStatus = detailsExpired
    ? 'purged'
    : event.changeCount > 0 || isBulk || event.traces?.length
      ? 'available'
      : 'not_applicable';
  const visibleChanges = isBulk
    ? undefined
    : await projectResourceValues(
        projectedChanges,
        canReadResourceNames,
        input.lang,
        projectedChanges.map(() => projected.parameterContexts[0]),
        input.companyId
      );
  const columnProjection = isBulk
    ? getBulkChangeColumnProjection(changes, canReadResourceNames, input.lang)
    : undefined;
  const eventRowLabels = isBulk && canReadResourceNames
    ? (await resolveMissingMultiRowLabels([event], input.companyId, input.lang)).get(event.eventId)
    : undefined;
  const rawVisibleChangeRows = isBulk
    ? await projectLogChangeRows(
        allRows.slice(0, pageSize),
        canReadResourceNames,
        input.lang,
        columnProjection?.labelFor,
        input.companyId
      )
    : undefined;
  const visibleChangeRows = rawVisibleChangeRows
    ? applyResolvedMultiRowLabels(rawVisibleChangeRows, changes, eventRowLabels)
    : undefined;
  const changeColumns = columnProjection?.columns;
  const summaryFields = [...new Set((event.fields?.length ? event.fields : changes.map(change => change.field)).map(field =>
    canReadResourceNames || isAllowedLogField(field)
      ? field
      : getServerTexts(input.lang).LOG_GENERIC_FIELD
  ))];
  return {
    item: projectedItem,
    detailStatus,
    ...(projectedItem.context ? { context: projectedItem.context } : {}),
    ...(canReadChanges && (event.changeCount > 0 || isBulk)
      ? {
          summary: {
            changeCount: event.changeCount,
            fields: summaryFields,
          },
          ...(isBulk
            ? {
                changeRows: visibleChangeRows,
                changeColumns,
                changesPage: { page: 1, pageSize, total: allRows.length },
              }
            : { changes: visibleChanges }),
        }
      : {}),
    bulk: isBulk,
    ...(!detailsExpired && input.canReadTraces && event.traces?.length ? { traces: event.traces } : {}),
    capabilities: {
      readChanges: canReadChanges && detailStatus === 'available' && (event.changeCount > 0 || isBulk),
      readTraces: input.canReadTraces && !detailsExpired && Boolean(event.traces?.length),
      restore: input.canRestore && canReadChanges && event.category === 'users' &&
        event.entity?.type === 'company_membership' && !event.relatedEventId &&
        event.changes?.some((change: { field: string }) => change.field === 'roleKey') === true &&
        detailStatus === 'available',
    },
  };
}

export async function getLogChanges(input: {
  companyId: string;
  id: string;
  page: number;
  pageSize: number;
  visibleCategories?: readonly LogCategory[];
  canReadChanges?: boolean;
  canReadAdvancedActivity?: boolean;
  canReadResourceNames?: boolean;
  lang?: string;
}): Promise<LogChangePage> {
  const { item, event, detailCutoff } = await findLogItem(input.companyId, input.id, input.visibleCategories);
  assertOrThrow(
    canReadEventDetails(
      event.category,
      input.canReadChanges ?? false,
      input.canReadAdvancedActivity ?? false
    ),
    403,
    getServerTexts(input.lang).ERR_COMPANY_ACCESS_DENIED
  );
  const canReadResourceNames = canReadEventResourceNames(
    event.category,
    input.canReadResourceNames ?? false,
    input.canReadAdvancedActivity ?? false
  );
  assertOrThrow(
    !event.detailsPurgedAt && new Date(event.occurredAt) >= detailCutoff,
    410,
    getServerTexts(input.lang).ERR_LOG_DETAIL_PURGED
  );
  const changes = Array.isArray(event.changes) ? event.changes : [];
  const allRows = buildLogChangeRows(event.eventId, changes, item.entity);
  const skip = (input.page - 1) * input.pageSize;
  const rows = allRows.slice(skip, skip + input.pageSize);
  const columnProjection = getBulkChangeColumnProjection(
    changes,
    canReadResourceNames,
    input.lang
  );
  const projectedRows = await projectLogChangeRows(
    rows,
    canReadResourceNames,
    input.lang,
    columnProjection.labelFor,
    input.companyId
  );
  const eventRowLabels = canReadResourceNames
    ? (await resolveMissingMultiRowLabels([event], input.companyId, input.lang)).get(event.eventId)
    : undefined;
  const startOffset = allRows.slice(0, skip).reduce((count, row) => count + row.changes.length, 0);
  const items = applyResolvedMultiRowLabels(projectedRows, changes, eventRowLabels, startOffset);
  return {
    items,
    columns: columnProjection.columns,
    page: input.page,
    pageSize: input.pageSize,
    total: allRows.length,
  };
}

export async function getLogRetention(companyId: string): Promise<LogRetentionSettings> {
  const { models } = await getCompanyLogModels(companyId);
  const settings = await models.LogRetention.findOne({ companyId }).lean().exec();
  return { companyId, ...(settings ? {
    detailDays: settings.detailDays,
    eventMonths: settings.eventMonths,
    revision: settings.revision,
  } : DEFAULT_RETENTION) };
}

export async function updateLogRetention(input: LogRetentionUpdate & {
  actorId: string;
  correlationId?: string;
}): Promise<LogRetentionSettings> {
  const { models } = await getCompanyLogModels(input.companyId);
  const current = await models.LogRetention.findOne({ companyId: input.companyId }).lean().exec();
  const { detailDays, eventMonths, revision } = current ?? DEFAULT_RETENTION;
  assertOrThrow(
    revision === input.expectedRevision,
    409,
    getServerTexts().ERR_LOG_RETENTION_CONFLICT
  );
  if (detailDays === input.detailDays && eventMonths === input.eventMonths) {
    return { companyId: input.companyId, detailDays, eventMonths, revision };
  }
  const updated = await models.LogRetention.findOneAndUpdate(
    { companyId: input.companyId, revision: input.expectedRevision },
    { $set: { detailDays: input.detailDays, eventMonths: input.eventMonths }, $inc: { revision: 1 } },
    { new: true, upsert: input.expectedRevision === 0, setDefaultsOnInsert: true, runValidators: true }
  ).lean().exec();
  assertOrThrow(updated, 409, getServerTexts().ERR_LOG_RETENTION_CONFLICT);
  await recordCommittedCompanyLog({
    companyId: input.companyId,
    category: 'activity_records',
    actionCode: 'logs.retention.updated',
    result: 'success',
    actor: { type: 'user', id: input.actorId },
    correlationId: input.correlationId,
    entity: { type: 'retention_settings' },
    changes: [
      { id: 'detailDays', field: 'detailDays', before: detailDays, after: input.detailDays },
      { id: 'eventMonths', field: 'eventMonths', before: eventMonths, after: input.eventMonths },
    ],
  });
  return {
    companyId: input.companyId,
    detailDays: updated.detailDays,
    eventMonths: updated.eventMonths,
    revision: updated.revision,
  };
}

export async function previewLogRestore(input: {
  companyId: string;
  actorId: string;
  eventId: string;
  lang?: string;
}): Promise<LogRestorePreview> {
  const { models } = await getCompanyLogModels(input.companyId);
  const source = await models.LogEvent.findOne({
    eventId: input.eventId,
    companyId: input.companyId,
    category: 'users',
  }).lean().exec();
  const roleChange = source?.changes?.find(change => change.field === 'roleKey');
  const operation = source?.actionCode.endsWith('.assign')
    ? 'assign'
    : source?.actionCode.endsWith('.change')
      ? 'change'
      : source?.actionCode.endsWith('.revoke')
        ? 'revoke'
        : null;
  const audit = source && roleChange && operation && source.entity?.id
    ? {
        action: operation,
        createdAt: source.occurredAt,
        targetUserId: source.entity.id,
        oldRoleKey: typeof roleChange.before === 'string' ? roleChange.before : undefined,
        newRoleKey: typeof roleChange.after === 'string' ? roleChange.after : undefined,
        relatedEventId: source.relatedEventId,
      }
    : null;
  const sourceId = input.eventId;
  assertOrThrow(audit, 400, getServerTexts(input.lang).ERR_LOG_RESTORE_UNAVAILABLE);
  assertOrThrow(!audit.relatedEventId, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_ALREADY_APPLIED);

  const retention = await models.LogRetention.findOne({ companyId: input.companyId }).lean().exec() ?? DEFAULT_RETENTION;
  assertOrThrow(new Date(audit.createdAt) >= addMonths(new Date(), -retention.eventMonths), 404, getServerTexts(input.lang).ERR_LOG_NOT_FOUND);
  assertOrThrow(new Date(audit.createdAt) >= addDays(new Date(), -retention.detailDays), 410, getServerTexts(input.lang).ERR_LOG_DETAIL_PURGED);
  const permissionAction = audit.action === 'assign' ? 'delete' : audit.action === 'change' ? 'update' : 'assign';
  await companyAuthorizationFacade.authorize({
    actorId: input.actorId,
    target: { kind: 'company', companyId: input.companyId },
    requirement: {
      kind: 'allOf',
      permissions: [
        { resource: 'log', action: 'restore' },
        { resource: 'log', action: 'read_users' },
        { resource: 'log', action: 'read_detail' },
        { resource: 'company_membership', action: permissionAction },
      ],
    },
    lang: input.lang,
  });

  const [assignment, existingRestore] = await Promise.all([
    AuthorizationAssignment.findOne({ companyId: input.companyId, userId: audit.targetUserId })
      .select('roleKey').lean().exec(),
    models.LogEvent.findOne({ relatedEventId: input.eventId, companyId: input.companyId }).select('_id').lean().exec(),
  ]);
  assertOrThrow(!existingRestore, 409, getServerTexts().ERR_LOG_RESTORE_ALREADY_APPLIED);

  const expectedRoleKey = audit.action === 'assign' || audit.action === 'change'
    ? audit.newRoleKey
    : undefined;
  const eligible = audit.action === 'revoke'
    ? !assignment && Boolean(audit.oldRoleKey)
    : Boolean(assignment && expectedRoleKey && assignment.roleKey === expectedRoleKey);
  const previewId = randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await models.LogRestorePreview.create({
    previewId,
    companyId: input.companyId,
    actorId: input.actorId,
    sourceId,
    targetUserId: String(audit.targetUserId),
    operation: audit.action,
    ...(audit.oldRoleKey ? { oldRoleKey: audit.oldRoleKey } : {}),
    ...(audit.newRoleKey ? { newRoleKey: audit.newRoleKey } : {}),
    ...(expectedRoleKey ? { expectedRoleKey } : {}),
    expiresAt,
  });
  return {
    previewId,
    eventId: input.eventId,
    companyId: input.companyId,
    expiresAt: expiresAt.toISOString(),
    modeOptions: eligible ? ['single'] : [],
    eligibleCount: eligible ? 1 : 0,
    conflictCount: eligible ? 0 : 1,
    rows: [{
      changeId: input.eventId,
      entity: { type: 'company_membership', id: String(audit.targetUserId) },
      field: 'roleKey',
      status: eligible ? 'eligible' : 'conflict',
    }],
  };
}

export async function confirmLogRestore(input: LogRestoreRequest & {
  companyId: string;
  actorId: string;
  eventId: string;
  lang?: string;
}): Promise<LogRestoreResult> {
  const { models } = await getCompanyLogModels(input.companyId);
  const preview = await models.LogRestorePreview.findOne({
    previewId: input.previewId,
    companyId: input.companyId,
    actorId: input.actorId,
    expiresAt: { $gt: new Date() },
  }).lean().exec();
  assertOrThrow(preview, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_PREVIEW_EXPIRED);
  assertOrThrow(
    preview.sourceId === input.eventId,
    409,
    getServerTexts(input.lang).ERR_LOG_RESTORE_PREVIEW_EXPIRED
  );
  assertOrThrow(input.mode === 'single', 400, getServerTexts(input.lang).ERR_LOG_RESTORE_UNAVAILABLE);

  const permissionAction = preview.operation === 'assign'
    ? 'delete'
    : preview.operation === 'change'
      ? 'update'
      : 'assign';
  await companyAuthorizationFacade.authorize({
    actorId: input.actorId,
    target: { kind: 'company', companyId: input.companyId },
    requirement: {
      kind: 'allOf',
      permissions: [
        { resource: 'log', action: 'restore' },
        { resource: 'log', action: 'read_users' },
        { resource: 'log', action: 'read_detail' },
        { resource: 'company_membership', action: permissionAction },
      ],
    },
    lang: input.lang,
  });

  const audit = await models.LogEvent.findOne({
    eventId: preview.sourceId,
    companyId: input.companyId,
    category: 'users',
  }).lean().exec();
  assertOrThrow(audit, 404, getServerTexts(input.lang).ERR_LOG_NOT_FOUND);
  assertOrThrow(!audit.relatedEventId, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_ALREADY_APPLIED);
  const retention = await models.LogRetention.findOne({ companyId: input.companyId }).lean().exec() ?? DEFAULT_RETENTION;
  assertOrThrow(new Date(audit.occurredAt) >= addMonths(new Date(), -retention.eventMonths), 404, getServerTexts(input.lang).ERR_LOG_NOT_FOUND);
  assertOrThrow(new Date(audit.occurredAt) >= addDays(new Date(), -retention.detailDays), 410, getServerTexts(input.lang).ERR_LOG_DETAIL_PURGED);

  const userId = String(preview.targetUserId);
  assertOrThrow(!(await models.LogEvent.exists({ companyId: input.companyId, relatedEventId: input.eventId })), 409, getServerTexts(input.lang).ERR_LOG_RESTORE_ALREADY_APPLIED);
  const claimedPreview = await models.LogRestorePreview.findOneAndDelete({
    previewId: input.previewId,
    companyId: input.companyId,
    actorId: input.actorId,
    expiresAt: { $gt: new Date() },
  }).lean().exec();
  assertOrThrow(claimedPreview, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_PREVIEW_EXPIRED);
  if (preview.operation === 'assign') {
    assertOrThrow(preview.expectedRoleKey, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_UNAVAILABLE);
    await removeCompanyAssignment(input.actorId, input.companyId, userId, input.lang, preview.expectedRoleKey, input.eventId);
  } else if (preview.operation === 'change') {
    assertOrThrow(preview.oldRoleKey, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_UNAVAILABLE);
    assertOrThrow(preview.expectedRoleKey, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_UNAVAILABLE);
    await setCompanyAssignment(
      input.actorId,
      input.companyId,
      userId,
      preview.oldRoleKey,
      input.lang,
      preview.expectedRoleKey,
      input.eventId
    );
  } else {
    assertOrThrow(preview.oldRoleKey, 409, getServerTexts(input.lang).ERR_LOG_RESTORE_UNAVAILABLE);
    await assignCompanyUsers(input.actorId, input.companyId, [userId], preview.oldRoleKey, input.lang, input.eventId);
  }

  return {
    eventId: input.eventId,
    mode: input.mode,
    appliedCount: 1,
    skippedCount: 0,
    rows: [{ changeId: input.eventId, status: 'applied' }],
  };
}

export function canRestoreLogMode(mode: LogRestoreMode) {
  return mode === 'single' || mode === 'allOrNothing' || mode === 'partial';
}

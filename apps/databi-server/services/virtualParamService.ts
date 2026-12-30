import mongoose from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import ExcelJS from 'exceljs';
import type {
  LogActor,
  LogChange,
  VirtualParam,
  VirtualParameterType,
  ITable,
  IParam,
  ITablexParamsSuggestions,
  LogicalRuleExpression,
  RenameVirtualParameterCategoryPayload,
  RenameVirtualParameterCategoryResult,
} from '@ikxvxn/databi-sharedtypes';
import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  COSTA_RICA_COUNTRY_CODE,
  CUSTOMER_COUNTRY_PARAM,
  CUSTOMER_CONTACT_EMAIL_PARAM,
  CUSTOMER_LOCATION_PARAM,
  CUSTOMER_TABLE_NAME,
  CUSTOMER_TYPE_PARAM,
  getSuggestedClientType,
  getTableAliasEntry,
  getTableValueAlias,
  requiresEmailFormat,
  VirtualPopulationMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import VirtualParamModel from '../models/virtualParamModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { AppError } from '../utils/appError.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getExternalDbOrThrow, getTableOrThrow } from './externalDbService.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { executeItemReferenceAggregate, getItemReferenceReadStages, getItemTypeReadFilter } from './itemTypeReadService.js';
import { buildSearchFilter } from './tableDataService.js';
import { getServerTexts } from '../i18n/index.js';
import { IMPORTED_AT_FIELD } from '../utils/importDateMetadata.js';
import { resolveOriginKey, getVisibleFieldNames } from '../utils/modelUtils.js';
import {
  loadWorkbookFromBuffer,
  getColumnIndexByName,
  getColumnIndexByAliasOrName,
  getAliasForColumnName,
  getExcelCellText,
  getTableSuggestion,
  styleHeaderCell,
} from '../utils/fileUtils.js';
import {
  validateDefaultValue,
  isValidExcelCellValue,
  normalizeEmailParamValue,
} from '../utils/paramValidationUtils.js';
import { GeoDataCache } from '../utils/geoDataCache.js';
import {
  buildAnyMissingRequiredParameterCondition,
  buildMissingRequiredParameterCondition,
  REQUIRED_PARAMETER_PROVIDER,
} from '../utils/requiredParameterUtils.js';
import { getRequiredParameterNamesForTable } from './companyRequiredParameterService.js';
import { isActiveCountryCode, listActiveCountryCodes } from './countryService.js';
import {
  getParamColumnStrategy,
  createBuildContext,
  buildParamColumns,
} from '../utils/excelColumnStrategies.js';
import type { TableSuggestionExt } from '../utils/fileUtils.js';
import { buildLogicalRuleSetStage, LogicalRuleError } from '../utils/logicalRuleCompiler.js';
import {
  getCalculatedLogicalRules,
  getSharedLogicalRuleParams,
  resolveLogicalRuleExpression,
} from '../utils/logicalRuleMetadata.js';
import { recordCompanyLog, runWithCompanyLogs, withCompanyLog } from './logService.js';
import type { CompanyLogInput } from './logService.js';
import { withCompanyLogAfterCommit } from './logService.js';
import { isResourceNameLabel } from '../utils/logSafety.js';
import { bumpCompanyReportDataRevision } from '../reports/reportExecutionCache.js';

const TEMPLATE_ROW_LIMIT = 500000;
const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';
const CUSTOMER_TEXT_PARAMETER_TYPE = 'text';
const CUSTOMER_TABLE_NAME_NORMALIZED = CUSTOMER_TABLE_NAME.toLowerCase();

export interface VirtualParamAuditContext {
  actorId?: string;
  correlationId?: string;
  lang?: string;
  suppressLog?: boolean;
}

const VIRTUAL_PARAM_AUDIT_FIELDS = [
  ['name', 'name'],
  ['parameterType', 'type'],
  ['populationMethod', 'populationMethod'],
  ['syncMethod', 'syncMethod'],
  ['categories', 'categories'],
  ['discreteCount', 'discreteCount'],
  ['defaultValue', 'defaultValue'],
  ['expression', 'expression'],
  ['status', 'status'],
] as const;

function virtualParamChanges(
  before: Partial<VirtualParam> | null,
  after: Partial<VirtualParam> | null
): LogChange[] {
  const beforeRecord = before as unknown as Record<string, unknown> | null;
  const afterRecord = after as unknown as Record<string, unknown> | null;
  return VIRTUAL_PARAM_AUDIT_FIELDS.flatMap(([source, field]) => {
    const hasBefore = Boolean(
      beforeRecord && source in beforeRecord && beforeRecord[source] !== undefined
    );
    const hasAfter = Boolean(
      afterRecord && source in afterRecord && afterRecord[source] !== undefined
    );
    const beforeValue = hasBefore ? beforeRecord![source] : undefined;
    const afterValue = hasAfter ? afterRecord![source] : undefined;
    if (!hasBefore && !hasAfter) return [];
    if (hasBefore && hasAfter && isDeepStrictEqual(beforeValue, afterValue)) return [];
    return [
      {
        id: field,
        field,
        ...(hasBefore ? { before: beforeValue } : {}),
        ...(hasAfter ? { after: afterValue } : {}),
      },
    ];
  });
}

async function getDataImportAuditInput(
  externalDbId: string,
  tableName: string,
  context: VirtualParamAuditContext = {}
): Promise<CompanyLogInput & { category: 'data' }> {
  const externalDb = await ExternalDb.findById(externalDbId)
    .select('companyId name typeOfOrigin')
    .lean<{ companyId?: unknown; name?: string; typeOfOrigin?: string } | null>()
    .exec();
  assertOrThrow(externalDb?.companyId, 500, getServerTexts(context.lang).ERR_COMPANY_NOT_FOUND);
  const alias = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    context.lang
  );
  return {
    companyId: String(externalDb.companyId),
    category: 'data',
    actionCode: 'data_record.imported',
    result: 'success',
    actor: context.actorId
      ? { type: 'user', id: context.actorId }
      : { type: 'system' },
    correlationId: context.correlationId,
    entity: { type: 'data_record' },
    context: {
      dataSource: {
        type: 'data_source',
        id: externalDbId,
        ...(externalDb.name ? { label: externalDb.name } : {}),
      },
      table: alias?.alias ?? tableName,
    },
    logWithoutChanges: true,
  };
}

async function withVirtualParamAudit<T extends Pick<VirtualParam, 'id' | 'externalDbId' | 'tableName' | 'name'>>(
  externalDbId: string,
  action: 'created' | 'updated' | 'deleted',
  context: VirtualParamAuditContext,
  mutate: (session: mongoose.ClientSession) => Promise<T>,
  changes: (result: T) => LogChange[]
): Promise<T> {
  const externalDb = await ExternalDb.findById(externalDbId)
    .select('companyId name')
    .lean<{ companyId?: unknown; name?: string } | null>()
    .exec();
  if (context.suppressLog) {
    const result = await runWithCompanyLogs(mutate);
    if (externalDb?.companyId) {
      await bumpCompanyReportDataRevision(String(externalDb.companyId));
    }
    return result;
  }
  assertOrThrow(externalDb?.companyId, 500, getServerTexts().ERR_COMPANY_NOT_FOUND);
  const companyId = String(externalDb.companyId);
  const actor: LogActor = context.actorId
    ? { type: 'user', id: context.actorId }
    : { type: 'system' };
  const result = await withCompanyLogAfterCommit(result => {
    const changesForResult = changes(result);
    if (!changesForResult.length) return null;
    return {
      companyId,
      category: 'parameters',
      actionCode: `virtual_parameter.${action}`,
      result: 'success',
      actor,
      correlationId: context.correlationId,
      entity: { type: 'virtual_parameter', id: result.id, label: result.name },
      context: {
        dataSource: {
          type: 'data_source',
          id: externalDbId,
          ...(externalDb.name ? { label: externalDb.name } : {}),
        },
        table: result.tableName,
      },
      changes: changesForResult,
    };
  }, mutate);
  await bumpCompanyReportDataRevision(companyId);
  return result;
}

function getDefaultParamsWithCustomerConsolidation(
  defaultParams: Array<Partial<VirtualParam>>,
  tableName: string
): Array<Partial<VirtualParam>> {
  if (
    tableName.trim().toLowerCase() !== CUSTOMER_TABLE_NAME_NORMALIZED ||
    defaultParams.some(param => param.name === CONSOLIDATED_CUSTOMER_PARAM)
  ) {
    return defaultParams;
  }
  return [
    ...defaultParams,
    {
      name: CONSOLIDATED_CUSTOMER_PARAM,
      parameterType: CUSTOMER_TEXT_PARAMETER_TYPE,
      populationMethod: 'excel',
    },
  ];
}

function matchesParamName(actualName: string, expectedName: string): boolean {
  return actualName.trim().toLowerCase() === expectedName.toLowerCase();
}

type DefaultParamConfig = {
  name: string;
  parameterType: VirtualParameterType;
  populationMethod?: string;
  categories?: string[];
  discreteCount?: number;
};

function validateLogicalRule(
  populationMethod: VirtualParam['populationMethod'],
  expression: LogicalRuleExpression | undefined,
  externalDbId: string,
  tableName: string
): void {
  if (populationMethod !== VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule]) {
    return;
  }
  assertOrThrow(expression, 400, 'logical_rule requiere una expresión');
  try {
    buildLogicalRuleSetStage(new Map([['__validation__', expression]]), {
      databaseId: externalDbId,
      tableName,
    });
  } catch (error) {
    if (error instanceof LogicalRuleError) {
      assertOrThrow(false, 400, error.message);
    }
    throw error;
  }
}

function getEffectiveDefaultParams(
  defaultParams: Array<Partial<VirtualParam>>,
  persistedParams: VirtualParam[]
): DefaultParamConfig[] {
  const persistedByName = new Map(persistedParams.map(param => [param.name, param]));

  return defaultParams.flatMap(defaultParam => {
    if (
      !defaultParam.name ||
      !defaultParam.parameterType ||
      defaultParam.populationMethod !==
        VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.excel]
    ) {
      return [];
    }

    const persistedParam = persistedByName.get(defaultParam.name);
    const categories =
      defaultParam.parameterType === 'category' && persistedParam?.categories?.length
        ? persistedParam.categories
        : defaultParam.categories;

    return [
      {
        name: defaultParam.name,
        parameterType: defaultParam.parameterType,
        populationMethod: defaultParam.populationMethod,
        categories,
        discreteCount: defaultParam.discreteCount,
      },
    ];
  });
}

interface ImportedParameterValue {
  rowKey: unknown;
  sourceRow: number;
  parameterId: string;
  parameterName: string;
  value: unknown;
}

interface PreparedImportedParameterValues {
  operations: Parameters<mongoose.Model<Record<string, unknown>>['bulkWrite']>[0];
  changes: Array<LogChange & { groupId: string }>;
  resourceCount: number;
}

interface ImportedParameterFailure {
  name: string;
  message: string;
}

function rejectedImportedParameterChange(
  parameterId: string,
  parameterName: string,
  sourceRow: number | 'file',
  index: number,
  parameterAliases?: Record<string, string>
): LogChange & { groupId: string } {
  return {
    id: `rejected:${index}`,
    groupId: sourceRow === 'file' ? 'excel-file' : `excel-row:${sourceRow}`,
    entity: { type: 'virtual_parameter_value', id: parameterId },
    field: 'value',
    label: getAliasForColumnName(parameterAliases, parameterName) ?? parameterName,
    outcome: 'rejected',
  };
}

function rejectedAttemptedChange(
  change: LogChange & { groupId: string },
  index: number
): LogChange & { groupId: string } {
  return {
    id: `rejected:${index}`,
    groupId: change.groupId,
    ...(change.entity ? {
      entity: {
        type: change.entity.type,
        ...(change.entity.id ? { id: change.entity.id } : {}),
      },
    } : {}),
    field: change.field,
    ...(change.label ? { label: change.label } : {}),
    outcome: 'rejected',
  };
}

const failedBulkImportChanges = new WeakMap<object, readonly (LogChange & { groupId?: string })[]>();

function importKey(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toHexString' in value &&
    typeof value.toHexString === 'function'
  ) {
    return `objectId:${value.toHexString()}`;
  }
  return `${typeof value}:${JSON.stringify(value) ?? String(value)}`;
}

export function getRecordNameField(
  table: ITable,
  fieldAliases?: Record<string, string>,
  parameterAliases?: Record<string, string>
) {
  return table.params?.find(param => {
    if (param.isKey) return false;
    const configuredLabel = param.alias ?? fieldAliases?.[param.name] ?? parameterAliases?.[param.name];
    return isResourceNameLabel(configuredLabel ?? param.name);
  })?.name;
}

function recordName(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

async function prepareImportedParameterValues(
  dataModel: mongoose.Model<Record<string, unknown>>,
  uniqueKeyName: string,
  updates: ImportedParameterValue[],
  displayNameField?: string,
  parameterAliases?: Record<string, string>
): Promise<PreparedImportedParameterValues> {
  const deduplicated = new Map<string, ImportedParameterValue>();
  for (const update of updates) {
    deduplicated.set(JSON.stringify([importKey(update.rowKey), update.parameterName]), update);
  }
  const effectiveUpdates = [...deduplicated.values()];
  const updatedRecordNames = new Map<string, unknown>();
  if (displayNameField) {
    for (const update of effectiveUpdates) {
      if (update.parameterName === displayNameField) {
        updatedRecordNames.set(importKey(update.rowKey), update.value);
      }
    }
  }
  const projection = Object.fromEntries(
    [uniqueKeyName, ...(displayNameField ? [displayNameField] : []),
      ...new Set(effectiveUpdates.map(update => update.parameterName))].map(field => [
      field,
      1,
    ])
  );
  const rows = new Map<string, Record<string, unknown>>();
  const uniqueKeys = [
    ...new Map(effectiveUpdates.map(update => [importKey(update.rowKey), update.rowKey])).values(),
  ];
  for (let index = 0; index < uniqueKeys.length; index += 500) {
    const keys = uniqueKeys.slice(index, index + 500);
    const batch = await dataModel.collection
      .find({ [uniqueKeyName]: { $in: keys } }, { projection: { _id: 0, ...projection } })
      .toArray();
    for (const row of batch)
      rows.set(importKey(row[uniqueKeyName]), row as Record<string, unknown>);
  }

  const operations: PreparedImportedParameterValues['operations'] = [];
  const changes: Array<LogChange & { groupId: string }> = [];
  const changedRows = new Set<string>();
  for (const update of effectiveUpdates) {
    const row = rows.get(importKey(update.rowKey));
    if (!row) continue;
    const hasBefore = Object.prototype.hasOwnProperty.call(row, update.parameterName);
    const before = hasBefore ? row[update.parameterName] : undefined;
    if (hasBefore && isDeepStrictEqual(before, update.value)) continue;
    const filter: Record<string, unknown> = {
      [uniqueKeyName]: update.rowKey,
      [update.parameterName]: hasBefore ? { $eq: before } : { $exists: false },
    };
    operations.push({
      updateOne: {
        filter,
        update: { $set: { [update.parameterName]: update.value } },
        upsert: false,
      },
    });
    changedRows.add(importKey(update.rowKey));
    const rowKey = importKey(update.rowKey);
    const rowName = displayNameField && updatedRecordNames.has(rowKey)
      ? updatedRecordNames.get(rowKey)
      : displayNameField ? row[displayNameField] : undefined;
    const resourceLabel = recordName(rowName);
    changes.push({
      id: `${update.parameterId}:${changes.length}`,
      groupId: `excel-row:${update.sourceRow}`,
      entity: {
        type: 'virtual_parameter_value',
        id: update.parameterId,
        ...(resourceLabel ? { label: resourceLabel } : {}),
      },
      field: 'value',
      label: getAliasForColumnName(parameterAliases, update.parameterName) ?? update.parameterName,
      ...(hasBefore ? { before } : {}),
      after: update.value,
    });
  }

  return { operations, changes, resourceCount: changedRows.size };
}

async function applyImportedParameterValues(
  dataModel: mongoose.Model<Record<string, unknown>>,
  session: mongoose.ClientSession,
  prepared: PreparedImportedParameterValues
): Promise<LogChange[]> {
  if (!prepared.operations.length) return prepared.changes;
  const result = await dataModel.bulkWrite(prepared.operations, { strict: false, session });
  if (result.matchedCount !== prepared.operations.length) {
    throw new AppError(getServerTexts().VIRTUALPARAM_EXCEL_CONCURRENT_CHANGE, 409);
  }
  return prepared.changes;
}

interface TenantModelContext {
  externalDb: Awaited<ReturnType<typeof getExternalDbOrThrow>>;
  table: ITable;
  tenantConn: mongoose.Connection;
  registry: DynamicModelRegistry;
  collectionName: string;
  dataModel: mongoose.Model<Record<string, unknown>>;
}

/**
 * Resuelve el modelo de datos dinámico en la BD del tenant dueño de la fuente
 * de datos. Centraliza el enrutamiento multi-tenant para todas las operaciones
 * que tocan la colección física de datos.
 */
export async function resolveTenantModel(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<TenantModelContext> {
  const t = getServerTexts(lang);
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const table = getTableOrThrow(externalDb, tableName, lang);

  const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
  assertOrThrow(company?.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  const tenantConn = getTenantConnection(company!.dataDbName as string);
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName(tableName, externalDbId);
  const dataModel = registry.getDynamicModel(tenantConn, collectionName, table.params);

  return { externalDb, table, tenantConn, registry, collectionName, dataModel };
}

/**
 * Filtra las columnas físicas de una tabla a las visibles en el cliente (mismo criterio
 * que el DataViewer). Si ninguna quedó marcada como visible en sharedtypes (catálogo aún
 * sin curar para esa tabla), se muestran todas para no dejar el Excel vacío.
 */
function filterVisibleTableColumns<T extends { key: string }>(
  columns: T[],
  typeOfOrigin: string | undefined,
  tableName: string
): T[] {
  const visibleNames = getVisibleFieldNames(typeOfOrigin, tableName);
  if (visibleNames.size === 0) return columns;
  const curated = columns.filter(c => visibleNames.has(c.key));
  return curated.length > 0 ? curated : columns;
}

/** Construye las columnas físicas de la tabla, aplicando alias de sharedtypes (fallback: alias propio o nombre). */
function buildAliasedTableColumns(
  table: ITable,
  typeOfOrigin: string | undefined,
  tableName: string,
  lang?: string
): Array<{ header: string; key: string; width: number }> {
  const origin = resolveOriginKey(typeOfOrigin);
  const aliasEntry = getTableAliasEntry(origin, tableName, lang);

  const columns = (table.params ?? []).map((p: IParam) => ({
    header: getAliasForColumnName(aliasEntry?.fields, p.name, p.alias ?? p.name),
    key: p.name,
    width: 20,
  }));

  return filterVisibleTableColumns(columns, typeOfOrigin, tableName);
}

/**
 * Invalida el cache del modelo dinámico en la BD del tenant (best-effort).
 * Se usa tras crear/actualizar/eliminar un VirtualParam para que el esquema
 * dinámico refleje la nueva columna.
 */
async function invalidateTenantCache(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<void> {
  try {
    const externalDb = await getExternalDbOrThrow(externalDbId, lang);
    const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
    if (!company?.dataDbName) return;

    const tenantConn = getTenantConnection(company.dataDbName as string);
    const registry = DynamicModelRegistry.getInstance();
    const collectionName = registry.getCollectionName(tableName, externalDbId);
    registry.removeModel(tenantConn, collectionName);
  } catch (err) {
    console.warn(
      '[virtualParam] No se pudo invalidar el cache del esquema dinámico:',
      (err as Error).message
    );
  }
}

/**
 * Crea un nuevo VirtualParam de forma transaccional en la BD central:
 * inserta el documento y añade su ID a virtualParamIds de la tabla.
 * Luego invalida el cache del esquema dinámico del tenant.
 * NOTA: las validaciones de payload se hacen en el controller.
 */
export const createVirtualParam = async (
  payload: Partial<VirtualParam>,
  lang?: string,
  auditContext?: VirtualParamAuditContext
): Promise<VirtualParam> => {
  const t = getServerTexts(lang);
  assertOrThrow(
    payload.name !== IMPORTED_AT_FIELD && payload.name !== AMOUNT_IN_BASE_CURRENCY_FIELD,
    400,
    t.VIRTUALPARAM_RESERVED_IMPORT_DATE
  );

  validateLogicalRule(
    payload.populationMethod as VirtualParam['populationMethod'],
    payload.expression,
    String(payload.externalDbId),
    String(payload.tableName)
  );

  // Si ya existe un parámetro con la misma identidad (externalDbId + tableName + name),
  // reutilizarlo cuando aún no se ha finalizado ('configuring'/'error'): esto permite
  // reintentar la configuración o volver a subir el Excel sin chocar con el índice único.
  const existing = await VirtualParamModel.findOne({
    externalDbId: payload.externalDbId,
    tableName: payload.tableName,
    name: payload.name,
  }).exec();

  if (existing) {
    // Permitir reutilizar parámetros que aún se están configurando, que tienen error, o que están en 'running'
    // HP: puede usarse el objeto que contiene los estados validos en vez de estar usando el texto. odio esto y siempre es lo mismop.
    const reusableStates: VirtualParam['status'][] = ['configuring', 'error', 'running'];
    assertOrThrow(reusableStates.includes(existing.status), 409, t.VIRTUALPARAM_DUPLICATE_NAME);

    const {
      externalDbId: _ignoredDb,
      tableName: _ignoredTable,
      name: _ignoredName,
      ...safeUpdates
    } = payload;

    const reusedParam = await withVirtualParamAudit(
      String(payload.externalDbId),
      'updated',
      auditContext ?? {},
      async session => {
        const updated = await VirtualParamModel.findByIdAndUpdate(
          existing._id,
          { ...safeUpdates, status: 'configuring', errorMessage: undefined },
          { new: true, session }
        ).exec();
        assertOrThrow(updated, 404, t.VIRTUALPARAM_NOT_FOUND);
        return updated;
      },
      updated => virtualParamChanges(existing, updated)
    );

    await invalidateTenantCache(String(payload.externalDbId), payload.tableName as string, lang);
    return reusedParam;
  }

  const createdParam = await withVirtualParamAudit(
    String(payload.externalDbId),
    'created',
    auditContext ?? {},
    async session => {
      const [virtualParam] = await VirtualParamModel.create(
        [{ ...payload, status: 'configuring' }],
        { session }
      );

      await ExternalDb.updateOne(
        { _id: payload.externalDbId, 'tables.name': payload.tableName },
        { $push: { 'tables.$.virtualParamIds': virtualParam._id } },
        { session }
      );
      return virtualParam;
    },
    virtualParam => virtualParamChanges(null, virtualParam)
  );

  await invalidateTenantCache(String(payload.externalDbId), payload.tableName as string, lang);
  return createdParam;
};

/**
 * Obtiene un VirtualParam por ID.
 */
export const getVirtualParamById = async (id: string, lang?: string) => {
  const t = getServerTexts(lang);
  const virtualParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(
    virtualParam &&
      virtualParam.name !== IMPORTED_AT_FIELD &&
      virtualParam.name !== AMOUNT_IN_BASE_CURRENCY_FIELD,
    404,
    t.VIRTUALPARAM_NOT_FOUND
  );
  return virtualParam;
};

/**
 * Obtiene todos los VirtualParams de una tabla específica.
 */
export const getVirtualParamsByTable = async (
  externalDbId: string,
  tableName: string,
  typeOfOrigin?: string,
  lang?: string
) => {
  const [storedVirtualParams, resolvedTypeOfOrigin] = await Promise.all([
    VirtualParamModel.find({ externalDbId, tableName }).exec(),
    typeOfOrigin === undefined
      ? ExternalDb.findById(externalDbId).select('typeOfOrigin').lean().exec()
      : Promise.resolve(undefined),
  ]);
  const origin =
    typeOfOrigin ??
    String(
      (resolvedTypeOfOrigin as { typeOfOrigin?: unknown } | null | undefined)?.typeOfOrigin ?? ''
    );
  const virtualParams = storedVirtualParams.filter(
    param => param.name !== IMPORTED_AT_FIELD && param.name !== AMOUNT_IN_BASE_CURRENCY_FIELD
  );
  if (tableName.trim().toLowerCase() === CUSTOMER_TABLE_NAME_NORMALIZED) {
    const t = getServerTexts(lang);
    for (const [name, failureMessage] of [
      [CONSOLIDATED_CUSTOMER_PARAM, t.VIRTUALPARAM_CONSOLIDATED_PREPARE_FAILED],
      [CUSTOMER_CONTACT_EMAIL_PARAM, t.VIRTUALPARAM_CONTACT_EMAIL_PREPARE_FAILED],
    ] as const) {
      const param = await ensureCustomerTextParam(externalDbId, tableName, name, failureMessage);
      if (!virtualParams.some(existing => existing.name === name)) virtualParams.push(param);
    }
  }
  const logicalExpressions = new Map(
    getSharedLogicalRuleParams(origin, tableName).map(param => [param.name, param.expression])
  );

  return virtualParams.map(param => {
    if (param.populationMethod === 'logical_rule') {
      const fallback = logicalExpressions.get(param.name);
      const expression = param.expression
        ? resolveLogicalRuleExpression(param.name, param.expression, fallback)
        : fallback;
      if (expression && expression !== param.expression) param.set('expression', expression);
    }
    return param;
  });
};

async function ensureCustomerTextParam(
  externalDbId: string,
  tableName: string,
  name: string,
  failureMessage: string
) {
  try {
    const param = await VirtualParamModel.findOneAndUpdate(
      { externalDbId, tableName, name },
      {
        $setOnInsert: {
          externalDbId,
          tableName,
          name,
          parameterType: CUSTOMER_TEXT_PARAMETER_TYPE,
          populationMethod: VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.excel],
          status: 'configuring',
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).exec();

    assertOrThrow(param, 500, failureMessage);
    await ExternalDb.updateOne(
      { _id: externalDbId, 'tables.name': tableName },
      { $addToSet: { 'tables.$.virtualParamIds': String(param._id) } }
    ).exec();
    return param;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const existing = await VirtualParamModel.findOne({ externalDbId, tableName, name }).exec();
    assertOrThrow(existing, 500, failureMessage);
    return existing;
  }
}

/**
 * Obtiene todos los VirtualParams de una base de datos externa.
 */
export const getVirtualParamsByDb = async (externalDbId: string) => {
  const virtualParams = await VirtualParamModel.find({ externalDbId }).exec();
  return virtualParams.filter(
    param => param.name !== IMPORTED_AT_FIELD && param.name !== AMOUNT_IN_BASE_CURRENCY_FIELD
  );
};

/**
 * Obtiene los parámetros de varias fuentes en una sola consulta.
 */
export const getVirtualParamsByDbs = async (externalDbIds: string[]) => {
  const virtualParams = await VirtualParamModel.find({ externalDbId: { $in: externalDbIds } }).exec();
  return virtualParams.filter(
    param => param.name !== IMPORTED_AT_FIELD && param.name !== AMOUNT_IN_BASE_CURRENCY_FIELD
  );
};

/**
 * Actualiza un VirtualParam.
 * Reglas según estado:
 * - 'initializing' | 'running' | 'deleting': solo defaultValue, status y errorMessage.
 * - 'configuring' | 'error': cualquier campo excepto externalDbId, tableName y name.
 * Valida que el defaultValue cumpla las restricciones de tipo e invalida el cache.
 */
export const updateVirtualParam = async (
  id: string,
  updates: Partial<VirtualParam>,
  lang?: string,
  auditContext?: VirtualParamAuditContext
) => {
  const t = getServerTexts(lang);

  const currentParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(currentParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  // No permitir cambiar la identidad única.
  const {
    externalDbId: _ignoredDb,
    tableName: _ignoredTable,
    name: _ignoredName,
    ...safeUpdates
  } = updates;

  const restrictedStates = ['initializing', 'running', 'deleting'];

  validateLogicalRule(
    (updates.populationMethod ?? currentParam.populationMethod) as VirtualParam['populationMethod'],
    updates.expression ?? currentParam.expression,
    String(currentParam.externalDbId),
    currentParam.tableName
  );

  if (restrictedStates.includes(currentParam!.status)) {
    const allowedFields = ['defaultValue', 'syncMethod', 'status', 'errorMessage'];
    const filteredUpdates: Partial<VirtualParam> = {};
    for (const key of Object.keys(safeUpdates)) {
      if (allowedFields.includes(key)) {
        (filteredUpdates as Record<string, unknown>)[key] = (
          safeUpdates as Record<string, unknown>
        )[key];
      }
    }

    if ('defaultValue' in filteredUpdates && filteredUpdates.defaultValue !== undefined) {
      validateDefaultValue(
        filteredUpdates.defaultValue,
        currentParam!.parameterType,
        currentParam!.categories,
        currentParam!.discreteCount,
        lang
      );
    }

    const updatedParam = await withVirtualParamAudit(
      String(currentParam.externalDbId),
      'updated',
      auditContext ?? {},
      async session => {
        const updated = await VirtualParamModel.findByIdAndUpdate(
          id,
          { $set: filteredUpdates, $inc: { revision: 1 } },
          { new: true, session }
        ).exec();
        assertOrThrow(updated, 404, t.VIRTUALPARAM_NOT_FOUND);
        return updated;
      },
      updated => virtualParamChanges(currentParam, updated)
    );
    return updatedParam;
  }

  // Estados 'configuring' y 'error': actualizaciones más amplias.
  if ('defaultValue' in safeUpdates && safeUpdates.defaultValue !== undefined) {
    validateDefaultValue(
      safeUpdates.defaultValue,
      (updates.parameterType || currentParam!.parameterType) as VirtualParam['parameterType'],
      updates.categories || currentParam!.categories,
      updates.discreteCount || currentParam!.discreteCount,
      lang
    );
  }

  const updatedParam = await withVirtualParamAudit(
    String(currentParam.externalDbId),
    'updated',
    auditContext ?? {},
    async session => {
      const updated = await VirtualParamModel.findByIdAndUpdate(
        id,
        { $set: safeUpdates, $inc: { revision: 1 } },
        { new: true, session }
      ).exec();
      assertOrThrow(updated, 404, t.VIRTUALPARAM_NOT_FOUND);
      return updated;
    },
    updated => virtualParamChanges(currentParam, updated)
  );

  await invalidateTenantCache(String(updatedParam!.externalDbId), updatedParam!.tableName, lang);
  return updatedParam;
};

function replaceCategoryDefault(value: unknown, oldValue: string, newValue: string): { value: unknown; changed: boolean } {
  if (typeof value === 'string') {
    return value.trim() === oldValue
      ? { value: newValue, changed: true }
      : { value, changed: false };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map(item => {
      const replacement = replaceCategoryDefault(item, oldValue, newValue);
      changed ||= replacement.changed;
      return replacement.value;
    });
    return { value: next, changed };
  }
  return { value, changed: false };
}

function replaceCategoryLiteral(expression: string | undefined, oldValue: string, newValue: string) {
  if (!expression) return { value: expression, changed: false };
  const escaped = oldValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(['"])${escaped}\\1`, 'g');
  let changed = false;
  const value = expression.replace(pattern, (_match, quote: string) => {
    changed = true;
    return `${quote}${newValue}${quote}`;
  });
  return { value, changed };
}

type TenantCategoryChange = {
  dataModel: mongoose.Model<Record<string, unknown>>;
  registry: DynamicModelRegistry;
  tenantConn: mongoose.Connection;
  collectionName: string;
  fields: Array<{
    id: mongoose.Types.ObjectId;
    path: string;
    previous: string;
  }>;
};

/**
 * Renames one category value in the selected connection's parameter metadata and tenant rows.
 * Tenant writes are preflighted and compensated if the central optimistic update fails.
 */
export const renameVirtualParameterCategory = async (
  id: string,
  payload: RenameVirtualParameterCategoryPayload,
  lang?: string,
  auditContext: VirtualParamAuditContext = {}
): Promise<RenameVirtualParameterCategoryResult> => {
  const t = getServerTexts(lang);
  const oldValue = payload.oldValue.trim();
  const newValue = payload.newValue.trim();
  assertOrThrow(oldValue !== newValue, 400, t.VIRTUALPARAM_CATEGORY_RENAME_SAME_VALUE);

  const sourceParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(sourceParam, 404, t.VIRTUALPARAM_NOT_FOUND);
  const sourceExternalDb = await ExternalDb.findById(sourceParam.externalDbId)
    .select('_id companyId name typeOfOrigin')
    .lean<{ _id: unknown; companyId: unknown; name?: string; typeOfOrigin?: unknown } | null>()
    .exec();
  assertOrThrow(sourceExternalDb, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
  const sourceAliasEntry = getTableAliasEntry(
    resolveOriginKey(String(sourceExternalDb.typeOfOrigin ?? '')),
    sourceParam.tableName,
    lang
  );

  const sourceCategories = sourceParam.categories ?? [];
  assertOrThrow(
    sourceCategories.some(category => category.trim() === oldValue),
    404,
    t.VIRTUALPARAM_CATEGORY_NOT_FOUND
  );

  assertOrThrow(
    !sourceCategories.some(category => category.trim() === newValue && category.trim() !== oldValue),
    409,
    t.VIRTUALPARAM_CATEGORY_RENAME_COLLISION
  );

  const tenantChanges: TenantCategoryChange[] = [];
  let updatedRecords = 0;
  try {
    const { dataModel, registry, tenantConn, collectionName } = await resolveTenantModel(
      String(sourceParam.externalDbId),
      sourceParam.tableName,
      lang
    );
    const nestedParameterPath = `virtualParams.${sourceParam.name}`;
    const recordFilter = {
      $or: [
        { [sourceParam.name]: { $type: 'string' } },
        { [nestedParameterPath]: { $type: 'string' } },
      ],
    };
    const records = await dataModel.collection
      .find(recordFilter, {
        projection: {
          _id: 1,
          [sourceParam.name]: 1,
          [nestedParameterPath]: 1,
        },
      })
      .toArray();
    const fields = records.flatMap(record => {
      const matchingFields: TenantCategoryChange['fields'] = [];
      const rootValue = record[sourceParam.name];
      if (typeof rootValue === 'string' && rootValue.trim() === oldValue) {
        matchingFields.push({
          id: record._id as mongoose.Types.ObjectId,
          path: sourceParam.name,
          previous: rootValue,
        });
      }
      const nestedValues = record.virtualParams as Record<string, unknown> | undefined;
      const nestedValue = nestedValues?.[sourceParam.name];
      if (typeof nestedValue === 'string' && nestedValue.trim() === oldValue) {
        matchingFields.push({
          id: record._id as mongoose.Types.ObjectId,
          path: nestedParameterPath,
          previous: nestedValue,
        });
      }
      return matchingFields;
    });
    tenantChanges.push({ dataModel, registry, tenantConn, collectionName, fields });
    if (fields.length > 0) {
      const update = await dataModel.collection.bulkWrite(
        fields.map(field => ({
          updateOne: {
            filter: { _id: field.id, [field.path]: field.previous },
            update: { $set: { [field.path]: newValue } },
            upsert: false,
          },
        })),
        { ordered: true }
      );
      assertOrThrow(update.matchedCount === fields.length, 409, t.VIRTUALPARAM_CATEGORY_RENAME_CONCURRENT_DATA);
      updatedRecords += new Set(fields.map(field => String(field.id))).size;
    }

    const expectedSourceRevision =
      typeof sourceParam.get('revision') === 'number'
        ? sourceParam.get('revision')
        : Number(sourceParam.get('__v') ?? 0);
    assertOrThrow(payload.expectedRevision === expectedSourceRevision, 409, t.VIRTUALPARAM_STALE);

    let result: RenameVirtualParameterCategoryResult;
    await runWithCompanyLogs(async (session, addEvent) => {
      let updatedParameters = 0;
      let updatedDefaults = 0;
      let updatedLogicalRules = 0;
      const categories = sourceParam.categories ?? [];
      const nextCategories = categories.map(category =>
        category.trim() === oldValue ? newValue : category
      );
      const defaultReplacement = replaceCategoryDefault(sourceParam.defaultValue, oldValue, newValue);
      const expressionReplacement = replaceCategoryLiteral(sourceParam.expression, oldValue, newValue);
      const update = await VirtualParamModel.updateOne(
        {
          _id: sourceParam._id,
          $or: [{ revision: expectedSourceRevision }, { revision: { $exists: false } }],
        },
        {
          $set: {
            categories: nextCategories,
            ...(defaultReplacement.changed ? { defaultValue: defaultReplacement.value } : {}),
            ...(expressionReplacement.changed ? { expression: expressionReplacement.value } : {}),
          },
          $inc: { revision: 1 },
        },
        { session }
      ).exec();
      assertOrThrow(update.matchedCount === 1, 409, t.VIRTUALPARAM_STALE);
      updatedParameters = 1;
      if (defaultReplacement.changed) updatedDefaults = 1;
      if (expressionReplacement.changed) updatedLogicalRules = 1;

      const nextRevision = expectedSourceRevision + 1;
      result = {
        parameterId: String(sourceParam._id),
        tableName: sourceParam.tableName,
        parameterName: sourceParam.name,
        oldValue,
        newValue,
        affectedConnections: 1,
        updatedParameters,
        updatedRecords,
        updatedDefaults,
        updatedLogicalRules,
        updatedRequiredParameterRules: 0,
        revision: nextRevision,
      };
      addEvent({
        companyId: String(sourceExternalDb.companyId),
        category: 'parameters',
        actionCode: 'virtual_parameter.category_renamed',
        result: 'success',
        actor: auditContext.actorId ? { type: 'user', id: auditContext.actorId } : { type: 'system' },
        entity: { type: 'virtual_parameter', id: String(sourceParam._id), label: sourceParam.name },
        context: {
          dataSource: {
            type: 'data_source',
            id: String(sourceParam.externalDbId),
            ...(sourceExternalDb.name ? { label: sourceExternalDb.name } : {}),
          },
          table: sourceAliasEntry?.alias ?? sourceParam.tableName,
        },
        changes: [{ id: 'category', field: 'category', before: oldValue, after: newValue }],
        correlationId: auditContext.correlationId,
      });
      return result;
    });

    for (const change of tenantChanges) {
      change.registry.removeModel(change.tenantConn, change.collectionName);
    }
    await bumpCompanyReportDataRevision(String(sourceExternalDb.companyId));
    return result!;
  } catch (error) {
    for (const change of tenantChanges.reverse()) {
      for (const field of change.fields) {
        await change.dataModel.collection.updateOne(
          { _id: field.id, [field.path]: newValue },
          { $set: { [field.path]: field.previous } }
        );
      }
    }
    throw error;
  }
};

/**
 * Elimina un VirtualParam.
 * 1. Transacción en la BD central: deleteOne + $pull de virtualParamIds.
 * 2. $unset de la columna física en la colección del tenant (best-effort, otra conexión).
 * 3. Invalida el cache del esquema dinámico.
 */
export const deleteVirtualParam = async (
  id: string,
  lang?: string,
  auditContext?: VirtualParamAuditContext
) => {
  const t = getServerTexts(lang);

  const virtualParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  const deletedParam = await withVirtualParamAudit(
    String(virtualParam.externalDbId),
    'deleted',
    auditContext ?? {},
    async session => {
      await VirtualParamModel.deleteOne({ _id: virtualParam!._id }, { session });
      await ExternalDb.updateOne(
        { _id: virtualParam!.externalDbId, 'tables.name': virtualParam!.tableName },
        { $pull: { 'tables.$.virtualParamIds': virtualParam!._id } },
        { session }
      );
      return virtualParam;
    },
    () => virtualParamChanges(virtualParam, null)
  );

  // Remover la columna física en la BD del tenant (conexión distinta, sin transacción cruzada).
  try {
    const { dataModel, tenantConn, registry, collectionName } = await resolveTenantModel(
      String(virtualParam!.externalDbId),
      virtualParam!.tableName,
      lang
    );
    await dataModel.updateMany({}, { $unset: { [virtualParam!.name]: '' } }, { strict: false });
    registry.removeModel(tenantConn, collectionName);
  } catch (err) {
    console.warn(
      '[virtualParam] No se pudo limpiar la columna física del parámetro:',
      (err as Error).message
    );
  }

  return deletedParam;
};

/**
 * Genera un Excel con los datos actuales de la tabla y columna(s) extra para
 * que el usuario rellene el parámetro.
 * - Para tipos con lista (category, numeric_discrete): dropdown inline.
 */
export const generateParameterTemplate = async (
  externalDbId: string,
  tableName: string,
  parameterName: string,
  parameterType: string,
  categories?: string[],
  discreteCount?: number,
  lang?: string
): Promise<ExcelJS.Buffer> => {
  const { externalDb, table, dataModel } = await resolveTenantModel(externalDbId, tableName, lang);

  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const itemStages = await getItemReferenceReadStages(externalDb, table);
  const rows = (await executeItemReferenceAggregate(dataModel, [
    { $match: itemFilter }, ...itemStages, { $limit: TEMPLATE_ROW_LIMIT },
  ], lang)) as Record<
    string,
    unknown
  >[];

  const geoCache = GeoDataCache.getInstance();
  if (parameterType === 'geolocation') await geoCache.ensureLoaded();

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(tableName);
  const ctx = createBuildContext(workbook);

  const tableColumns = buildAliasedTableColumns(
    table,
    String(externalDb.typeOfOrigin),
    tableName,
    lang
  );

  const origin = resolveOriginKey(String(externalDb.typeOfOrigin));
  const aliasEntry = getTableAliasEntry(origin, tableName, lang);
  const paramHeader = getAliasForColumnName(aliasEntry?.paramAliases, parameterName);

  const strategy = getParamColumnStrategy(parameterType, { categories, discreteCount, lang });
  strategy.ensureSharedResources(ctx, geoCache);
  const paramCols = strategy.getColumns(parameterName, paramHeader);

  //HP: la creación misma del excel puede ir en un archivo por aparte. Estoy casi seguro quen habia uno de utilidades de file
  sheet.columns = [
    ...tableColumns,
    ...paramCols.map(c => ({ header: c.header, key: c.key, width: c.width })),
  ];

  const refColCount = tableColumns.length;
  const totalCols = sheet.columns.length;

  for (let i = 1; i <= totalCols; i++) {
    styleHeaderCell(
      sheet.getRow(1).getCell(i),
      i <= refColCount ? 'FFE8E8FF' : 'FF6B6BFF',
      i <= refColCount ? 'FF000000' : 'FFFFFFFF'
    );
  }

  for (const row of rows) {
    const rowData: Record<string, unknown> = {};
    for (const col of tableColumns) {
      const value = row[col.key];
      rowData[col.key] =
        getTableValueAlias(aliasEntry?.valueAliases?.[col.key], value) ?? value ?? '';
    }
    for (const col of paramCols) {
      if (parameterType === 'geolocation') {
        const geoVal = row[col.key] as { districtId?: number } | undefined;
        rowData[col.key] = geoVal?.districtId ?? '';
      } else {
        rowData[col.key] = row[col.key] ?? '';
      }
    }
    sheet.addRow(rowData);
  }

  const lastDataRow = Math.max(rows.length + 1, 2);
  strategy.applyValidation(sheet, refColCount + 1, 2, lastDataRow, ctx);

  return workbook.xlsx.writeBuffer();
};

/**
 * Inicia el procesamiento de un archivo Excel para poblar un VirtualParam.
 * Valida que exista y devuelve el VirtualParam, manteniendo su estado si la carga es exitosa.
 */
export const startExcelUpload = async (
  virtualParamId: string,
  excelBuffer: ExcelJS.Buffer,
  lang?: string,
  auditContext?: VirtualParamAuditContext
): Promise<VirtualParam> => {
  const t = getServerTexts(lang);
  const virtualParam = await VirtualParamModel.findById(virtualParamId).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);
  assertOrThrow(
    virtualParam!.name !== IMPORTED_AT_FIELD &&
      virtualParam!.name !== AMOUNT_IN_BASE_CURRENCY_FIELD,
    400,
    t.VIRTUALPARAM_RESERVED_IMPORT_DATE
  );

  return processExcelUpload(virtualParamId, excelBuffer, lang, auditContext);
};

/**
 * Procesa el Excel y devuelve el VirtualParam actualizado, manteniendo configuring si es exitoso.
 * Hace bulkWrite sobre la colección de datos del tenant emparejando por la clave única.
 */
async function processExcelUpload(
  virtualParamId: string,
  excelBuffer: ExcelJS.Buffer,
  lang?: string,
  auditContext?: VirtualParamAuditContext
): Promise<VirtualParam> {
  const t = getServerTexts(lang);

  let write: () => Promise<VirtualParam>;
  let auditInput: (CompanyLogInput & { category: 'data' }) | undefined;
  const rejectedChanges: Array<LogChange & { groupId: string }> = [];
  let attemptedChanges: Array<LogChange & { groupId: string }> = [];
  try {
    const virtualParam = await VirtualParamModel.findById(virtualParamId).exec();
    assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);
    auditInput = await getDataImportAuditInput(
      String(virtualParam.externalDbId),
      virtualParam.tableName,
      auditContext
    );
    const auditForUpload = auditInput;

    const { externalDb, table, dataModel, tenantConn, registry, collectionName } =
      await resolveTenantModel(String(virtualParam!.externalDbId), virtualParam!.tableName, lang);

    // Buscar el campo clave única de la tabla.
    const uniqueKeyParam = table.params?.find(p => p.isKey === true);
    assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(virtualParam!.tableName));

    const origin = resolveOriginKey(String(externalDb.typeOfOrigin));
    const aliasEntry = getTableAliasEntry(origin, virtualParam!.tableName, lang);
    const displayNameField = getRecordNameField(table, aliasEntry?.fields, aliasEntry?.paramAliases);

    // Parsear el Excel.
    const workbook = await loadWorkbookFromBuffer(excelBuffer);
    const worksheet = workbook.worksheets[0];
    assertOrThrow(worksheet, 400, t.VIRTUALPARAM_EXCEL_NO_SHEETS);

    const uniqueKeyColumnIndex = getColumnIndexByAliasOrName(
      worksheet,
      uniqueKeyParam!.name,
      aliasEntry?.fields
    );
    assertOrThrow(
      uniqueKeyColumnIndex !== undefined,
      400,
      t.VIRTUALPARAM_EXCEL_KEY_COLUMN_NOT_FOUND(uniqueKeyParam!.name)
    );

    // Construir operaciones bulkWrite validando cada valor.
    const updates: ImportedParameterValue[] = [];
    const invalidRows: number[] = [];

    const columnIndex = getColumnIndexByAliasOrName(
      worksheet,
      virtualParam!.name,
      aliasEntry?.paramAliases
    );
    if (columnIndex === undefined) {
      rejectedChanges.push(rejectedImportedParameterChange(
        String(virtualParam!._id),
        virtualParam!.name,
        'file',
        rejectedChanges.length,
        aliasEntry?.paramAliases
      ));
    }
    assertOrThrow(
      columnIndex !== undefined,
      400,
      t.VIRTUALPARAM_EXCEL_COLUMN_NOT_FOUND(virtualParam!.name)
    );

    //HP: De nuevo, no uses el type raw 'geolocation' sino el objeto de geolocalización para validar, no el string del excel. Lo mismo con el resto de cases. Haz una bbúsqueda general
    if (virtualParam!.parameterType === 'geolocation') {
      // La columna contiene solo el código del distrito (idDistrito).
      // La provincia y el cantón se reconstruyen automáticamente desde el cache geo.
      const geoCache = GeoDataCache.getInstance();
      await geoCache.ensureLoaded();

      worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const uniqueKeyValue = row.getCell(uniqueKeyColumnIndex!).value;
        if (!uniqueKeyValue || getExcelCellText(uniqueKeyValue) === '') return;

        const codeStr = getExcelCellText(row.getCell(columnIndex!).value).trim();
        if (!codeStr) return;

        const districtId = parseInt(codeStr, 10);
        if (isNaN(districtId)) {
          invalidRows.push(rowNumber);
          rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam!._id), virtualParam!.name, rowNumber, rejectedChanges.length, aliasEntry?.paramAliases));
          return;
        }

        const geoRef = geoCache.resolveGeoRefByDistrictId(districtId);
        if (!geoRef) {
          invalidRows.push(rowNumber);
          rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam!._id), virtualParam!.name, rowNumber, rejectedChanges.length, aliasEntry?.paramAliases));
          return;
        }

        updates.push({
          rowKey: uniqueKeyValue,
          sourceRow: rowNumber,
          parameterId: String(virtualParam!._id),
          parameterName: virtualParam!.name,
          value: geoRef,
        });
      });
    } else {
      const isEmailParam = requiresEmailFormat(virtualParam!.tableName, virtualParam!.name);
      worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;

        const uniqueKeyValue = row.getCell(uniqueKeyColumnIndex!).value;
        const paramValue = row.getCell(columnIndex!).value;

        if (
          uniqueKeyValue === null ||
          uniqueKeyValue === undefined ||
          getExcelCellText(uniqueKeyValue) === ''
        ) {
          return;
        }

        if (getExcelCellText(paramValue) === '') return;

        const emailValue = isEmailParam
          ? normalizeEmailParamValue(getExcelCellText(paramValue))
          : undefined;
        if (
          isEmailParam
            ? emailValue === undefined
            : !isValidExcelCellValue(
                paramValue,
                virtualParam!.parameterType,
                virtualParam!.categories,
                virtualParam!.discreteCount
              )
        ) {
          invalidRows.push(rowNumber);
          rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam!._id), virtualParam!.name, rowNumber, rejectedChanges.length, aliasEntry?.paramAliases));
          return;
        }

        updates.push({
          rowKey: uniqueKeyValue,
          sourceRow: rowNumber,
          parameterId: String(virtualParam!._id),
          parameterName: virtualParam!.name,
          value: isEmailParam ? emailValue : paramValue,
        });
      });
    }

    if (invalidRows.length > 0) {
      const sample = invalidRows.slice(0, 5).join(', ');
      const more = invalidRows.length > 5 ? ` y ${invalidRows.length - 5} más` : '';
      throw new AppError(t.VIRTUALPARAM_EXCEL_INVALID_VALUES(sample + more), 400);
    }

    assertOrThrow(updates.length > 0, 400, t.VIRTUALPARAM_EXCEL_NO_VALID_VALUES);

    // strict:false para permitir escribir la columna del parámetro enriquecido, que aún
    // no forma parte de table.params y sería descartada por el esquema estricto (dejando
    // un $set vacío -> "Update document requires atomic operators").
    const finalParam = await VirtualParamModel.findById(virtualParamId).exec();
    const prepared = await prepareImportedParameterValues(
      dataModel, uniqueKeyParam!.name, updates, displayNameField, aliasEntry?.paramAliases
    );
    attemptedChanges = prepared.changes.map(rejectedAttemptedChange);
    write = async () => {
      try {
        await withCompanyLog(
          {
            ...auditForUpload,
            result: 'success',
            bulk: true,
            logWithoutChanges: true,
          },
          session => applyImportedParameterValues(dataModel, session, prepared),
          changes => [...changes, ...rejectedChanges]
        );
        await bumpCompanyReportDataRevision(String(externalDb.companyId));
      } finally {
        registry.removeModel(tenantConn, collectionName);
      }
      return finalParam!;
    };
  } catch (err) {
    const errorMsg =
      (err as { message?: string })?.message || 'Error desconocido al procesar el Excel';
    const errorParam = await VirtualParamModel.findByIdAndUpdate(
      virtualParamId,
      { status: 'error', errorMessage: errorMsg },
      { new: true }
    ).exec();
    console.error(`[virtualParam] Error procesando Excel para ${virtualParamId}:`, errorMsg);
    assertOrThrow(errorParam, 404, t.VIRTUALPARAM_NOT_FOUND);
    if (auditInput) {
      await recordCompanyLog({ ...auditInput, result: 'failure', bulk: true, logWithoutChanges: true, changes: rejectedChanges });
    }
    return errorParam!;
  }
  try {
    return await write();
  } catch (error: unknown) {
    if (auditInput) {
      await recordCompanyLog({
        ...auditInput,
        result: 'failure',
        bulk: true,
        logWithoutChanges: true,
        changes: [...rejectedChanges, ...attemptedChanges],
      });
    }
    throw error;
  }
}

// ── generateAllParamsTemplate ─────────────────────────────────────────────────

/**
 * Genera un Excel con TODAS las columnas de la tabla más una columna por cada
 * defaultParam definido para esa tabla.
 *
 * Usa el Strategy pattern (excelColumnStrategies.ts) para manejar cada tipo de param:
 * - geolocation: 3 columnas en cascada (Provincia → Cantón → Distrito) vía _Listas.
 * - category / numeric_discrete: 1 columna con dropdown inline.
 * - text / numeric_continuous: 1 columna libre.
 *
 * N parámetros de geolocalización comparten la misma hoja _Listas (creada una sola vez).
 */
export const generateAllParamsTemplate = async (
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<ExcelJS.Buffer> => {
  const { externalDb, table, dataModel } = await resolveTenantModel(externalDbId, tableName, lang);

  const suggestion = getTableSuggestion(String(externalDb.typeOfOrigin), tableName);
  const defaultParams = getDefaultParamsWithCustomerConsolidation(
    suggestion?.defaultParams ?? [],
    tableName
  );
  assertOrThrow(
    defaultParams.length > 0,
    400,
    'La tabla no tiene parámetros por defecto definidos'
  );
  const persistedParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const effectiveDefaultParams = getEffectiveDefaultParams(defaultParams, persistedParams);
  const activeCountryCodes =
    tableName === CUSTOMER_TABLE_NAME ? await listActiveCountryCodes() : [];
  const templateParams = effectiveDefaultParams.map(param =>
    param.name === CUSTOMER_COUNTRY_PARAM ? { ...param, categories: activeCountryCodes } : param
  );

  const refColumns = buildAliasedTableColumns(
    table,
    String(externalDb.typeOfOrigin),
    tableName,
    lang
  );

  const origin = resolveOriginKey(String(externalDb.typeOfOrigin));
  const aliasEntry = getTableAliasEntry(origin, tableName, lang);

  const geoCache = GeoDataCache.getInstance();
  if (templateParams.some(param => param.parameterType === 'geolocation')) {
    await geoCache.ensureLoaded();
  }

  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const itemStages = await getItemReferenceReadStages(externalDb, table);
  const rows = (await executeItemReferenceAggregate(dataModel, [
    { $match: itemFilter }, ...itemStages, { $limit: TEMPLATE_ROW_LIMIT },
  ], lang)) as Record<
    string,
    unknown
  >[];

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(tableName);
  const ctx = createBuildContext(workbook);

  const { allColumns, applyAllValidations } = buildParamColumns(
    templateParams,
    refColumns.length,
    ctx,
    geoCache,
    lang,
    aliasEntry?.paramAliases
  );

  sheet.columns = [
    ...refColumns,
    ...allColumns.map(c => ({ header: c.header, key: c.key, width: c.width })),
  ];

  const refColCount = refColumns.length;
  const totalCols = sheet.columns.length;

  for (let i = 1; i <= refColCount; i++) {
    styleHeaderCell(sheet.getRow(1).getCell(i), 'FFE8E8FF', 'FF000000');
  }
  for (let i = refColCount + 1; i <= totalCols; i++) {
    styleHeaderCell(sheet.getRow(1).getCell(i), 'FF6B6BFF');
  }

  for (const row of rows) {
    const rowData: Record<string, unknown> = {};
    for (const col of refColumns) {
      const value = row[col.key];
      rowData[col.key] =
        getTableValueAlias(aliasEntry?.valueAliases?.[col.key], value) ?? value ?? '';
    }
    for (const col of allColumns) {
      const dp = templateParams.find(p => p.name === col.key);
      if (dp?.parameterType === 'geolocation') {
        const geoVal = row[col.key] as { districtId?: number } | undefined;
        rowData[col.key] = geoVal?.districtId ?? '';
      } else {
        rowData[col.key] = row[col.key] ?? '';
      }
    }
    sheet.addRow(rowData);
  }

  const lastDataRow = Math.max(rows.length + 1, 2);
  applyAllValidations(sheet, 2, lastDataRow);

  return workbook.xlsx.writeBuffer();
};

// ── processAllParamsUpload ────────────────────────────────────────────────────

export interface AllParamsUploadResult {
  processed: string[]; // nombres de parámetros procesados exitosamente
  errors: { paramName: string; message: string }[];
}

/**
 * Procesa un Excel generado por `generateAllParamsTemplate`.
 * Por cada defaultParam de la tabla:
 *  - Si es 'geolocation': lee 3 columnas (Provincia, Cantón, Distrito), resuelve IDs, guarda IGeoRef.
 *  - Otros: lee 1 columna, valida, guarda.
 * Las filas vacías se omiten. Crea/reutiliza el VirtualParam y conserva su estado configurable.
 */
export const processAllParamsUpload = async (
  externalDbId: string,
  tableName: string,
  excelBuffer: ExcelJS.Buffer,
  lang?: string,
  auditContext?: VirtualParamAuditContext
): Promise<AllParamsUploadResult> => {
  const auditInput = await getDataImportAuditInput(externalDbId, tableName, auditContext);
  try {
    return await processAllParamsUploadInternal(
      externalDbId,
      tableName,
      excelBuffer,
      lang,
      auditContext,
      auditInput
    );
  } catch (error: unknown) {
    const changes = error && typeof error === 'object'
      ? failedBulkImportChanges.get(error)
      : undefined;
    await recordCompanyLog({ ...auditInput, result: 'failure', bulk: true, logWithoutChanges: true, changes: changes ?? [] });
    throw error;
  }
};

async function processAllParamsUploadInternal(
  externalDbId: string,
  tableName: string,
  excelBuffer: ExcelJS.Buffer,
  lang: string | undefined,
  auditContext: VirtualParamAuditContext | undefined,
  auditInput: CompanyLogInput & { category: 'data' }
): Promise<AllParamsUploadResult> {
  const t = getServerTexts(lang);

  const { externalDb, table, dataModel, tenantConn, registry, collectionName } =
    await resolveTenantModel(externalDbId, tableName, lang);

  const suggestion = getTableSuggestion(String(externalDb.typeOfOrigin), tableName);
  const defaultParams = getDefaultParamsWithCustomerConsolidation(
    suggestion?.defaultParams ?? [],
    tableName
  );
  assertOrThrow(
    defaultParams.length > 0,
    400,
    'La tabla no tiene parámetros por defecto definidos'
  );
  const persistedParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const effectiveDefaultParams = getEffectiveDefaultParams(defaultParams, persistedParams);
  const activeCountryCodes =
    tableName === CUSTOMER_TABLE_NAME ? new Set(await listActiveCountryCodes()) : undefined;
  const uploadParams = effectiveDefaultParams.map(param =>
    param.name === CUSTOMER_COUNTRY_PARAM
      ? { ...param, categories: Array.from(activeCountryCodes ?? []) }
      : param
  );

  const uniqueKeyParam = table.params?.find(p => p.isKey === true);
  assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(tableName));

  const origin = resolveOriginKey(String(externalDb.typeOfOrigin));
  const aliasEntry = getTableAliasEntry(origin, tableName, lang);
  const displayNameField = getRecordNameField(table, aliasEntry?.fields, aliasEntry?.paramAliases);

  const workbook = await loadWorkbookFromBuffer(excelBuffer);
  const worksheet = workbook.worksheets[0];
  assertOrThrow(worksheet, 400, t.VIRTUALPARAM_EXCEL_NO_SHEETS);

  const uniqueKeyColIdx = getColumnIndexByAliasOrName(
    worksheet,
    uniqueKeyParam!.name,
    aliasEntry?.fields
  );
  assertOrThrow(
    uniqueKeyColIdx !== undefined,
    400,
    t.VIRTUALPARAM_EXCEL_KEY_COLUMN_NOT_FOUND(uniqueKeyParam!.name)
  );

  const result: AllParamsUploadResult = { processed: [], errors: [] };
  const importedValues: ImportedParameterValue[] = [];
  const rejectedChanges: Array<LogChange & { groupId: string }> = [];

  for (const dp of uploadParams) {
    try {
      // Asegurar que el VirtualParam existe (crea o reutiliza en estado configuring/error).
      const virtualParam = await createVirtualParam(
        {
          externalDbId,
          tableName,
          name: dp.name,
          parameterType: dp.parameterType,
          populationMethod: (dp.populationMethod as 'manual' | 'excel' | 'logical_rule') ?? 'excel',
          categories: dp.categories,
          discreteCount: dp.discreteCount,
        },
        lang,
        { ...auditContext, suppressLog: true }
      );

      const parameterValues: ImportedParameterValue[] = [];
      const invalidRows: number[] = [];

      const colIdx = getColumnIndexByAliasOrName(worksheet, dp.name, aliasEntry?.paramAliases);
      if (colIdx === undefined) {
        rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam.id), dp.name!, 'file', rejectedChanges.length, aliasEntry?.paramAliases));
      }
      assertOrThrow(colIdx !== undefined, 400, t.VIRTUALPARAM_EXCEL_COLUMN_NOT_FOUND(dp.name));

      if (dp.parameterType === 'geolocation') {
        // La columna contiene solo el código del distrito (idDistrito).
        // La provincia y el cantón se reconstruyen automáticamente desde el cache geo.
        const geoCache = GeoDataCache.getInstance();
        await geoCache.ensureLoaded();

        worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
          if (rowNumber === 1) return;
          const uniqueKeyValue = row.getCell(uniqueKeyColIdx!).value;
          if (!uniqueKeyValue || getExcelCellText(uniqueKeyValue) === '') return;

          const codeStr = getExcelCellText(row.getCell(colIdx!).value).trim();
          if (!codeStr) return;

          const districtId = parseInt(codeStr, 10);
          if (isNaN(districtId)) {
            invalidRows.push(rowNumber);
              rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam.id), dp.name!, rowNumber, rejectedChanges.length, aliasEntry?.paramAliases));
            return;
          }

          const geoRef = geoCache.resolveGeoRefByDistrictId(districtId);
          if (!geoRef) {
            invalidRows.push(rowNumber);
              rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam.id), dp.name!, rowNumber, rejectedChanges.length, aliasEntry?.paramAliases));
            return;
          }

          parameterValues.push({
            rowKey: uniqueKeyValue,
            sourceRow: rowNumber,
            parameterId: String(virtualParam.id),
            parameterName: dp.name!,
            value: geoRef,
          });
        });
      } else {
        worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
          if (rowNumber === 1) return;
          const uniqueKeyValue = row.getCell(uniqueKeyColIdx!).value;
          if (!uniqueKeyValue || getExcelCellText(uniqueKeyValue) === '') return;

          const paramValue = row.getCell(colIdx!).value;
          if (getExcelCellText(paramValue) === '') return; // omitir silenciosamente

          const normalizedCountryValue = getExcelCellText(paramValue).trim().toUpperCase();
          const isEmailParam = requiresEmailFormat(tableName, dp.name);
          const emailValue = isEmailParam
            ? normalizeEmailParamValue(getExcelCellText(paramValue))
            : undefined;
          const isValidCountry =
            dp.name === CUSTOMER_COUNTRY_PARAM &&
            activeCountryCodes !== undefined &&
            activeCountryCodes.has(normalizedCountryValue);
          const isValidValue =
            dp.name === CUSTOMER_COUNTRY_PARAM
              ? isValidCountry
              : isEmailParam
                ? emailValue !== undefined
                : isValidExcelCellValue(
                    paramValue,
                    dp.parameterType!,
                    dp.categories,
                    dp.discreteCount
                  );
          if (!isValidValue) {
            invalidRows.push(rowNumber);
            rejectedChanges.push(rejectedImportedParameterChange(String(virtualParam.id), dp.name!, rowNumber, rejectedChanges.length, aliasEntry?.paramAliases));
            return;
          }

          parameterValues.push({
            rowKey: uniqueKeyValue,
            sourceRow: rowNumber,
            parameterId: String(virtualParam.id),
            parameterName: dp.name!,
            value: dp.name === CUSTOMER_COUNTRY_PARAM
              ? normalizedCountryValue
              : isEmailParam
                ? emailValue
                : paramValue,
          });
        });
      }

      if (invalidRows.length > 0) {
        const sample = invalidRows.slice(0, 5).join(', ');
        const more = invalidRows.length > 5 ? ` y ${invalidRows.length - 5} más` : '';
        throw new Error(t.VIRTUALPARAM_EXCEL_INVALID_VALUES(sample + more));
      }

      importedValues.push(...parameterValues);

      // Reversión temporal: activar para pasar el parámetro exitoso a running.
      // await VirtualParamModel.findByIdAndUpdate(
      //   (virtualParam as unknown as { _id: unknown })._id,
      //   { status: 'running', errorMessage: undefined },
      //   { new: true }
      // ).exec();

      result.processed.push(dp.name);
    } catch (err) {
      const msg = (err as Error)?.message ?? 'Error desconocido';
      result.errors.push({ paramName: dp.name, message: msg });

      // Marcar el VirtualParam como error si ya fue creado.
      try {
        await VirtualParamModel.findOneAndUpdate(
          { externalDbId, tableName, name: dp.name },
          { status: 'error', errorMessage: msg }
        ).exec();
      } catch {
        // best-effort
      }
    }
  }

  const prepared = await prepareImportedParameterValues(
    dataModel,
    uniqueKeyParam!.name,
    importedValues,
    displayNameField,
    aliasEntry?.paramAliases
  );
  try {
    await withCompanyLog(
      {
        ...auditInput,
        result: result.errors.length ? 'failure' : 'success',
        bulk: true,
        logWithoutChanges: true,
      },
      session => applyImportedParameterValues(dataModel, session, prepared),
      changes => [...changes, ...rejectedChanges]
    );
    if (prepared.changes.length > 0) {
      await bumpCompanyReportDataRevision(String(externalDb.companyId));
    }
    return result;
  } catch (error: unknown) {
    if (error && typeof error === 'object') {
      failedBulkImportChanges.set(error, [
        ...rejectedChanges,
        ...prepared.changes.map(rejectedAttemptedChange),
      ]);
    }
    throw error;
  } finally {
    registry.removeModel(tenantConn, collectionName);
  }
}

// ── countMissingParamValues ───────────────────────────────────────────────────

/**
 * Cuenta los documentos de una tabla que no tienen valor para un parámetro dado.
 * Un valor se considera "faltante" si el campo no existe, es null, undefined o cadena vacía.
 */
export const countMissingParamValues = async (
  externalDbId: string,
  tableName: string,
  paramName: string,
  lang?: string
): Promise<number> => {
  const { dataModel, externalDb, table } = await resolveTenantModel(externalDbId, tableName, lang);
  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const itemStages = await getItemReferenceReadStages(externalDb, table);
  if (itemStages.length) {
    const result = await executeItemReferenceAggregate<{ total: number }>(dataModel, [
      { $match: { $or: [{ [paramName]: { $exists: false } }, { [paramName]: null }, { [paramName]: '' }] } },
      ...itemStages,
      { $count: 'total' },
    ], lang);
    return result[0]?.total ?? 0;
  }
  return dataModel
    .countDocuments(
      {
        $and: [itemFilter, {
          $or: [{ [paramName]: { $exists: false } }, { [paramName]: null }, { [paramName]: '' }],
        }],
      },
      { strict: false }
    )
    .exec();
};

// ── updateRowParamValues (edición manual desde modal) ─────────────────────────

export interface RowParamUpdateResult {
  updated: string[];
  errors: { paramName: string; message: string }[];
  values: Record<string, unknown>;
}

/**
 * Actualiza los valores de uno o más VirtualParams para UNA sola fila.
 * Equivalente "manual" (modal) al flujo de Excel: misma clave única de la
 * tabla para ubicar la fila, mismo contrato de valor para geolocalización
 * (solo el código de distrito, se reconstruye el resto vía GeoDataCache).
 * Mantiene cada VirtualParam en su estado actual. Errores por parámetro no
 * abortan los demás.
 */
export const updateRowParamValues = async (
  externalDbId: string,
  tableName: string,
  rowKey: string,
  values: Record<string, unknown>,
  lang?: string,
  audit: VirtualParamAuditContext = {}
): Promise<RowParamUpdateResult> => {
  const t = getServerTexts(lang);

  const { externalDb, table, dataModel, tenantConn, registry, collectionName } =
    await resolveTenantModel(externalDbId, tableName, lang);

  const uniqueKeyParam = table.params?.find(p => p.isKey === true);
  assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(tableName));
  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const itemStages = await getItemReferenceReadStages(externalDb, table);

  const virtualParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const paramsByName = new Map(virtualParams.map(vp => [vp.name, vp]));
  const countryParamName = virtualParams.find(param =>
    matchesParamName(param.name, CUSTOMER_COUNTRY_PARAM)
  )?.name;
  const clientTypeParamName =
    virtualParams.find(param => matchesParamName(param.name, CUSTOMER_TYPE_PARAM))?.name ??
    virtualParams.find(param => matchesParamName(param.name, 'customerType'))?.name;
  const locationParamName = virtualParams.find(param =>
    matchesParamName(param.name, CUSTOMER_LOCATION_PARAM)
  )?.name;
  const aliasEntry = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    lang
  );
  const displayNameField = getRecordNameField(table, aliasEntry?.fields, aliasEntry?.paramAliases);
  const paramNameByAlias = new Map(
    Object.entries(aliasEntry?.paramAliases ?? {}).map(([name, alias]) => [alias, name])
  );

  const rowProjection = Object.fromEntries([...new Set([
    countryParamName ?? CUSTOMER_COUNTRY_PARAM,
    clientTypeParamName ?? CUSTOMER_TYPE_PARAM,
    ...(displayNameField ? [displayNameField] : []),
    'ItemId', 'ItemName',
  ])].map(name => [name, 1]));
  const existingRow = itemStages.length
    ? (await executeItemReferenceAggregate<Record<string, unknown>>(dataModel, [
        { $match: { $and: [{ [uniqueKeyParam.name]: rowKey }, itemFilter] } },
        ...itemStages,
        { $project: rowProjection },
        { $limit: 1 },
      ], lang))[0]
    : await dataModel.findOne({ $and: [{ [uniqueKeyParam.name]: rowKey }, itemFilter] })
        .select(rowProjection).lean().exec() as Record<string, unknown> | null;
  if (Object.keys(itemFilter).length || itemStages.length) {
    assertOrThrow(existingRow, 404, t.VIRTUALPARAM_ROW_NOT_FOUND(rowKey));
  }
  const canonicalValues = new Map<string, unknown>();
  for (const [inputParamName, rawValue] of Object.entries(values)) {
    const canonicalName = paramsByName.has(inputParamName)
      ? inputParamName
      : paramNameByAlias.get(inputParamName);
    if (canonicalName) canonicalValues.set(canonicalName, rawValue);
  }

  const normalizeCountryCode = (value: unknown): unknown =>
    typeof value === 'string' ? value.trim().toUpperCase() : value;
  const existingCountry = normalizeCountryCode(
    existingRow?.[countryParamName ?? CUSTOMER_COUNTRY_PARAM]
  );
  const effectiveCountry = normalizeCountryCode(
    canonicalValues.get(countryParamName ?? CUSTOMER_COUNTRY_PARAM) ?? existingCountry
  );
  const setOps: Record<string, unknown> = {};
  const result: RowParamUpdateResult = { updated: [], errors: [], values: {} };

  const geoCache = GeoDataCache.getInstance();
  let geoCacheLoaded = false;

  for (const [inputParamName, rawValue] of Object.entries(values)) {
    const paramName = paramsByName.has(inputParamName)
      ? inputParamName
      : paramNameByAlias.get(inputParamName);
    if (paramName === IMPORTED_AT_FIELD) {
      result.errors.push({
        paramName: IMPORTED_AT_FIELD,
        message: t.VIRTUALPARAM_RESERVED_IMPORT_DATE,
      });
      continue;
    }
    const vp = paramName ? paramsByName.get(paramName) : undefined;
    if (!vp) {
      result.errors.push({ paramName: inputParamName, message: t.VIRTUALPARAM_NOT_FOUND });
      continue;
    }
    const canonicalParamName = paramName!;

    if (
      vp.populationMethod === VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule]
    ) {
      result.errors.push({
        paramName: canonicalParamName,
        message: t.VIRTUALPARAM_LOGICAL_RULE_NOT_EDITABLE(canonicalParamName),
      });
      continue;
    }

    try {
      if (
        countryParamName !== undefined &&
        matchesParamName(canonicalParamName, CUSTOMER_COUNTRY_PARAM)
      ) {
        const countryCode = typeof rawValue === 'string' ? rawValue.trim().toUpperCase() : rawValue;
        assertOrThrow(await isActiveCountryCode(countryCode), 400, t.ERR_COUNTRY_INVALID);
        setOps[canonicalParamName] = countryCode;
      } else if (
        locationParamName !== undefined &&
        matchesParamName(canonicalParamName, CUSTOMER_LOCATION_PARAM)
      ) {
        assertOrThrow(
          effectiveCountry === COSTA_RICA_COUNTRY_CODE,
          400,
          t.ERR_LOCATION_COUNTRY_RESTRICTED
        );
        if (!geoCacheLoaded) {
          await geoCache.ensureLoaded();
          geoCacheLoaded = true;
        }
        const districtId = Number(rawValue);
        assertOrThrow(!isNaN(districtId), 400, t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_TYPE);
        const geoRef = geoCache.resolveGeoRefByDistrictId(districtId);
        assertOrThrow(geoRef, 400, t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_COORDS);
        setOps[canonicalParamName] = geoRef;
      } else if (vp.parameterType === 'geolocation') {
        if (!geoCacheLoaded) {
          await geoCache.ensureLoaded();
          geoCacheLoaded = true;
        }
        const districtId = Number(rawValue);
        assertOrThrow(!isNaN(districtId), 400, t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_TYPE);
        const geoRef = geoCache.resolveGeoRefByDistrictId(districtId);
        assertOrThrow(geoRef, 400, t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_COORDS);
        setOps[canonicalParamName] = geoRef;
      } else if (requiresEmailFormat(tableName, canonicalParamName)) {
        assertOrThrow(typeof rawValue === 'string', 400, t.ERR_EMAIL_INVALID);
        const email = (rawValue as string).trim();
        assertOrThrow(email === '' || normalizeEmailParamValue(email), 400, t.ERR_EMAIL_INVALID);
        setOps[canonicalParamName] = email;
      } else {
        validateDefaultValue(rawValue, vp.parameterType, vp.categories, vp.discreteCount, lang);
        setOps[canonicalParamName] = rawValue;
      }
      result.updated.push(canonicalParamName);
    } catch (err) {
      result.errors.push({
        paramName: canonicalParamName,
        message: (err as { message?: string })?.message ?? 'Valor inválido',
      });
    }
  }

  if (
    countryParamName !== undefined &&
    setOps[countryParamName] !== undefined &&
    clientTypeParamName !== undefined &&
    !canonicalValues.has(clientTypeParamName)
  ) {
    const currentClientType = existingRow?.[clientTypeParamName];
    const hasCurrentClientType =
      currentClientType !== null &&
      currentClientType !== undefined &&
      String(currentClientType).trim() !== '' &&
      String(currentClientType).trim() !== '-';
    const suggestedClientType = getSuggestedClientType(setOps[countryParamName]);
    if (!hasCurrentClientType && suggestedClientType) {
      setOps[clientTypeParamName] = suggestedClientType;
      result.updated.push(clientTypeParamName);
    }
  }

  assertOrThrow(result.updated.length > 0, 400, t.VIRTUALPARAM_NO_VALID_VALUES_ROW);

  const companyId = String(externalDb.companyId);
  await withCompanyLog<LogChange[]>(
    {
      companyId,
      category: 'data',
      dataDbName: tenantConn.name,
      actionCode: 'data_record.updated',
      result: 'success',
      actor: audit.actorId ? { type: 'user', id: audit.actorId } : { type: 'system' },
      correlationId: audit.correlationId,
      context: {
        dataSource: { type: 'data_source', id: externalDbId, label: externalDb.name },
        table: aliasEntry?.alias ?? tableName,
      },
      entity: { type: 'data_record', id: rowKey },
    },
    async session => {
      const previous = await dataModel
        .findOneAndUpdate(
          { $and: [
            { [uniqueKeyParam.name]: rowKey }, itemFilter,
            ...(itemStages.length && existingRow ? [{
              _id: existingRow._id,
              ItemId: Object.prototype.hasOwnProperty.call(existingRow, 'ItemId') ? existingRow.ItemId : { $exists: false },
              ItemName: Object.prototype.hasOwnProperty.call(existingRow, 'ItemName') ? existingRow.ItemName : { $exists: false },
            }] : []),
          ] },
          { $set: setOps },
          { session, strict: false, returnDocument: 'before' }
        )
        .lean()
        .exec();
      assertOrThrow(previous, 404, t.VIRTUALPARAM_ROW_NOT_FOUND(rowKey));
      return Object.entries(setOps).flatMap(([name, value]) => {
        if (isDeepStrictEqual(previous[name], value)) return [];
        const parameterLabel = getAliasForColumnName(aliasEntry?.paramAliases, name);
        const resourceName = displayNameField
          ? recordName(Object.prototype.hasOwnProperty.call(setOps, displayNameField)
            ? setOps[displayNameField]
            : previous[displayNameField])
          : undefined;
        return [
          {
            id: name,
            entity: {
              type: 'virtual_parameter_value',
              id: paramsByName.get(name)?.id ?? name,
              ...(resourceName ? { label: resourceName } : {}),
            },
            field: 'value',
            label: parameterLabel,
            ...(Object.prototype.hasOwnProperty.call(previous, name)
              ? { before: previous[name] }
              : {}),
            after: value,
          },
        ];
      });
    },
    changes => changes
  );
  await bumpCompanyReportDataRevision(companyId);

  const calculatedFields = getCalculatedLogicalRules(
    externalDb.typeOfOrigin,
    tableName,
    virtualParams
  );
  const calculatedStage = buildLogicalRuleSetStage(calculatedFields, {
    databaseId: externalDbId,
    tableName,
  });
  const refreshedRow = await executeItemReferenceAggregate<Record<string, unknown>>(dataModel, [
      ...(calculatedStage ? [calculatedStage] : []),
      { $match: { $and: [{ [uniqueKeyParam.name]: rowKey }, itemFilter] } },
      ...itemStages,
      { $limit: 1 },
    ], lang);
  const updatedRow = refreshedRow[0];
  for (const name of result.updated) {
    if (updatedRow && name in updatedRow) result.values[name] = updatedRow[name];
  }
  for (const name of calculatedFields.keys()) {
    if (updatedRow && name in updatedRow) result.values[name] = updatedRow[name];
  }

  // Reversión temporal: activar para pasar los parámetros actualizados a running.
  // const updatedIds = result.updated
  //   .map(name => paramsByName.get(name)!._id)
  //   .filter((id): id is NonNullable<typeof id> => id != null);
  // await VirtualParamModel.updateMany(
  //   { _id: { $in: updatedIds }, status: { $in: ['configuring', 'error'] } },
  //   { $set: { status: 'running', errorMessage: undefined } }
  // );

  registry.removeModel(tenantConn, collectionName);
  return result;
};

type PopulationUpdateContext = {
  actorId?: string;
  correlationId?: string;
};

const getPopulationParameter = async (
  externalDbId: string,
  tableName: string,
  parameterId: string,
  lang?: string
) => {
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const virtualParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const parameter = virtualParams.find(param => String(param.id) === parameterId);
  assertOrThrow(parameter, 404, getServerTexts(lang).VIRTUALPARAM_NOT_FOUND);
  return { externalDb, parameter };
};

export const updateDataViewerParameterCell = async (
  externalDbId: string,
  tableName: string,
  rowKey: string,
  parameterId: string,
  input: { value: unknown; expectedRevision?: number },
  lang?: string,
  audit: PopulationUpdateContext = {}
) => {
  const { parameter } = await getPopulationParameter(externalDbId, tableName, parameterId, lang);
  const result = await updateRowParamValues(
    externalDbId,
    tableName,
    rowKey,
    { [parameter.name]: input.value },
    lang,
    audit
  );
  return {
    status: 'updated' as const,
    recordId: rowKey,
    parameterId,
    value: result.values[parameter.name] ?? input.value,
  };
};

export const updateDataViewerParameterBatch = async (
  externalDbId: string,
  tableName: string,
  parameterId: string,
  input: {
    recordIds?: string[];
    applyToAll?: boolean;
    excludedIds?: string[];
    search?: string;
    incompleteOnly?: boolean;
    missingRequiredParameter?: string;
    value: unknown;
    recordValues?: Record<string, unknown>;
    expectedRevisions?: Record<string, number>;
  },
  lang?: string,
  audit: PopulationUpdateContext = {}
) => {
  const t = getServerTexts(lang);
  const { externalDb, parameter } = await getPopulationParameter(
    externalDbId,
    tableName,
    parameterId,
    lang
  );
  assertOrThrow(
    parameter.populationMethod !== VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule],
    400,
    t.VIRTUALPARAM_LOGICAL_RULE_NOT_EDITABLE(parameter.name)
  );

  const { table, dataModel, tenantConn, registry, collectionName } =
    await resolveTenantModel(externalDbId, tableName, lang);
  const uniqueKeyParam = table.params?.find(p => p.isKey === true);
  assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(tableName));
  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const aliasEntry = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    lang
  );
  const displayNameField = getRecordNameField(table, aliasEntry?.fields, aliasEntry?.paramAliases);
  const parameterLabel = getAliasForColumnName(aliasEntry?.paramAliases, parameter.name);
  const batchSelectProjection = {
    [uniqueKeyParam.name]: 1,
    [parameter.name]: 1,
    [CUSTOMER_COUNTRY_PARAM]: 1,
    ...(displayNameField ? { [displayNameField]: 1 } : {}),
  };

  let rows: Array<Record<string, unknown>>;
  let recordIds: string[];
  if (input.applyToAll) {
    const isQuickBooks = String(externalDb.typeOfOrigin) === REQUIRED_PARAMETER_PROVIDER;
    const filterMissingParam = input.missingRequiredParameter;
    const filterIncompleteOnly = Boolean(input.incompleteOnly);
    assertOrThrow(
      (!filterIncompleteOnly && filterMissingParam === undefined) || isQuickBooks,
      400,
      t.ERR_REQUIRED_PARAMETERS_FILTER_QUICKBOOKS_ONLY
    );
    const requiredParameterNames =
      (filterIncompleteOnly || filterMissingParam !== undefined) &&
      isQuickBooks &&
      externalDb.companyId
        ? await getRequiredParameterNamesForTable(String(externalDb.companyId), table.name)
        : [];
    assertOrThrow(
      filterMissingParam === undefined || requiredParameterNames.includes(filterMissingParam),
      400,
      t.ERR_REQUIRED_PARAMETER_NOT_CONFIGURED
    );
    const requiredParameterMatch = filterMissingParam
      ? buildMissingRequiredParameterCondition(filterMissingParam)
      : filterIncompleteOnly
        ? buildAnyMissingRequiredParameterCondition(requiredParameterNames) ?? {
            _id: { $exists: false },
          }
        : undefined;

    const conditions: Record<string, unknown>[] = [];
    if (Object.keys(itemFilter).length > 0) conditions.push(itemFilter);
    if (input.search?.trim()) {
      const searchFilter = buildSearchFilter(input.search, table.params ?? []);
      if (Object.keys(searchFilter).length > 0) conditions.push(searchFilter);
    }
    if (requiredParameterMatch) conditions.push(requiredParameterMatch);
    if (input.excludedIds?.length) {
      conditions.push({ [uniqueKeyParam.name]: { $nin: input.excludedIds } });
    }
    const queryFilter = conditions.length > 1 ? { $and: conditions } : (conditions[0] ?? {});
    rows = await dataModel
      .find(queryFilter)
      .select(batchSelectProjection)
      .lean()
      .exec() as Array<Record<string, unknown>>;
    recordIds = rows
      .map(row => row[uniqueKeyParam.name])
      .filter(value => value !== null && value !== undefined)
      .map(String);
    assertOrThrow(recordIds.length > 0, 400, t.VIRTUALPARAM_VALUES_REQUIRED);
  } else {
    const requestedIds = input.recordIds ?? [];
    recordIds = [...new Set(requestedIds)];
    assertOrThrow(
      recordIds.length > 0 && recordIds.length === requestedIds.length,
      400,
      t.VIRTUALPARAM_VALUES_REQUIRED
    );
    rows = await dataModel
      .find({ $and: [{ [uniqueKeyParam.name]: { $in: recordIds } }, itemFilter] })
      .select(batchSelectProjection)
      .lean()
      .exec() as Array<Record<string, unknown>>;
    assertOrThrow(rows.length === recordIds.length, 404, t.VIRTUALPARAM_ROW_NOT_FOUND('selected'));
  }
  const rowsByKey = new Map(rows.map(row => [String(row[uniqueKeyParam.name]), row]));

  const countryParam = parameter.name.toLowerCase() === CUSTOMER_COUNTRY_PARAM.toLowerCase()
    ? parameter.name
    : CUSTOMER_COUNTRY_PARAM;
  const geoCache = GeoDataCache.getInstance();
  const isGeoParam =
    parameter.name.toLowerCase() === CUSTOMER_LOCATION_PARAM.toLowerCase() ||
    String(parameter.parameterType) === 'geolocation';
  if (isGeoParam) {
    await geoCache.ensureLoaded();
  }

  const normalizeRowValue = async (rawValue: unknown, row: Record<string, unknown>) => {
    if (rawValue === null || rawValue === undefined || rawValue === '') {
      return null;
    }
    if (requiresEmailFormat(tableName, parameter.name)) {
      assertOrThrow(
        typeof rawValue === 'string' &&
          (rawValue.trim() === '' || normalizeEmailParamValue(rawValue.trim())),
        400,
        t.ERR_EMAIL_INVALID
      );
      return (rawValue as string).trim();
    }
    if (parameter.name.toLowerCase() === CUSTOMER_COUNTRY_PARAM.toLowerCase()) {
      const normalized = String(rawValue).trim().toUpperCase();
      assertOrThrow(await isActiveCountryCode(normalized), 400, t.ERR_COUNTRY_INVALID);
      return normalized;
    }
    if (isGeoParam) {
      assertOrThrow(
        String(row[countryParam] ?? '').toUpperCase() === COSTA_RICA_COUNTRY_CODE,
        400,
        t.ERR_LOCATION_COUNTRY_RESTRICTED
      );
      const districtId = Number(rawValue);
      assertOrThrow(!Number.isNaN(districtId), 400, t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_TYPE);
      const resolved = geoCache.resolveGeoRefByDistrictId(districtId);
      assertOrThrow(resolved, 400, t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_COORDS);
      return resolved;
    }
    validateDefaultValue(
      rawValue,
      String(parameter.parameterType) as VirtualParameterType,
      parameter.categories,
      parameter.discreteCount,
      lang
    );
    return rawValue;
  };

  const normalizedByRowKey = new Map<string, unknown>();
  for (const rowKey of recordIds) {
    const row = rowsByKey.get(rowKey);
    assertOrThrow(row, 404, t.VIRTUALPARAM_ROW_NOT_FOUND(rowKey));
    const rawValue =
      input.recordValues && Object.prototype.hasOwnProperty.call(input.recordValues, rowKey)
        ? input.recordValues[rowKey]
        : input.value;
    normalizedByRowKey.set(rowKey, await normalizeRowValue(rawValue, row));
  }

  const companyId = String(externalDb.companyId);
  type BatchChangeItem = LogChange & { rowKey: string; resourceName?: string };
  const changesByRow = await withCompanyLog<BatchChangeItem[]>(
    {
      companyId,
      category: 'data',
      dataDbName: tenantConn.name,
      actionCode: 'data_record.updated',
      result: 'success',
      actor: audit.actorId ? { type: 'user', id: audit.actorId } : { type: 'system' },
      correlationId: audit.correlationId,
      context: {
        dataSource: { type: 'data_source', id: externalDbId, label: externalDb.name },
        table: aliasEntry?.alias ?? tableName,
      },
      entity: { type: 'virtual_parameter_value', id: parameterId },
    },
    async session => {
      const changes: BatchChangeItem[] = [];
      for (const rowKey of recordIds) {
        const nextValue = normalizedByRowKey.get(rowKey) ?? null;
        const previous = await dataModel
          .findOneAndUpdate(
            { $and: [{ [uniqueKeyParam.name]: rowKey }, itemFilter] },
            nextValue === null
              ? { $unset: { [parameter.name]: 1 } }
              : { $set: { [parameter.name]: nextValue } },
            { session, strict: false, returnDocument: 'before' }
          )
          .lean()
          .exec() as Record<string, unknown> | null;
        assertOrThrow(previous, 404, t.VIRTUALPARAM_ROW_NOT_FOUND(rowKey));
        const previousNormalized = previous[parameter.name] ?? null;
        if (!isDeepStrictEqual(previousNormalized, nextValue)) {
          const resourceName = displayNameField ? recordName(previous[displayNameField]) : undefined;
          changes.push({
            rowKey,
            resourceName,
            id: rowKey,
            entity: {
              type: 'virtual_parameter_value',
              id: parameterId,
              ...(resourceName ? { label: resourceName } : {}),
            },
            field: 'value',
            label: parameterLabel,
            ...(Object.prototype.hasOwnProperty.call(previous, parameter.name)
              ? { before: previous[parameter.name] }
              : {}),
            after: nextValue,
          });
        }
      }
      return changes;
    },
    changes =>
      changes.map(({ rowKey, resourceName: _rn, ...change }) =>
        changes.length === 1 ? { ...change, id: parameter.name } : { ...change, id: rowKey }
      ),
    changes =>
      changes.length === 1
        ? {
            entity: {
              type: 'data_record',
              id: changes[0].rowKey,
              ...(changes[0].resourceName ? { label: changes[0].resourceName } : {}),
            },
          }
        : {}
  );
  registry.removeModel(tenantConn, collectionName);

  const updatedCount = changesByRow.result.length;
  if (updatedCount > 0) {
    await bumpCompanyReportDataRevision(companyId);
  }
  return {
    status: 'updated' as const,
    parameterId,
    requestedCount: recordIds.length,
    updatedCount,
    rejectedCount: 0,
    failedCount: 0,
    errors: [],
  };
};

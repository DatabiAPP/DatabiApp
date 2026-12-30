import { Types, type PipelineStage } from 'mongoose';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getExternalDbOrThrow, getTableOrThrow } from './externalDbService.js';
import { getVirtualParamsByTable, resolveTenantModel } from './virtualParamService.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { GeoDataCache } from '../utils/geoDataCache.js';
import {
  filterConfigurationParams,
  removeConfigurationParamFields,
  resolveOriginKey,
} from '../utils/modelUtils.js';
import type {
  ITable,
  IParam,
  VirtualParam,
  IPaginatedRequest,
  IPaginationInfo,
  IPaginatedResponse,
  ITableDataRequest,
} from '@ikxvxn/databi-sharedtypes';
import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  MAX_PAGE_SIZE,
  DEFAULT_PAGE_SIZE,
  formatBaseCurrencyAmountLabel,
  getTableAliasEntry,
} from '@ikxvxn/databi-sharedtypes';
import { buildLogicalRuleSetStage } from '../utils/logicalRuleCompiler.js';
import {
  getCalculatedLogicalRules,
  getSharedLogicalRuleParams,
} from '../utils/logicalRuleMetadata.js';
import { getUtcDayRangeForTimeZone, getUtcDayRangeFromDisplayDate } from '../utils/dateUtils.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { IMPORTED_AT_FIELD } from '../utils/importDateMetadata.js';
import {
  buildAnyMissingRequiredParameterCondition,
  buildMissingRequiredParameterCondition,
  buildMissingRequiredParameterExpr,
  getMissingRequiredParameterNames,
  REQUIRED_PARAMETER_PROVIDER,
} from '../utils/requiredParameterUtils.js';
import { getRequiredParameterNamesForTable } from './companyRequiredParameterService.js';
import { buildCustomerHierarchy, readCustomerReferences } from '../utils/customerHierarchy.js';
import { executeItemReferenceAggregate, getItemReferenceReadStages, getItemTypeReadFilter } from './itemTypeReadService.js';
import { getOriginTableBaseCurrencyStrategy } from '../externalDbHelpers/originStrategyHandlers.js';
import { getEffectiveCompanyAdvancedSettings } from './companyAdvancedSettingsService.js';
import { getCompanyCurrencyForSource } from '../reports/currency.js';
export { buildEnabledItemTypeFilter } from './itemTypeReadService.js';

async function getBaseCurrencySchemaParam(
  externalDb: { _id?: unknown; companyId?: unknown; typeOfOrigin?: unknown },
  tableName: string
): Promise<IParam | undefined> {
  const strategy = getOriginTableBaseCurrencyStrategy(String(externalDb.typeOfOrigin));
  if (!strategy?.getTableSpec(tableName)) return undefined;
  const effective = await getEffectiveCompanyAdvancedSettings(String(externalDb.companyId));
  const baseCurrency = effective.settings.baseCurrency ?? 'CRC';
  return {
    name: strategy.fieldName,
    alias: formatBaseCurrencyAmountLabel(baseCurrency),
    type: 'number',
    isKey: false,
  };
}

export interface TableDataQuery extends Omit<ITableDataRequest, 'importDate'> {
  importDate?: string;
  timeZone?: string;
  filters?: Record<string, unknown>;
}

export async function getDataRecordReadTarget(
  externalDbId: string,
  tableName: string,
  rowKey: string,
  lang?: string
) {
  const { externalDb, table, dataModel } = await resolveTenantModel(externalDbId, tableName, lang);
  const key = table.params?.find(param => param.isKey);
  assertOrThrow(key, 400, getServerTexts(lang).VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(tableName));
  const aliases = getTableAliasEntry(resolveOriginKey(String(externalDb.typeOfOrigin)), table.name, lang);
  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const itemStages = await getItemReferenceReadStages(externalDb, table);
  const row = itemStages.length
    ? (await executeItemReferenceAggregate(dataModel, [
        { $match: { $and: [{ [key.name]: rowKey }, itemFilter] } },
        ...itemStages,
        { $project: { [key.name]: 1 } },
        { $limit: 1 },
      ], lang))[0]
    : await dataModel.findOne({ $and: [{ [key.name]: rowKey }, itemFilter] })
        .select({ [key.name]: 1 }).lean().exec();
  assertOrThrow(row, 404, getServerTexts(lang).VIRTUALPARAM_ROW_NOT_FOUND(rowKey));
  return {
    companyId: String(externalDb.companyId),
    entity: { type: 'data_record', id: rowKey },
    context: {
      dataSource: { type: 'data_source', id: externalDbId, label: externalDb.name },
      table: aliases?.alias ?? table.name,
    },
  };
}

export async function getDataTableExportTarget(
  externalDbId: string,
  tableName: string,
  lang?: string
) {
  const { externalDb, table } = await resolveTenantModel(externalDbId, tableName, lang);
  const aliases = getTableAliasEntry(resolveOriginKey(String(externalDb.typeOfOrigin)), table.name, lang);
  const tableLabel = aliases?.alias ?? table.name;
  return {
    companyId: String(externalDb.companyId),
    entity: { type: 'data_source_table', id: table.name, label: tableLabel },
    context: {
      dataSource: { type: 'data_source', id: externalDbId, label: externalDb.name },
      table: tableLabel,
    },
  };
}

export interface RequiredParameterCompleteness {
  requiredParameterNames: string[];
  incompleteRowCount: number;
  missingRequiredParameterCounts?: Record<string, number>;
}

export interface TableDataResponse extends IPaginatedResponse<Record<string, unknown>> {
  requiredParameterStatus?: RequiredParameterCompleteness;
  customerTreeMaxDepth?: number;
}

export async function getParamSuggestions(
  externalDbId: string,
  tableName: string,
  paramName: string,
  search = '',
  limit = 20,
  lang?: string
): Promise<string[]> {
  const t = getServerTexts(lang);
  const { dataModel, externalDb, table } = await resolveTenantModel(externalDbId, tableName, lang);
  const virtualParams = await getVirtualParamsByTable(externalDbId, tableName, undefined, lang);
  const virtualParam = virtualParams.find(param => param.name === paramName);
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);
  assertOrThrow(virtualParam.parameterType === 'text', 400, t.VIRTUALPARAM_SUGGESTIONS_TEXT_ONLY);

  const normalizedSearch = search.trim();
  const query = normalizedSearch
    ? { [paramName]: { $regex: escapeRegex(normalizedSearch), $options: 'i' } }
    : {};
  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const itemStages = await getItemReferenceReadStages(externalDb, table);
  const distinctValues = itemStages.length
    ? (await executeItemReferenceAggregate<{ _id: unknown }>(dataModel, [
        { $match: { $and: [query, itemFilter] } },
        ...itemStages,
        { $group: { _id: `$${paramName}` } },
      ], lang)).map(row => row._id)
    : await dataModel.collection.distinct(paramName, { $and: [query, itemFilter] });
  const uniqueValues = new Map<string, string>();

  for (const value of distinctValues) {
    if (typeof value !== 'string') continue;
    const trimmedValue = value.trim();
    if (!trimmedValue) continue;
    const normalizedValue = trimmedValue.toLocaleLowerCase();
    if (!uniqueValues.has(normalizedValue)) uniqueValues.set(normalizedValue, trimmedValue);
  }

  return [...uniqueValues.values()]
    .sort((left, right) => left.localeCompare(right, 'es', { sensitivity: 'base' }))
    .slice(0, limit);
}

/**
 * Construye un filtro $or de MongoDB para búsqueda multi-tipo.
 * Dado un término de búsqueda y los parámetros de la tabla,
 * genera condiciones para cada tipo de campo soportado.
 */
export function buildSearchFilter(
  search: string,
  params: IParam[],
  searchColumns?: string[]
): Record<string, unknown> {
  // Si searchColumns viene definido, filtrar solo esas columnas
  const targetParams = searchColumns?.length
    ? params.filter(p => searchColumns.includes(p.name))
    : params;

  const conditions: Record<string, unknown>[] = [];
  const searchTrimmed = search.trim();
  const searchAsNumber = Number(searchTrimmed);
  const isNumericSearch = !isNaN(searchAsNumber) && searchTrimmed !== '';

  for (const param of targetParams) {
    const type = param.type.toLowerCase();

    if (type === 'date' || type === 'datetime' || type === 'timestamp') {
      const dayRange = getUtcDayRangeFromDisplayDate(searchTrimmed);
      if (dayRange) {
        conditions.push({ [param.name]: { $gte: dayRange.start, $lt: dayRange.end } });
      }
    } else if (type === 'string' || type === 'text') {
      // Cada palabra debe aparecer en el mismo campo; así se toleran espacios
      // repetidos o diferencias de separación en nombres compuestos.
      const textTokens = searchTrimmed.split(/\s+/).filter(Boolean);
      if (textTokens.length === 0) continue;
      const textConditions = textTokens.map(token => ({
        [param.name]: { $regex: escapeRegex(token), $options: 'i' },
      }));
      conditions.push(textConditions.length > 1 ? { $and: textConditions } : textConditions[0]);
    } else if ((type === 'number' || type === 'int' || type === 'float') && isNumericSearch) {
      conditions.push({ [param.name]: searchAsNumber });
    }
  }

  if (conditions.length === 0) return {};
  return { $or: conditions };
}

// Combina parámetros persistidos con reglas lógicas disponibles por defecto.
function mergeVirtualParamSchema(
  persistedParams: Awaited<ReturnType<typeof getVirtualParamsByTable>>,
  defaultRules: ReturnType<typeof getSharedLogicalRuleParams>,
  aliases: Record<string, string> | undefined
): IParam[] {
  const params: IParam[] = persistedParams.map(param => ({
    name: param.name,
    alias: aliases?.[param.name] ?? param.name,
    type: param.parameterType,
    isKey: false,
    populationMethod: param.populationMethod,
    ...(param.name === 'publicPrice' && param.populationMethod === 'logical_rule'
      ? { logicalExpression: param.expression }
      : {}),
  }));

  for (const rule of defaultRules) {
    if (!params.some(param => param.name === rule.name)) {
      params.push({
        name: rule.name,
        alias: aliases?.[rule.name] ?? rule.name,
        type: rule.parameterType,
        isKey: false,
        populationMethod: 'logical_rule',
        ...(rule.name === 'publicPrice' ? { logicalExpression: rule.expression } : {}),
      });
    }
  }
  return params;
}

/**
 * Obtiene los datos paginados de una tabla dinámica.
 */
export async function getTableData(
  query: TableDataQuery,
  lang?: string
): Promise<TableDataResponse> {
  const {
    externalDbId,
    tableName,
    page = 1,
    limit = DEFAULT_PAGE_SIZE,
    sortBy,
    sortOrder = 'asc',
    search,
    searchColumns,
    importDate,
    timeZone,
    incompleteOnly = false,
    customerTree = false,
    missingRequiredParameter,
    filters,
  } = query;
  const t = getServerTexts(lang);

  // Validar y limitar parámetros
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(Math.max(1, limit), MAX_PAGE_SIZE);
  const skip = (safePage - 1) * safeLimit;

  // Obtener la BD externa y validar
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const table = getTableOrThrow(externalDb, tableName, lang);
  const itemFilter = await getItemTypeReadFilter(externalDb, table.name);
  const isQuickBooks =
    String(externalDb.typeOfOrigin) === REQUIRED_PARAMETER_PROVIDER;
  assertOrThrow(!customerTree || (isQuickBooks && table.name === 'Customer' && !sortBy),
    400, t.CUSTOMER_TREE_CUSTOMER_ONLY);
  const requiredParameterNames =
    isQuickBooks && externalDb.companyId
      ? await getRequiredParameterNamesForTable(String(externalDb.companyId), tableName)
      : [];
  assertOrThrow(
    (!incompleteOnly && missingRequiredParameter === undefined) || isQuickBooks,
    400,
    t.ERR_REQUIRED_PARAMETERS_FILTER_QUICKBOOKS_ONLY
  );
  assertOrThrow(
    missingRequiredParameter === undefined ||
      requiredParameterNames.includes(missingRequiredParameter),
    400,
    t.ERR_REQUIRED_PARAMETER_NOT_CONFIGURED
  );
  assertOrThrow(
    (importDate === undefined) === (timeZone === undefined),
    400,
    t.ERR_IMPORT_DATE_FILTER_REQUIRED
  );
  const importDateRange =
    importDate !== undefined && timeZone !== undefined
      ? getUtcDayRangeForTimeZone(importDate, timeZone)
      : undefined;
  if (importDate !== undefined && timeZone !== undefined) {
    assertOrThrow(
      String(externalDb.typeOfOrigin) === 'quickbooks_desktop',
      400,
      t.ERR_IMPORT_DATE_FILTER_QUICKBOOKS_ONLY
    );
    assertOrThrow(importDateRange, 400, t.ERR_IMPORT_DATE_FILTER_INVALID);
  }

  // Resolver la conexión del tenant dueño de esta fuente de datos
  const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
  assertOrThrow(company?.dataDbName, 500, 'La empresa no tiene BD de datos configurada');
  const tenantConn = getTenantConnection(company.dataDbName as string);

  // Obtener modelo dinámico desde la BD del tenant
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName(tableName, externalDbId);
  const DynModel = registry.getDynamicModel(tenantConn, collectionName, table.params);
  const itemStages = await getItemReferenceReadStages(externalDb, table);
  const virtualParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const defaultLogicalRules = getSharedLogicalRuleParams(externalDb.typeOfOrigin, tableName).filter(
    rule => rule.name !== IMPORTED_AT_FIELD
  );
  const calculatedFields = getCalculatedLogicalRules(
    externalDb.typeOfOrigin,
    tableName,
    virtualParams
  );

  const calculatedFieldsStage = buildLogicalRuleSetStage(calculatedFields, {
    databaseId: externalDbId,
    tableName,
  });
  const baseCurrencyStrategy = getOriginTableBaseCurrencyStrategy(String(externalDb.typeOfOrigin));
  const hasBaseCurrencySpec = Boolean(baseCurrencyStrategy?.getTableSpec(tableName));
  const effectiveBaseCurrencySettings = hasBaseCurrencySpec
    ? await getEffectiveCompanyAdvancedSettings(String(externalDb.companyId))
    : undefined;
  const baseCurrencySource =
    hasBaseCurrencySpec && effectiveBaseCurrencySettings
      ? getCompanyCurrencyForSource(effectiveBaseCurrencySettings.settings, externalDbId)
      : undefined;
  const baseCurrencyPlan =
    baseCurrencyStrategy && effectiveBaseCurrencySettings && baseCurrencySource
      ? baseCurrencyStrategy.buildPipelineStages({
          externalDb,
          tableName,
          calculatedRules: calculatedFields,
          companyCurrency: {
            ...baseCurrencySource,
            configured: effectiveBaseCurrencySettings.configured,
          },
          lang,
        })
      : undefined;
  const baseCurrencyParam: IParam[] = baseCurrencyPlan
    ? [{ name: AMOUNT_IN_BASE_CURRENCY_FIELD, type: 'number', isKey: false }]
    : [];
  const customerReferences = isQuickBooks && table.name === 'Customer'
    ? await readCustomerReferences(DynModel)
    : undefined;
  const customerHierarchy = customerReferences && buildCustomerHierarchy(customerReferences);

  // Construir query de MongoDB
  const mongoQuery: Record<string, unknown> = {};
  const visibleTableParams = filterConfigurationParams(
    (table.params ?? []).filter(param => param.name !== IMPORTED_AT_FIELD),
    externalDb.typeOfOrigin,
    table.name
  );
  const searchableParams = [
    ...visibleTableParams,
    ...baseCurrencyParam,
    ...mergeVirtualParamSchema(virtualParams, defaultLogicalRules, undefined),
  ];

  // Búsqueda en campos (multi-tipo con nueva función)
  if (search && searchableParams.length > 0) {
    const searchFilter = buildSearchFilter(search, searchableParams, searchColumns);
    Object.assign(mongoQuery, searchFilter);
  }

  // Filtros adicionales
  if (filters) {
    Object.assign(mongoQuery, filters);
  }
  const requiredParameterMatch = missingRequiredParameter
    ? buildMissingRequiredParameterCondition(missingRequiredParameter)
    : incompleteOnly
      ? buildAnyMissingRequiredParameterCondition(requiredParameterNames) ?? {
          _id: { $exists: false },
        }
      : undefined;
  const resultMatch =
    requiredParameterMatch && Object.keys(mongoQuery).length > 0
      ? { $and: [mongoQuery, requiredParameterMatch] }
      : requiredParameterMatch ?? mongoQuery;
  const importDateMatch = importDateRange
    ? {
        [IMPORTED_AT_FIELD]: {
          $gte: importDateRange.start,
          $lt: importDateRange.end,
        },
      }
    : undefined;

  // Construir ordenamiento
  const sortOptions: Record<string, 1 | -1> = {};
  if (sortBy) {
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;
  }

  const dataPipeline: PipelineStage.FacetPipelineStage[] = [];
  if (Object.keys(itemFilter).length) dataPipeline.push({ $match: itemFilter });
  if (importDateMatch) dataPipeline.push({ $match: importDateMatch });
  const requiresCalculatedFieldsBeforePagination = Boolean(
    search || sortBy || incompleteOnly || missingRequiredParameter || (filters && Object.keys(filters).length)
  );
  const searchTrimmed = search?.trim() ?? '';
  const isNumericBaseCurrencySearch = Boolean(
    searchTrimmed !== '' &&
      Number.isFinite(Number(searchTrimmed)) &&
      (!searchColumns?.length || searchColumns.includes(AMOUNT_IN_BASE_CURRENCY_FIELD))
  );
  const requiresBaseCurrencyBeforePagination = Boolean(
    baseCurrencyPlan &&
      (baseCurrencyPlan.enforcesSingleCurrencyFilter ||
        sortBy === AMOUNT_IN_BASE_CURRENCY_FIELD ||
        Boolean(filters && Object.prototype.hasOwnProperty.call(filters, AMOUNT_IN_BASE_CURRENCY_FIELD)) ||
        isNumericBaseCurrencySearch)
  );
  if (calculatedFieldsStage && requiresCalculatedFieldsBeforePagination) {
    dataPipeline.push(calculatedFieldsStage);
  }
  if (baseCurrencyPlan && requiresBaseCurrencyBeforePagination) {
    dataPipeline.push(...baseCurrencyPlan.stages);
  }
  dataPipeline.push({ $match: resultMatch });
  dataPipeline.push(...itemStages);
  let hierarchyPageOrder: Map<string, number> | undefined;
  let familyCount: number | undefined;
  if (customerHierarchy && customerReferences && !sortBy) {
    // Choose the page from lightweight references before loading the full rows.
    const candidates = importDateMatch || Object.keys(resultMatch).length
      ? await DynModel.aggregate<{ _id: Types.ObjectId; Id?: string }>([
          ...dataPipeline,
          { $project: { Id: 1 } },
        ]).exec()
      : customerReferences;
    candidates.sort((a, b) =>
      customerHierarchy.compare(a.Id, b.Id) || String(a._id).localeCompare(String(b._id))
    );
    let pageIds: Types.ObjectId[];
    if (customerTree) {
      const families = new Map<string, { rows: Types.ObjectId[]; hasSubcustomers: boolean }>();
      for (const row of candidates) {
        const root = customerHierarchy.root(row.Id);
        const key = root === undefined ? `row:${row._id}` : `family:${root}`;
        const family = families.get(key) ?? { rows: [], hasSubcustomers: false };
        family.rows.push(row._id);
        if (root !== undefined && root !== row.Id) family.hasSubcustomers = true;
        families.set(key, family);
      }
      familyCount = families.size;
      pageIds = [...families.values()]
        .sort((a, b) => Number(b.hasSubcustomers) - Number(a.hasSubcustomers))
        .slice(skip, skip + safeLimit)
        .flatMap(family => family.rows);
    } else {
      pageIds = candidates.slice(skip, skip + safeLimit).map(row => row._id);
    }
    hierarchyPageOrder = new Map(pageIds.map((id, index) => [String(id), index]));
    dataPipeline.unshift({ $match: { _id: { $in: pageIds } } });
    if (!customerTree) dataPipeline.push({ $limit: safeLimit });
  } else {
    if (Object.keys(sortOptions).length > 0) dataPipeline.push({ $sort: sortOptions });
    dataPipeline.push({ $skip: skip }, { $limit: safeLimit });
  }
  if (calculatedFieldsStage && !requiresCalculatedFieldsBeforePagination) {
    dataPipeline.push(calculatedFieldsStage);
  }
  // Sin $lookup dentro de $facet cuando hay itemStages; en ese caso se hidrata solo la página resultante.
  if (baseCurrencyPlan && !requiresBaseCurrencyBeforePagination && !itemStages.length) {
    dataPipeline.push(...baseCurrencyPlan.stages);
  }

  const countPipeline: PipelineStage.FacetPipelineStage[] = [];
  if (Object.keys(itemFilter).length) countPipeline.push({ $match: itemFilter });
  if (importDateMatch) countPipeline.push({ $match: importDateMatch });
  if (calculatedFieldsStage && requiresCalculatedFieldsBeforePagination) {
    countPipeline.push(calculatedFieldsStage);
  }
  if (baseCurrencyPlan && requiresBaseCurrencyBeforePagination) {
    countPipeline.push(...baseCurrencyPlan.stages);
  }
  countPipeline.push({ $match: resultMatch }, ...itemStages, { $count: 'total' });

  const incompleteCondition = isQuickBooks
    ? buildAnyMissingRequiredParameterCondition(requiredParameterNames)
    : undefined;
  const incompleteGroupStage: PipelineStage.FacetPipelineStage | null =
    incompleteCondition
      ? {
          $group: {
            _id: null,
            total: { $sum: 1 },
            ...Object.fromEntries(
              requiredParameterNames.map((name, index) => [
                `param_${index}`,
                {
                  $sum: {
                    $cond: [buildMissingRequiredParameterExpr(name), 1, 0],
                  },
                },
              ])
            ),
          },
        }
      : null;
  const incompleteCountPipeline: PipelineStage.FacetPipelineStage[] =
    incompleteCondition && incompleteGroupStage
      ? [
          { $match: { $and: [itemFilter, incompleteCondition] } },
          ...(baseCurrencyPlan?.enforcesSingleCurrencyFilter ? baseCurrencyPlan.stages : []),
          ...itemStages,
          incompleteGroupStage,
        ]
      : [];

  // El cálculo ocurre en MongoDB antes de filtrar, ordenar y paginar.
  let data: Record<string, unknown>[];
  let countRows: { total: number }[];
  let incompleteCountRows: Array<{ total: number } & Record<string, number>>;
  if (itemStages.length) {
    const sharedEnd = dataPipeline.indexOf(itemStages[0]) + itemStages.length;
    // Las reglas que modifican la referencia deben evaluarse antes del lookup de su rama.
    const calculatedReference = calculatedFieldsStage && requiresCalculatedFieldsBeforePagination &&
      (['ItemId', 'ItemName', '__databiReferencedItems'].some(name => calculatedFields.has(name)) ||
        JSON.stringify(calculatedFieldsStage).includes('$__databiReferencedItems'));
    const shareLookup = incompleteCountPipeline.length > 0 && !calculatedReference &&
      !(requiresBaseCurrencyBeforePagination && baseCurrencyPlan?.requiresJoin) &&
      !baseCurrencyPlan?.enforcesSingleCurrencyFilter &&
      !JSON.stringify(resultMatch).includes('__databiReferencedItems');
    // El conteo global de incompletos obliga a consultar referencias de toda la colección.
    const shared = shareLookup ? [itemStages[0]] :
      incompleteCountPipeline.length ? [] : dataPipeline.slice(0, sharedEnd);
    const branch = (pipeline: PipelineStage.FacetPipelineStage[]) =>
      shareLookup ? pipeline.filter(stage => stage !== itemStages[0]) : pipeline;
    const [result] = await executeItemReferenceAggregate<{
      data: Record<string, unknown>[];
      count: { total: number }[];
      incomplete?: Array<{ total: number } & Record<string, number>>;
    }>(DynModel, [
      ...shared,
      { $facet: {
        data: shareLookup ? branch(dataPipeline) : shared.length ? dataPipeline.slice(sharedEnd) : dataPipeline,
        count: shareLookup ? branch(countPipeline) : shared.length ? [{ $count: 'total' }] : countPipeline,
        ...(incompleteCountPipeline.length ? { incomplete: branch(incompleteCountPipeline) } : {}),
      } },
    ], lang);
    data = result?.data ?? [];
    countRows = result?.count ?? [];
    incompleteCountRows = result?.incomplete ?? [];
    if (baseCurrencyPlan && !requiresBaseCurrencyBeforePagination && data.length > 0 && tenantConn.db) {
      // Hydrate only the current page using the same MongoDB Decimal128 stages without re-reading the source collection.
      const hydrated = await tenantConn.db
        .aggregate<{ _id: unknown; [AMOUNT_IN_BASE_CURRENCY_FIELD]?: number | null }>([
          { $documents: data },
          ...baseCurrencyPlan.stages,
          { $project: { _id: 1, [AMOUNT_IN_BASE_CURRENCY_FIELD]: 1 } },
        ])
        .toArray();
      const hydratedById = new Map(
        hydrated.map(row => [String(row._id), row[AMOUNT_IN_BASE_CURRENCY_FIELD] ?? null])
      );
      data = data.map(row => ({
        ...row,
        [AMOUNT_IN_BASE_CURRENCY_FIELD]: hydratedById.get(String(row._id)) ?? null,
      }));
    }
  } else {
    [data, countRows, incompleteCountRows] = await Promise.all([
      executeItemReferenceAggregate<Record<string, unknown>>(DynModel, dataPipeline, lang),
      familyCount === undefined
        ? executeItemReferenceAggregate<{ total: number }>(DynModel, countPipeline, lang)
        : Promise.resolve([{ total: familyCount }]),
      incompleteCountPipeline.length > 0
        ? executeItemReferenceAggregate<{ total: number } & Record<string, number>>(
            DynModel,
            incompleteCountPipeline,
            lang
          )
        : Promise.resolve([] as Array<{ total: number } & Record<string, number>>),
    ]);
  }
  const totalItems = countRows[0]?.total ?? 0;
  const incompleteRow = incompleteCountRows[0];
  const incompleteRowCount = incompleteRow?.total ?? 0;
  const missingRequiredParameterCounts = isQuickBooks
    ? Object.fromEntries(
        requiredParameterNames.map((name, index) => [
          name,
          incompleteRow?.[`param_${index}`] ?? 0,
        ])
      )
    : undefined;
  if (hierarchyPageOrder) {
    const order = hierarchyPageOrder;
    data.sort((a, b) => (order.get(String(a._id)) ?? order.size) -
      (order.get(String(b._id)) ?? order.size));
  }

  // Mover cada VirtualParam a row.virtualParams[name] (fuera del top-level del row).
  // geolocation se resuelve a { provincia, canton, distrito } (mismo shape que
  // GET /geo/distritos/:idDistrito/ancestry) para que el cliente pre-seleccione
  // el editor en cascada sin parsear strings ni resolver IDs por su cuenta.
  const virtualParamNames = Array.from(
    new Set([
      ...virtualParams.map(param => param.name),
      ...defaultLogicalRules.map(rule => rule.name),
    ])
  );
  const geoParamNames = new Set(
    virtualParams.filter(vp => vp.parameterType === 'geolocation').map(vp => vp.name)
  );

  let resolvedData = (data as Record<string, unknown>[]).map(row =>
    isQuickBooks
      ? {
          ...row,
          missingRequiredParameters: getMissingRequiredParameterNames(
            row,
            requiredParameterNames
          ),
        }
      : row
  );
  if (virtualParamNames.length > 0) {
    const geoCache = GeoDataCache.getInstance();
    if (geoParamNames.size > 0) await geoCache.ensureLoaded();

    resolvedData = resolvedData.map(row => {
      const transformed: Record<string, unknown> = { ...row };
      const virtualParamValues: Record<string, unknown> = {};

      for (const name of virtualParamNames) {
        if (!(name in transformed)) continue; // sin valor guardado para esta fila
        const rawValue = transformed[name];
        delete transformed[name];

        if (
          geoParamNames.has(name) &&
          rawValue &&
          typeof rawValue === 'object' &&
          !Array.isArray(rawValue)
        ) {
          const ancestry = geoCache.resolveGeoRefToAncestry(
            rawValue as { provinceId?: number; cantonId?: number; districtId?: number }
          );
          virtualParamValues[name] = ancestry ?? rawValue;
        } else {
          virtualParamValues[name] = rawValue;
        }
      }

      transformed.virtualParams = virtualParamValues;
      return transformed;
    });
  }

  resolvedData = resolvedData.map(row => {
    const visibleRow = removeConfigurationParamFields(row, externalDb.typeOfOrigin, table.name);
    if (String(externalDb.typeOfOrigin) === 'quickbooks_desktop') {
      visibleRow[IMPORTED_AT_FIELD] = visibleRow[IMPORTED_AT_FIELD] ?? null;
    }
    if (customerHierarchy) {
      visibleRow.customerHierarchy = customerHierarchy.label(row.Id, lang);
      visibleRow.customerHierarchyDepth = customerHierarchy.depth(row.Id);
      if (customerTree) Object.assign(visibleRow, customerHierarchy.fields(row.Id, externalDbId));
    }
    return visibleRow;
  });

  const totalPages = Math.ceil(totalItems / safeLimit);

  return {
    data: resolvedData,
    ...(customerHierarchy ? { customerTreeMaxDepth: customerHierarchy.maxDepth() } : {}),
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
    ...(isQuickBooks
      ? {
          requiredParameterStatus: {
            requiredParameterNames,
            incompleteRowCount,
            missingRequiredParameterCounts,
          },
        }
      : {}),
  };
}

/**
 * Obtiene el esquema (params) de una tabla específica, incluyendo los parámetros
 * enriquecidos (VirtualParam) como columnas adicionales para que el visor de datos
 * los muestre junto a los campos regulares.
 * Retorna siempre todos los params. El cliente decide qué mostrar.
 */
export async function getTableSchema(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<ITable> {
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const table = getTableOrThrow(externalDb, tableName, lang);
  const allParams = filterConfigurationParams(
    (table.params ?? []).filter(param => param.name !== IMPORTED_AT_FIELD),
    externalDb.typeOfOrigin,
    table.name
  );

  // Obtener parámetros enriquecidos y convertirlos a IParam para que el cliente
  // los vea como columnas del visor.
  const virtualParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const aliasEntry = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    lang
  );
  const virtualParamsAsIParam = mergeVirtualParamSchema(
    virtualParams,
    getSharedLogicalRuleParams(externalDb.typeOfOrigin, tableName).filter(
      rule => rule.name !== IMPORTED_AT_FIELD
    ),
    aliasEntry?.paramAliases
  );
  const baseCurrencyParam = await getBaseCurrencySchemaParam(externalDb, tableName);

  return {
    ...table,
    params: [
      ...allParams,
      ...(baseCurrencyParam ? [baseCurrencyParam] : []),
      ...virtualParamsAsIParam,
    ],
  };
}

/**
 * Obtiene los nombres de las columnas disponibles para una tabla.
 */
export async function getTableColumns(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<{ name: string; alias: string | undefined; type: string }[]> {
  const table = await getTableSchema(externalDbId, tableName, lang);

  if (!table.params || table.params.length === 0) {
    return [];
  }

  return table.params.map((p: IParam) => ({
    name: p.name,
    alias: p.alias,
    type: p.type,
  }));
}

/**
 * Devuelve el esquema completo separado en visible e hidden.
 * Los VirtualParams (enriquecidos) siempre se consideran columnas visibles.
 */
export async function getTableFullSchema(
  externalDbId: string,
  tableName: string,
  lang?: string
): Promise<{ visible: IParam[]; hidden: IParam[] }> {
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const table = getTableOrThrow(externalDb, tableName, lang);
  const allParams = filterConfigurationParams(
    (table.params ?? []).filter(param => param.name !== IMPORTED_AT_FIELD) as Array<
      IParam & { visible?: boolean }
    >,
    externalDb.typeOfOrigin,
    table.name
  );

  const visible = allParams.filter(p => p.visible === true);
  const hidden = allParams.filter(p => p.visible !== true);

  const virtualParams = await getVirtualParamsByTable(
    externalDbId,
    tableName,
    String(externalDb.typeOfOrigin)
  );
  const aliasEntry = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    lang
  );
  const virtualParamsAsIParam = mergeVirtualParamSchema(
    virtualParams,
    getSharedLogicalRuleParams(externalDb.typeOfOrigin, tableName).filter(
      rule => rule.name !== IMPORTED_AT_FIELD
    ),
    aliasEntry?.paramAliases
  );
  const baseCurrencyParam = await getBaseCurrencySchemaParam(externalDb, tableName);

  return {
    visible: [
      ...visible,
      ...(baseCurrencyParam ? [baseCurrencyParam] : []),
      ...virtualParamsAsIParam,
    ],
    hidden,
  };
}

import mongoose from 'mongoose';
import ExcelJS from 'exceljs';
import type {
  VirtualParam,
  VirtualParameterType,
  ITable,
  IParam,
  ITablexParamsSuggestions,
  LogicalRuleExpression,
} from '@ikxvxn/databi-sharedtypes';
import {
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
} from '../utils/logicalRuleMetadata.js';

const TEMPLATE_ROW_LIMIT = 500000;
const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';
const CUSTOMER_TEXT_PARAMETER_TYPE = 'text';
const CUSTOMER_TABLE_NAME_NORMALIZED = CUSTOMER_TABLE_NAME.toLowerCase();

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
  lang?: string
): Promise<VirtualParam> => {
  const t = getServerTexts(lang);
  assertOrThrow(payload.name !== IMPORTED_AT_FIELD, 400, t.VIRTUALPARAM_RESERVED_IMPORT_DATE);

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

    const reusedParam = await VirtualParamModel.findByIdAndUpdate(
      existing._id,
      { ...safeUpdates, status: 'configuring', errorMessage: undefined },
      { new: true }
    ).exec();

    await invalidateTenantCache(String(payload.externalDbId), payload.tableName as string, lang);
    return reusedParam!;
  }

  const session = await mongoose.startSession();
  let createdParam: VirtualParam | undefined;

  try {
    await session.withTransaction(async () => {
      const [virtualParam] = await VirtualParamModel.create(
        [{ ...payload, status: 'configuring' }],
        { session }
      );
      createdParam = virtualParam;

      await ExternalDb.updateOne(
        { _id: payload.externalDbId, 'tables.name': payload.tableName },
        { $push: { 'tables.$.virtualParamIds': virtualParam._id } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  await invalidateTenantCache(String(payload.externalDbId), payload.tableName as string, lang);
  return createdParam!;
};

/**
 * Obtiene un VirtualParam por ID.
 */
export const getVirtualParamById = async (id: string, lang?: string) => {
  const t = getServerTexts(lang);
  const virtualParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(
    virtualParam && virtualParam.name !== IMPORTED_AT_FIELD,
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
  const virtualParams = storedVirtualParams.filter(param => param.name !== IMPORTED_AT_FIELD);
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
    if (param.populationMethod === 'logical_rule' && !param.expression) {
      const expression = logicalExpressions.get(param.name);
      if (expression) param.set('expression', expression);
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
  return virtualParams.filter(param => param.name !== IMPORTED_AT_FIELD);
};

/**
 * Obtiene los parámetros de varias fuentes en una sola consulta.
 */
export const getVirtualParamsByDbs = async (externalDbIds: string[]) => {
  const virtualParams = await VirtualParamModel.find({ externalDbId: { $in: externalDbIds } }).exec();
  return virtualParams.filter(param => param.name !== IMPORTED_AT_FIELD);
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
  lang?: string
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

    const updatedParam = await VirtualParamModel.findByIdAndUpdate(id, filteredUpdates, {
      new: true,
    }).exec();
    assertOrThrow(updatedParam, 404, t.VIRTUALPARAM_NOT_FOUND);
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

  const updatedParam = await VirtualParamModel.findByIdAndUpdate(id, safeUpdates, {
    new: true,
  }).exec();
  assertOrThrow(updatedParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  await invalidateTenantCache(String(updatedParam!.externalDbId), updatedParam!.tableName, lang);
  return updatedParam;
};

/**
 * Elimina un VirtualParam.
 * 1. Transacción en la BD central: deleteOne + $pull de virtualParamIds.
 * 2. $unset de la columna física en la colección del tenant (best-effort, otra conexión).
 * 3. Invalida el cache del esquema dinámico.
 */
export const deleteVirtualParam = async (id: string, lang?: string) => {
  const t = getServerTexts(lang);

  const virtualParam = await VirtualParamModel.findById(id).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await VirtualParamModel.deleteOne({ _id: virtualParam!._id }, { session });
      await ExternalDb.updateOne(
        { _id: virtualParam!.externalDbId, 'tables.name': virtualParam!.tableName },
        { $pull: { 'tables.$.virtualParamIds': virtualParam!._id } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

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

  return virtualParam;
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

  const rows = (await dataModel.find({}).limit(TEMPLATE_ROW_LIMIT).lean().exec()) as Record<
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
      rowData[col.key] = getTableValueAlias(aliasEntry?.valueAliases?.[col.key], value) ?? value ?? '';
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
  lang?: string
): Promise<VirtualParam> => {
  const t = getServerTexts(lang);
  const virtualParam = await VirtualParamModel.findById(virtualParamId).exec();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);
  assertOrThrow(
    virtualParam!.name !== IMPORTED_AT_FIELD,
    400,
    t.VIRTUALPARAM_RESERVED_IMPORT_DATE
  );

  return processExcelUpload(virtualParamId, excelBuffer, lang);
};

/**
 * Procesa el Excel y devuelve el VirtualParam actualizado, manteniendo configuring si es exitoso.
 * Hace bulkWrite sobre la colección de datos del tenant emparejando por la clave única.
 */
async function processExcelUpload(
  virtualParamId: string,
  excelBuffer: ExcelJS.Buffer,
  lang?: string
): Promise<VirtualParam> {
  const t = getServerTexts(lang);

  try {
    const virtualParam = await VirtualParamModel.findById(virtualParamId).exec();
    assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);

    const { externalDb, table, dataModel, tenantConn, registry, collectionName } =
      await resolveTenantModel(String(virtualParam!.externalDbId), virtualParam!.tableName, lang);

    // Buscar el campo clave única de la tabla.
    const uniqueKeyParam = table.params?.find(p => p.isKey === true);
    assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(virtualParam!.tableName));

    const origin = resolveOriginKey(String(externalDb.typeOfOrigin));
    const aliasEntry = getTableAliasEntry(origin, virtualParam!.tableName, lang);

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
    const operations: Parameters<typeof dataModel.bulkWrite>[0] = [];
    const invalidRows: number[] = [];

    const columnIndex = getColumnIndexByAliasOrName(
      worksheet,
      virtualParam!.name,
      aliasEntry?.paramAliases
    );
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
          return;
        }

        const geoRef = geoCache.resolveGeoRefByDistrictId(districtId);
        if (!geoRef) {
          invalidRows.push(rowNumber);
          return;
        }

        operations.push({
          updateOne: {
            filter: { [uniqueKeyParam!.name]: uniqueKeyValue },
            update: { $set: { [virtualParam!.name]: geoRef } },
            upsert: false,
          },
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
          return;
        }

        operations.push({
          updateOne: {
            filter: { [uniqueKeyParam!.name]: uniqueKeyValue },
            update: { $set: { [virtualParam!.name]: isEmailParam ? emailValue : paramValue } },
            upsert: false,
          },
        });
      });
    }

    if (invalidRows.length > 0) {
      const sample = invalidRows.slice(0, 5).join(', ');
      const more = invalidRows.length > 5 ? ` y ${invalidRows.length - 5} más` : '';
      throw new AppError(t.VIRTUALPARAM_EXCEL_INVALID_VALUES(sample + more), 400);
    }

    assertOrThrow(operations.length > 0, 400, t.VIRTUALPARAM_EXCEL_NO_VALID_VALUES);

    // strict:false para permitir escribir la columna del parámetro enriquecido, que aún
    // no forma parte de table.params y sería descartada por el esquema estricto (dejando
    // un $set vacío -> "Update document requires atomic operators").
    await dataModel.bulkWrite(operations, { strict: false });

    const finalParam = await VirtualParamModel.findById(virtualParamId).exec();

    registry.removeModel(tenantConn, collectionName);
    return finalParam!;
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
    return errorParam!;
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
  await geoCache.ensureLoaded();

  const rows = (await dataModel.find({}).limit(TEMPLATE_ROW_LIMIT).lean().exec()) as Record<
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
      rowData[col.key] = getTableValueAlias(aliasEntry?.valueAliases?.[col.key], value) ?? value ?? '';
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
  lang?: string
): Promise<AllParamsUploadResult> => {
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
        lang
      );

      const operations: Parameters<typeof dataModel.bulkWrite>[0] = [];
      const invalidRows: number[] = [];

      const colIdx = getColumnIndexByAliasOrName(worksheet, dp.name, aliasEntry?.paramAliases);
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
            return;
          }

          const geoRef = geoCache.resolveGeoRefByDistrictId(districtId);
          if (!geoRef) {
            invalidRows.push(rowNumber);
            return;
          }

          operations.push({
            updateOne: {
              filter: { [uniqueKeyParam!.name]: uniqueKeyValue },
              update: { $set: { [dp.name!]: geoRef } },
              upsert: false,
            },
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
            return;
          }

          operations.push({
            updateOne: {
              filter: { [uniqueKeyParam!.name]: uniqueKeyValue },
              update: {
                $set: {
                  [dp.name!]:
                    dp.name === CUSTOMER_COUNTRY_PARAM
                      ? normalizedCountryValue
                      : isEmailParam
                        ? emailValue
                        : paramValue,
                },
              },
              upsert: false,
            },
          });
        });
      }

      if (invalidRows.length > 0) {
        const sample = invalidRows.slice(0, 5).join(', ');
        const more = invalidRows.length > 5 ? ` y ${invalidRows.length - 5} más` : '';
        throw new Error(t.VIRTUALPARAM_EXCEL_INVALID_VALUES(sample + more));
      }

      if (operations.length > 0) {
        await dataModel.bulkWrite(operations, { strict: false });
      }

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

  registry.removeModel(tenantConn, collectionName);
  return result;
};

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
  const { dataModel } = await resolveTenantModel(externalDbId, tableName, lang);
  return dataModel
    .countDocuments(
      {
        $or: [{ [paramName]: { $exists: false } }, { [paramName]: null }, { [paramName]: '' }],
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
  lang?: string
): Promise<RowParamUpdateResult> => {
  const t = getServerTexts(lang);

  const { externalDb, table, dataModel, tenantConn, registry, collectionName } =
    await resolveTenantModel(externalDbId, tableName, lang);

  const uniqueKeyParam = table.params?.find(p => p.isKey === true);
  assertOrThrow(uniqueKeyParam, 400, t.VIRTUALPARAM_TABLE_NO_UNIQUE_KEY(tableName));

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
  const paramNameByAlias = new Map(
    Object.entries(aliasEntry?.paramAliases ?? {}).map(([name, alias]) => [alias, name])
  );

  const existingRow = await dataModel
    .findOne({ [uniqueKeyParam.name]: rowKey })
    .select(
      `${countryParamName ?? CUSTOMER_COUNTRY_PARAM} ${clientTypeParamName ?? CUSTOMER_TYPE_PARAM}`
    )
    .lean()
    .exec();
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

  const updateResult = await dataModel.updateOne(
    { [uniqueKeyParam!.name]: rowKey },
    { $set: setOps },
    { strict: false }
  );
  assertOrThrow(updateResult.matchedCount > 0, 404, t.VIRTUALPARAM_ROW_NOT_FOUND(rowKey));

  const calculatedFields = getCalculatedLogicalRules(
    externalDb.typeOfOrigin,
    tableName,
    virtualParams
  );
  const calculatedStage = buildLogicalRuleSetStage(calculatedFields, {
    databaseId: externalDbId,
    tableName,
  });
  const refreshedRow = await dataModel
    .aggregate<Record<string, unknown>>([
      ...(calculatedStage ? [calculatedStage] : []),
      { $match: { [uniqueKeyParam.name]: rowKey } },
      { $limit: 1 },
    ])
    .exec();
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

import { Types } from 'mongoose';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getExternalDbOrThrow, getTableOrThrow } from './externalDbService.js';
import { getVirtualParamsByTable } from './virtualParamService.js';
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
  IPaginatedRequest,
  IPaginationInfo,
  IPaginatedResponse,
  ITableDataRequest,
} from '@ikxvxn/databi-sharedtypes';
import { MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE, getTableAliasEntry } from '@ikxvxn/databi-sharedtypes';

export interface TableDataQuery extends ITableDataRequest {
  filters?: Record<string, unknown>;
}

/**
 * Construye un filtro $or de MongoDB para búsqueda multi-tipo.
 * Dado un término de búsqueda y los parámetros de la tabla,
 * genera condiciones para cada tipo de campo soportado.
 */
function buildSearchFilter(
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

    if (type === 'string') {
      conditions.push({ [param.name]: { $regex: searchTrimmed, $options: 'i' } });
    } else if ((type === 'number' || type === 'int' || type === 'float') && isNumericSearch) {
      conditions.push({ [param.name]: searchAsNumber });
    }
    // Nota: se puede expandir para date y boolean en el futuro
  }

  if (conditions.length === 0) return {};
  return { $or: conditions };
}

function addItemInventoryCalculatedFields(
  rows: Record<string, unknown>[],
  tableName: string
): Record<string, unknown>[] {
  if (tableName !== 'ItemInventory') return rows;

  const toNumber = (value: unknown): number => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  };

  return rows.map(row => ({
    ...row,
    totalQuantity: toNumber(row.QuantityOnHand) + toNumber(row.QuantityOnOrder),
  }));
}

const itemInventoryTotalQuantityParam: IParam = {
  name: 'totalQuantity',
  alias: 'Cantidad Total',
  type: 'number',
  visible: true,
  computed: true,
  isKey: false,
};

/**
 * Obtiene los datos paginados de una tabla dinámica.
 */
export async function getTableData(
  query: TableDataQuery,
  lang?: string
): Promise<IPaginatedResponse<Record<string, unknown>>> {
  const {
    externalDbId,
    tableName,
    page = 1,
    limit = DEFAULT_PAGE_SIZE,
    sortBy,
    sortOrder = 'asc',
    search,
    searchColumns,
    filters,
  } = query;

  // Validar y limitar parámetros
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(Math.max(1, limit), MAX_PAGE_SIZE);
  const skip = (safePage - 1) * safeLimit;

  // Obtener la BD externa y validar
  const externalDb = await getExternalDbOrThrow(externalDbId, lang);
  const table = getTableOrThrow(externalDb, tableName, lang);

  // Resolver la conexión del tenant dueño de esta fuente de datos
  const company = await Company.findById(externalDb.companyId).select('dataDbName').lean();
  assertOrThrow(company?.dataDbName, 500, 'La empresa no tiene BD de datos configurada');
  const tenantConn = getTenantConnection(company.dataDbName as string);

  // Obtener modelo dinámico desde la BD del tenant
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName(tableName, externalDbId);
  const DynModel = registry.getDynamicModel(tenantConn, collectionName, table.params);

  // Construir query de MongoDB
  const mongoQuery: Record<string, unknown> = {};
  const visibleTableParams = filterConfigurationParams(
    table.params ?? [],
    externalDb.typeOfOrigin,
    table.name
  );

  // Búsqueda en campos (multi-tipo con nueva función)
  if (search && visibleTableParams.length > 0) {
    const searchFilter = buildSearchFilter(search, visibleTableParams, searchColumns);
    Object.assign(mongoQuery, searchFilter);
  }

  // Filtros adicionales
  if (filters) {
    Object.assign(mongoQuery, filters);
  }

  // Construir ordenamiento
  const sortOptions: Record<string, 1 | -1> = {};
  if (sortBy) {
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;
  }

  // Ejecutar consulta paginada en paralelo con count
  const [data, totalItems] = await Promise.all([
    DynModel.find(mongoQuery).sort(sortOptions).skip(skip).limit(safeLimit).lean().exec(),
    DynModel.countDocuments(mongoQuery).exec(),
  ]);

  // Mover cada VirtualParam a row.virtualParams[name] (fuera del top-level del row).
  // geolocation se resuelve a { provincia, canton, distrito } (mismo shape que
  // GET /geo/distritos/:idDistrito/ancestry) para que el cliente pre-seleccione
  // el editor en cascada sin parsear strings ni resolver IDs por su cuenta.
  const virtualParams = await getVirtualParamsByTable(externalDbId, tableName);
  const virtualParamNames = virtualParams.map(vp => vp.name);
  const geoParamNames = new Set(
    virtualParams.filter(vp => vp.parameterType === 'geolocation').map(vp => vp.name)
  );

  let resolvedData = data as Record<string, unknown>[];
  if (virtualParamNames.length > 0) {
    const geoCache = GeoDataCache.getInstance();
    if (geoParamNames.size > 0) await geoCache.ensureLoaded();

    resolvedData = (data as Record<string, unknown>[]).map(row => {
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

  resolvedData = resolvedData.map(row =>
    removeConfigurationParamFields(row, externalDb.typeOfOrigin, table.name)
  );
  resolvedData = addItemInventoryCalculatedFields(resolvedData, tableName);

  const totalPages = Math.ceil(totalItems / safeLimit);

  return {
    data: resolvedData,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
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
    table.params ?? [],
    externalDb.typeOfOrigin,
    table.name
  ).filter(param => param.computed !== true);

  // Obtener parámetros enriquecidos y convertirlos a IParam para que el cliente
  // los vea como columnas del visor.
  const virtualParams = await getVirtualParamsByTable(externalDbId, tableName);
  const aliasEntry = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    lang
  );
  const virtualParamsAsIParam: IParam[] = virtualParams.map(vp => ({
    name: vp.name,
    alias: aliasEntry?.paramAliases?.[vp.name] ?? vp.name,
    type: vp.parameterType,
    isKey: false,
  }));

  if (
    tableName === 'ItemInventory' &&
    !virtualParamsAsIParam.some(p => p.name === 'totalQuantity')
  ) {
    virtualParamsAsIParam.push(itemInventoryTotalQuantityParam);
  }

  return {
    ...table,
    params: [...allParams, ...virtualParamsAsIParam],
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
    (table.params ?? []) as Array<IParam & { visible?: boolean }>,
    externalDb.typeOfOrigin,
    table.name
  ).filter(param => param.computed !== true);

  const visible = allParams.filter(p => p.visible === true);
  const hidden = allParams.filter(p => p.visible !== true);

  const virtualParams = await getVirtualParamsByTable(externalDbId, tableName);
  const aliasEntry = getTableAliasEntry(
    resolveOriginKey(String(externalDb.typeOfOrigin)),
    tableName,
    lang
  );
  const virtualParamsAsIParam: IParam[] = virtualParams.map(vp => ({
    name: vp.name,
    alias: aliasEntry?.paramAliases?.[vp.name] ?? vp.name,
    type: vp.parameterType,
    isKey: false,
  }));

  if (
    tableName === 'ItemInventory' &&
    !virtualParamsAsIParam.some(p => p.name === 'totalQuantity')
  ) {
    virtualParamsAsIParam.push(itemInventoryTotalQuantityParam);
  }

  return { visible: [...visible, ...virtualParamsAsIParam], hidden };
}

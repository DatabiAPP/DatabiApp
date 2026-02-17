import { Types } from 'mongoose';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.ts';
import ExternalDb from '../models/externalDbModel.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import type { ITable, IParam } from '@ikxvxn/databi-sharedtypes';

// Tipos de paginación (definidos en DATABI-SharedTypes/src/pagination.ts)
// Una vez reconstruido el paquete, importar desde @ikxvxn/databi-sharedtypes
export interface IPaginatedRequest {
  page?: number | undefined;
  limit?: number | undefined;
  sortBy?: string | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
  search?: string | undefined;
}

export interface IPaginationInfo {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface IPaginatedResponse<T> {
  data: T[];
  pagination: IPaginationInfo;
}

export interface TableDataQuery extends IPaginatedRequest {
  externalDbId: string;
  tableName: string;
  filters?: Record<string, unknown>;
}

const oid = (id: string) => new Types.ObjectId(id);

/**
 * Obtiene los datos paginados de una tabla dinámica.
 */
export async function getTableData(
  query: TableDataQuery
): Promise<IPaginatedResponse<Record<string, unknown>>> {
  const {
    externalDbId,
    tableName,
    page = 1,
    limit = 20,
    sortBy,
    sortOrder = 'asc',
    search,
    filters,
  } = query;

  // Validar y limitar parámetros
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const skip = (safePage - 1) * safeLimit;

  // Obtener la BD externa y validar
  const externalDb = await ExternalDb.findById(oid(externalDbId)).exec();
  assertOrThrow(externalDb, 404, 'Base de datos externa no encontrada');

  // Buscar la tabla dentro de la BD externa
  const table = externalDb.tables.find((t: ITable) => t.name === tableName);
  assertOrThrow(table, 404, `Tabla "${tableName}" no encontrada en la base de datos`);

  // Obtener modelo dinámico de la colección
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName(tableName, externalDbId);
  const DynModel = registry.getDynamicModel(collectionName, table.params);

  // Construir query de MongoDB
  const mongoQuery: Record<string, unknown> = {};

  // Búsqueda en campos de texto
  if (search && table.params) {
    const searchableFields = table.params
      .filter((p: IParam) => p.type.toLowerCase() === 'string')
      .map((p: IParam) => p.name);

    if (searchableFields.length > 0) {
      mongoQuery.$or = searchableFields.map((field: string) => ({
        [field]: { $regex: search, $options: 'i' },
      }));
    }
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
    DynModel.find(mongoQuery)
      .sort(sortOptions)
      .skip(skip)
      .limit(safeLimit)
      .lean()
      .exec(),
    DynModel.countDocuments(mongoQuery).exec(),
  ]);

  const totalPages = Math.ceil(totalItems / safeLimit);

  return {
    data: data as Record<string, unknown>[],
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
 * Obtiene el esquema (params) de una tabla específica.
 */
export async function getTableSchema(
  externalDbId: string,
  tableName: string
): Promise<ITable> {
  const externalDb = await ExternalDb.findById(oid(externalDbId)).exec();
  assertOrThrow(externalDb, 404, 'Base de datos externa no encontrada');

  const table = externalDb.tables.find((t: ITable) => t.name === tableName);
  assertOrThrow(table, 404, `Tabla "${tableName}" no encontrada en la base de datos`);

  return table;
}

/**
 * Obtiene los nombres de las columnas disponibles para una tabla.
 */
export async function getTableColumns(
  externalDbId: string,
  tableName: string
): Promise<{ name: string; alias: string | undefined; type: string }[]> {
  const table = await getTableSchema(externalDbId, tableName);

  if (!table.params || table.params.length === 0) {
    return [];
  }

  return table.params.map((p: IParam) => ({
    name: p.name,
    alias: p.alias,
    type: p.type,
  }));
}

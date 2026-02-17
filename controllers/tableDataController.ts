import { type Request, type Response } from 'express';
import * as tableDataService from '../services/tableDataService.ts';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { extractParams } from '../utils/paramUtils.ts';

/**
 * GET /table-data/:externalDbId/:tableName
 * Obtiene los datos paginados de una tabla.
 */
export const getTableData = asyncHandler(async (req: Request, res: Response) => {
  const { externalDbId, tableName } = req.params;
  const { page, limit, sortBy, sortOrder, search } = extractParams(req, [
    'page',
    'limit',
    'sortBy',
    'sortOrder',
    'search',
  ]);

  assertOrThrow(externalDbId, 400, 'ID de base externa requerido');
  assertOrThrow(tableName, 400, 'Nombre de tabla requerido');

  const result = await tableDataService.getTableData({
    externalDbId,
    tableName,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 20,
    sortBy: sortBy || undefined,
    sortOrder: (sortOrder as 'asc' | 'desc') || undefined,
    search: search || undefined,
  });

  res.json(result);
});

/**
 * GET /table-data/:externalDbId/:tableName/schema
 * Obtiene el esquema (campos) de una tabla.
 */
export const getTableSchema = asyncHandler(async (req: Request, res: Response) => {
  const { externalDbId, tableName } = req.params;

  assertOrThrow(externalDbId, 400, 'ID de base externa requerido');
  assertOrThrow(tableName, 400, 'Nombre de tabla requerido');

  const table = await tableDataService.getTableSchema(externalDbId, tableName);
  res.json(table);
});

/**
 * GET /table-data/:externalDbId/:tableName/columns
 * Obtiene solo las columnas disponibles de una tabla.
 */
export const getTableColumns = asyncHandler(async (req: Request, res: Response) => {
  const { externalDbId, tableName } = req.params;

  assertOrThrow(externalDbId, 400, 'ID de base externa requerido');
  assertOrThrow(tableName, 400, 'Nombre de tabla requerido');

  const columns = await tableDataService.getTableColumns(externalDbId, tableName);
  res.json(columns);
});

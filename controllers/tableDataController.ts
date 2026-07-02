import { type Request, type Response } from 'express';
import * as tableDataService from '../services/tableDataService.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { extractParams, getParamAsString } from '../utils/paramUtils.js';
import { getServerTexts } from '../i18n/index.js';

/**
 * GET /table-data/:externalDbId/:tableName
 * Obtiene los datos paginados de una tabla.
 */
export const getTableData = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);
  const { page, limit, sortBy, sortOrder, search, searchColumns } = extractParams(req, [
    'page',
    'limit',
    'sortBy',
    'sortOrder',
    'search',
    'searchColumns',
  ]);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);

  const result = await tableDataService.getTableData(
    {
      externalDbId,
      tableName,
      page: page ? parseInt(Array.isArray(page) ? page[0] : page, 10) : 1,
      limit: limit ? parseInt(Array.isArray(limit) ? limit[0] : limit, 10) : 20,
      ...(sortBy && { sortBy }),
      ...(sortOrder && { sortOrder: sortOrder as 'asc' | 'desc' }),
      ...(search && { search }),
      ...(searchColumns && { searchColumns: searchColumns.split(',').map(c => c.trim()) }),
    },
    res.locals.lang
  );

  res.json(result);
});

/**
 * GET /table-data/:externalDbId/:tableName/schema
 * Obtiene el esquema (campos) de una tabla.
 */
export const getTableSchema = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);

  const table = await tableDataService.getTableSchema(externalDbId, tableName, res.locals.lang);
  res.json(table);
});

/**
 * GET /table-data/:externalDbId/:tableName/columns
 * Obtiene solo las columnas disponibles de una tabla.
 */
export const getTableColumns = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);

  const columns = await tableDataService.getTableColumns(externalDbId, tableName, res.locals.lang);
  res.json(columns);
});

import { type Request, type Response } from 'express';
import * as tableDataService from '../services/tableDataService.js';
import {
  generateParameterTemplate,
  generateAllParamsTemplate,
  countMissingParamValues,
  updateRowParamValues,
} from '../services/virtualParamService.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { extractParams, getParamAsString } from '../utils/paramUtils.js';
import { setExcelDownloadHeaders } from '../utils/fileUtils.js';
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
      limit: limit ? parseInt(Array.isArray(limit) ? limit[0] : limit, 10) : 50,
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

/**
 * GET /table-data/:externalDbId/:tableName/parameter-template
 * Genera y descarga una plantilla Excel para poblar un parámetro enriquecido.
 */
export const getParameterTableTemplate = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);
  const { parameterName, parameterType, categories, discreteCount } = extractParams(req, [
    'parameterName',
    'parameterType',
    'categories',
    'discreteCount',
  ]);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);
  assertOrThrow(parameterName, 400, t.PARAM_NAME_REQUIRED);
  assertOrThrow(parameterType, 400, t.PARAM_TYPE_REQUIRED);

  const buffer = await generateParameterTemplate(
    externalDbId,
    tableName,
    parameterName,
    parameterType,
    categories ? categories.split(',').map(c => c.trim()) : undefined,
    discreteCount ? parseInt(discreteCount, 10) : undefined,
    res.locals.lang
  );

  setExcelDownloadHeaders(res, parameterName);
  res.send(Buffer.from(buffer));
});

/**
 * GET /table-data/:externalDbId/:tableName/full-schema
 * Devuelve esquema completo: { visible: IParam[], hidden: IParam[] }.
 */
export const getTableFullSchema = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);

  const schema = await tableDataService.getTableFullSchema(
    externalDbId,
    tableName,
    res.locals.lang
  );
  res.json(schema);
});

/**
 * GET /table-data/:externalDbId/:tableName/all-params-template
 * Genera y descarga una plantilla Excel con todos los defaultParams de la tabla.
 */
export const getAllParamsTemplate = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);

  const buffer = await generateAllParamsTemplate(externalDbId, tableName, res.locals.lang);
  setExcelDownloadHeaders(res, `${tableName}_params_template`);
  res.send(Buffer.from(buffer));
});

/**
 * GET /table-data/:externalDbId/:tableName/:paramName/missing-count
 * Cuenta documentos sin valor para un parámetro dado.
 */
export const getMissingCount = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);
  const paramName = getParamAsString(req.params.paramName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);
  assertOrThrow(paramName, 400, t.PARAM_NAME_REQUIRED);

  const count = await countMissingParamValues(externalDbId, tableName, paramName, res.locals.lang);
  res.json({ count });
});

/**
 * PATCH /table-data/:externalDbId/:tableName/:rowKey/params
 * Actualiza uno o más VirtualParams para una fila puntual (edición desde modal).
 * Body: { values: { [paramName: string]: unknown } }
 * Para 'geolocation' el valor esperado es el código de distrito (idDistrito, number),
 * igual que en el flujo de Excel — no el objeto {provinceId, cantonId, districtId}.
 */
export const updateRowParams = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);
  const rowKey = getParamAsString(req.params.rowKey);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);
  assertOrThrow(rowKey, 400, t.VIRTUALPARAM_ROW_KEY_REQUIRED);
  assertOrThrow(
    req.body?.values && typeof req.body.values === 'object',
    400,
    t.VIRTUALPARAM_VALUES_REQUIRED
  );

  const result = await updateRowParamValues(
    externalDbId,
    tableName,
    rowKey,
    req.body.values,
    res.locals.lang
  );
  res.json(result);
});

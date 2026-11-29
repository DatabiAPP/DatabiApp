import { type Request, type Response } from 'express';
import * as tableDataService from '../services/tableDataService.js';
import {
  generateParameterTemplate,
  generateAllParamsTemplate,
  countMissingParamValues,
  updateRowParamValues,
} from '../services/virtualParamService.js';
import { asyncHandler } from '../utils/errorHandlerUtils.js';
import { setExcelDownloadHeaders } from '../utils/fileUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type tableDataSchemas } from '../schemas/tableData.js';
import { pickDefined } from '../schemas/common.js';

// Los parámetros de la URL y de la query llegan validados y tipados (schemas/tableData.ts).

/**
 * GET /table-data/:externalDbId/:tableName
 * Obtiene los datos paginados de una tabla.
 */
export const getTableData = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidated<typeof tableDataSchemas.list>(req);

  const result = await tableDataService.getTableData(
    {
      externalDbId: params.externalDbId,
      tableName: params.tableName,
      page: query.page ?? 1,
      limit: query.limit ?? 50,
      ...pickDefined({
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        // Una búsqueda vacía equivale a no buscar.
        search: query.search || undefined,
        searchColumns: query.searchColumns?.length ? query.searchColumns : undefined,
        importDate: query.importDate,
        timeZone: query.timeZone,
        incompleteOnly: query.incompleteOnly === 'true' ? true : undefined,
        missingRequiredParameter: query.missingRequiredParameter,
      }),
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
  const { params } = getValidated<typeof tableDataSchemas.table>(req);
  res.json(
    await tableDataService.getTableSchema(params.externalDbId, params.tableName, res.locals.lang)
  );
});

/**
 * GET /table-data/:externalDbId/:tableName/columns
 * Obtiene solo las columnas disponibles de una tabla.
 */
export const getTableColumns = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof tableDataSchemas.table>(req);
  res.json(
    await tableDataService.getTableColumns(params.externalDbId, params.tableName, res.locals.lang)
  );
});

/**
 * GET /table-data/:externalDbId/:tableName/parameter-template
 * Genera y descarga una plantilla Excel para poblar un parámetro enriquecido.
 */
export const getParameterTableTemplate = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidated<typeof tableDataSchemas.parameterTemplate>(req);

  const buffer = await generateParameterTemplate(
    params.externalDbId,
    params.tableName,
    query.parameterName,
    query.parameterType,
    query.categories?.length ? query.categories : undefined,
    query.discreteCount,
    res.locals.lang
  );

  setExcelDownloadHeaders(res, query.parameterName);
  res.send(Buffer.from(buffer));
});

/**
 * GET /table-data/:externalDbId/:tableName/full-schema
 * Devuelve esquema completo: { visible: IParam[], hidden: IParam[] }.
 */
export const getTableFullSchema = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof tableDataSchemas.table>(req);
  res.json(
    await tableDataService.getTableFullSchema(
      params.externalDbId,
      params.tableName,
      res.locals.lang
    )
  );
});

/**
 * GET /table-data/:externalDbId/:tableName/all-params-template
 * Genera y descarga una plantilla Excel con todos los defaultParams de la tabla.
 */
export const getAllParamsTemplate = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof tableDataSchemas.table>(req);

  const buffer = await generateAllParamsTemplate(
    params.externalDbId,
    params.tableName,
    res.locals.lang
  );
  setExcelDownloadHeaders(res, `${params.tableName}_params_template`);
  res.send(Buffer.from(buffer));
});

/**
 * GET /table-data/:externalDbId/:tableName/:paramName/missing-count
 * Cuenta documentos sin valor para un parámetro dado.
 */
export const getMissingCount = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof tableDataSchemas.missingCount>(req);

  const count = await countMissingParamValues(
    params.externalDbId,
    params.tableName,
    params.paramName,
    res.locals.lang
  );
  res.json({ count });
});

/**
 * GET /table-data/:externalDbId/:tableName/:paramName/suggestions
 * Obtiene valores distintos para sugerir valores de un parámetro textual.
 */
export const getParamSuggestions = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidated<typeof tableDataSchemas.paramSuggestions>(req);
  const values = await tableDataService.getParamSuggestions(
    params.externalDbId,
    params.tableName,
    params.paramName,
    query.search,
    query.limit,
    res.locals.lang
  );
  res.json({ values });
});

/**
 * PATCH /table-data/:externalDbId/:tableName/:rowKey/params
 * Actualiza uno o más VirtualParams para una fila puntual (edición desde modal).
 * Body: { values: { [paramName: string]: unknown } }
 * Para 'geolocation' el valor esperado es el código de distrito (idDistrito, number),
 * igual que en el flujo de Excel — no el objeto {provinceId, cantonId, districtId}.
 */
export const updateRowParams = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof tableDataSchemas.updateRow>(req);

  const result = await updateRowParamValues(
    params.externalDbId,
    params.tableName,
    params.rowKey,
    body.values,
    res.locals.lang
  );
  res.json(result);
});

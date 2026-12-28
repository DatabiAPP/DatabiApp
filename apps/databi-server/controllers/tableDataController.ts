import { type Request, type Response } from 'express';
import * as tableDataService from '../services/tableDataService.js';
import {
  generateParameterTemplate,
  generateAllParamsTemplate,
  countMissingParamValues,
  updateRowParamValues,
  updateDataViewerParameterCell,
  updateDataViewerParameterBatch,
} from '../services/virtualParamService.js';
import { assertOrThrow, asyncHandler } from '../utils/errorHandlerUtils.js';
import { setExcelDownloadHeaders } from '../utils/fileUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type tableDataSchemas } from '../schemas/tableData.js';
import { getAuthorizedCompanyId, getRequestSession } from '../utils/authorizationUtils.js';
import { pickDefined } from '../schemas/common.js';
import {
  recordCommittedCompanyLog,
  recordCompanyLogWithLowLatency,
} from '../services/logService.js';
import { getServerTexts } from '../i18n/index.js';
import { attachReportRevisionHeader } from '../reports/reportExecutionCache.js';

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
        customerTree: query.customerTree === 'true' ? true : undefined,
        missingRequiredParameter: query.missingRequiredParameter,
      }),
    },
    res.locals.lang
  );

  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.setHeader('Cache-Control', 'no-store');
  res.json(result);
});

export const recordRowRead = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof tableDataSchemas.recordRead>(req);
  const target = await tableDataService.getDataRecordReadTarget(
    params.externalDbId,
    params.tableName,
    params.rowKey,
    res.locals.lang
  );
  assertOrThrow(
    target.companyId === getAuthorizedCompanyId(res),
    403,
    getServerTexts(res.locals.lang).ERR_COMPANY_ACCESS_DENIED
  );
  recordCompanyLogWithLowLatency({
    companyId: target.companyId,
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: getRequestSession(req).user.id },
    entity: target.entity,
    rowTable: params.tableName,
    context: target.context,
    correlationId: res.locals.requestId,
  });
  res.status(202).json({ accepted: true });
});

/**
 * GET /table-data/:externalDbId/:tableName/schema
 * Obtiene el esquema (campos) de una tabla.
 */
export const getTableSchema = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof tableDataSchemas.table>(req);
  const schema = await tableDataService.getTableSchema(params.externalDbId, params.tableName, res.locals.lang);
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(schema);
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
  const target = await tableDataService.getDataTableExportTarget(
    params.externalDbId,
    params.tableName,
    res.locals.lang
  );
  assertOrThrow(
    target.companyId === getAuthorizedCompanyId(res),
    403,
    getServerTexts(res.locals.lang).ERR_COMPANY_ACCESS_DENIED
  );

  await recordCommittedCompanyLog({
    companyId: target.companyId,
    category: 'data',
    actionCode: 'data_record.exported',
    result: 'success',
    actor: { type: 'user', id: getRequestSession(req).user.id },
    entity: target.entity,
    context: target.context,
    correlationId: res.locals.requestId,
  });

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
  const target = await tableDataService.getDataTableExportTarget(
    params.externalDbId,
    params.tableName,
    res.locals.lang
  );
  assertOrThrow(
    target.companyId === getAuthorizedCompanyId(res),
    403,
    getServerTexts(res.locals.lang).ERR_COMPANY_ACCESS_DENIED
  );
  await recordCommittedCompanyLog({
    companyId: target.companyId,
    category: 'data',
    actionCode: 'data_record.exported',
    result: 'success',
    actor: { type: 'user', id: getRequestSession(req).user.id },
    entity: target.entity,
    context: target.context,
    correlationId: res.locals.requestId,
  });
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
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(result);
});

export const updateParameterCell = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof tableDataSchemas.updateParameterCell>(req);
  const result = await updateDataViewerParameterCell(
    params.externalDbId,
    params.tableName,
    params.rowKey,
    params.parameterId,
    body,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(result);
});

export const updateParameterBatch = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof tableDataSchemas.updateParameterBatch>(req);
  const result = await updateDataViewerParameterBatch(
    params.externalDbId,
    params.tableName,
    params.parameterId,
    body,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(result);
});

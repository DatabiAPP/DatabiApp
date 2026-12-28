import { type Request, type Response } from 'express';
import ExcelJS from 'exceljs';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import {
  createVirtualParam,
  getVirtualParamById,
  getVirtualParamsByTable,
  getVirtualParamsByDb,
  getVirtualParamsByDbs,
  updateVirtualParam,
  deleteVirtualParam,
  startExcelUpload,
  processAllParamsUpload,
  renameVirtualParameterCategory,
} from '../services/virtualParamService.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { getAuthorizedCompanyId, getRequestSession } from '../utils/authorizationUtils.js';
import { type virtualParamSchemas } from '../schemas/virtualParam.js';
import { pickDefined } from '../schemas/common.js';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { attachReportRevisionHeader } from '../reports/reportExecutionCache.js';

// Los datos llegan validados (schemas/virtualParam.ts); cada handler arma explícitamente lo que se
// escribe en MongoDB.

/**
 * POST /virtual-params
 * Crea un nuevo VirtualParam.
 */
export const createParam = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof virtualParamSchemas.create>(req);

  const virtualParam = await createVirtualParam(
    pickDefined({
      externalDbId: body.externalDbId,
      tableName: body.tableName,
      name: body.name,
      parameterType: body.parameterType,
      populationMethod: body.populationMethod,
      categories: body.categories,
      discreteCount: body.discreteCount,
      syncMethod: body.syncMethod,
      defaultValue: body.defaultValue,
      expression: body.expression,
    }) as Partial<VirtualParam>,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.status(201).json(virtualParam);
});

/**
 * GET /virtual-params/:id
 * Obtiene un VirtualParam por ID.
 */
export const getParam = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof virtualParamSchemas.byId>(req);
  const parameter = await getVirtualParamById(params.id, res.locals.lang);
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(parameter);
});

/**
 * GET /virtual-params
 * Lista VirtualParams filtrando por externalDbId, o por externalDbId + tableName.
 */
export const listParams = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { query } = getValidated<typeof virtualParamSchemas.list>(req);

  let virtualParams;

  if (query.externalDbIds?.length) {
    virtualParams = await getVirtualParamsByDbs(query.externalDbIds);
  } else if (query.externalDbId && query.tableName) {
    virtualParams = await getVirtualParamsByTable(query.externalDbId, query.tableName);
  } else if (query.externalDbId) {
    virtualParams = await getVirtualParamsByDb(query.externalDbId);
  } else {
    assertOrThrow(false, 400, t.ERR_REQUIRED_FIELD('externalDbId'));
  }

  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(virtualParams || []);
});

/**
 * PUT /virtual-params/:id
 * Actualiza un VirtualParam (no se pueden cambiar externalDbId, tableName ni name).
 */
export const updateParam = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof virtualParamSchemas.update>(req);

  const virtualParam = await updateVirtualParam(
    params.id,
    pickDefined(body) as Partial<VirtualParam>,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(virtualParam);
});

export const renameCategory = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof virtualParamSchemas.renameCategory>(req);
  const renamed = await renameVirtualParameterCategory(
    params.id,
    body,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(renamed);
});

/**
 * DELETE /virtual-params/:id
 * Elimina un VirtualParam (documento + referencia + columna física + cache).
 */
export const deleteParam = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof virtualParamSchemas.byId>(req);
  const deleted = await deleteVirtualParam(
    params.id,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(deleted);
});

/**
 * POST /virtual-params/:id/upload
 * Sube un archivo Excel (raw buffer) para poblar un VirtualParam.
 */
export const uploadParam = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { params } = getValidated<typeof virtualParamSchemas.upload>(req);

  assertOrThrow(req.body && req.body.length > 0, 400, t.ERR_VALID_EXCEL_FILE);

  const excelBuffer = req.body as ExcelJS.Buffer;
  const updatedParam = await startExcelUpload(
    params.id,
    excelBuffer,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.status(200).json(updatedParam);
});

/**
 * POST /virtual-params/upload-all/:externalDbId/:tableName
 * Procesa un Excel multi-parámetro para todos los defaultParams de la tabla.
 */
export const uploadAllParams = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { params } = getValidated<typeof virtualParamSchemas.uploadAll>(req);

  assertOrThrow(req.body && req.body.length > 0, 400, t.ERR_VALID_EXCEL_FILE);

  const excelBuffer = req.body as ExcelJS.Buffer;
  const result = await processAllParamsUpload(
    params.externalDbId,
    params.tableName,
    excelBuffer,
    res.locals.lang,
    { actorId: getRequestSession(req).user.id, correlationId: res.locals.requestId }
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.status(200).json(result);
});

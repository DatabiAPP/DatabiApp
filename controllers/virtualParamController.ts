import { type Request, type Response } from 'express';
import ExcelJS from 'exceljs';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { extractParams, getParamAsString } from '../utils/paramUtils.js';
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
} from '../services/virtualParamService.js';
import { assertUserOwnsExternalDb, getRequestSession } from '../utils/authorizationUtils.js';

/**
 * POST /virtual-params
 * Crea un nuevo VirtualParam.
 */
export const createParam = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);

  assertOrThrow(req.body, 400, t.ERR_BODY_EMPTY);
  assertOrThrow(req.body.externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(req.body.tableName, 400, t.ERR_TABLE_NAME_REQUIRED);
  assertOrThrow(req.body.name, 400, t.VIRTUALPARAM_NAME_REQUIRED);
  assertOrThrow(req.body.parameterType, 400, t.VIRTUALPARAM_TYPE_REQUIRED);
  assertOrThrow(req.body.populationMethod, 400, t.VIRTUALPARAM_POPULATION_METHOD_REQUIRED);
  await assertUserOwnsExternalDb(getRequestSession(req), String(req.body.externalDbId), res.locals.lang);

  const virtualParam = await createVirtualParam(req.body, res.locals.lang);
  res.status(201).json(virtualParam);
});

/**
 * GET /virtual-params/:id
 * Obtiene un VirtualParam por ID.
 */
export const getParam = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);

  assertOrThrow(id, 400, t.VIRTUALPARAM_NAME_REQUIRED);

  const virtualParam = await getVirtualParamById(id, res.locals.lang);
  res.json(virtualParam);
});

/**
 * GET /virtual-params
 * Lista VirtualParams filtrando por externalDbId, o por externalDbId + tableName.
 */
export const listParams = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { externalDbId, externalDbIds, tableName } = extractParams(req, [
    'externalDbId',
    'externalDbIds',
    'tableName',
  ]);

  // Toda conexión consultada debe ser del usuario (el filtro viene del query, no de la URL).
  const session = getRequestSession(req);
  const requested = externalDbIds
    ? externalDbIds.split(',').map(id => id.trim()).filter(Boolean)
    : externalDbId
      ? [externalDbId]
      : [];
  for (const id of requested) await assertUserOwnsExternalDb(session, id, res.locals.lang);

  let virtualParams;

  if (externalDbIds) {
    const ids = externalDbIds
      .split(',')
      .map(id => id.trim())
      .filter(Boolean);
    assertOrThrow(ids.length > 0, 400, t.ERR_REQUIRED_FIELD('externalDbIds'));
    virtualParams = await getVirtualParamsByDbs(ids);
  } else if (externalDbId && tableName) {
    virtualParams = await getVirtualParamsByTable(externalDbId, tableName);
  } else if (externalDbId) {
    virtualParams = await getVirtualParamsByDb(externalDbId);
  } else {
    assertOrThrow(false, 400, t.ERR_REQUIRED_FIELD('externalDbId'));
  }

  res.json(virtualParams || []);
});

/**
 * PUT /virtual-params/:id
 * Actualiza un VirtualParam (no se pueden cambiar externalDbId, tableName ni name).
 */
export const updateParam = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);

  assertOrThrow(req.body, 400, t.ERR_BODY_EMPTY);
  assertOrThrow(id, 400, t.VIRTUALPARAM_NAME_REQUIRED);

  const virtualParam = await updateVirtualParam(id, req.body, res.locals.lang);
  res.json(virtualParam);
});

/**
 * DELETE /virtual-params/:id
 * Elimina un VirtualParam (documento + referencia + columna física + cache).
 */
export const deleteParam = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);

  assertOrThrow(id, 400, t.VIRTUALPARAM_NAME_REQUIRED);

  const virtualParam = await deleteVirtualParam(id, res.locals.lang);
  res.json(virtualParam);
});

/**
 * POST /virtual-params/:id/upload
 * Sube un archivo Excel (raw buffer) para poblar un VirtualParam.
 */
export const uploadParam = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);

  assertOrThrow(id, 400, t.VIRTUALPARAM_NAME_REQUIRED);
  assertOrThrow(req.body && req.body.length > 0, 400, t.ERR_VALID_EXCEL_FILE);

  const excelBuffer = req.body as ExcelJS.Buffer;
  const updatedParam = await startExcelUpload(id, excelBuffer, res.locals.lang);
  res.status(200).json(updatedParam);
});

/**
 * POST /virtual-params/upload-all/:externalDbId/:tableName
 * Procesa un Excel multi-parámetro para todos los defaultParams de la tabla.
 */
export const uploadAllParams = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);
  assertOrThrow(req.body && req.body.length > 0, 400, t.ERR_VALID_EXCEL_FILE);

  const excelBuffer = req.body as ExcelJS.Buffer;
  const result = await processAllParamsUpload(
    externalDbId,
    tableName,
    excelBuffer,
    res.locals.lang
  );
  res.status(200).json(result);
});

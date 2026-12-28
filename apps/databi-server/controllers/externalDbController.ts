import { type Request, type Response } from 'express';
import * as externalDbService from '../services/externalDbService.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { logger } from '../utils/logger.js';
import { type TypeOfOrigin } from '@ikxvxn/databi-sharedtypes';
import {
  runAutomaticFullOverwriteSync,
  retryFailedTable,
  overwriteSpecificTables,
} from '../externalDbHelpers/externalDbGenericMaster.js';
import { getAuthorizedCompanyId, getRequestSession } from '../utils/authorizationUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type externalDbSchemas } from '../schemas/externalDb.js';
import { pickDefined } from '../schemas/common.js';
import {
  getActiveSyncRun,
  getSyncRunDetail,
  getSyncTableRows as getSyncTableRowsService,
  listSyncRuns,
} from '../services/syncRunService.js';
import { listDataSourceActivity } from '../services/dataSourceActivityService.js';
import { serializeExternalDb } from '../utils/externalDbResponse.js';
import { getSourceHomeCurrency, saveSourceHomeCurrency } from '../services/companyAdvancedSettingsService.js';
import type { sourceHomeCurrencySchemas } from '../schemas/sourceHomeCurrency.js';
import { AppError } from '../utils/appError.js';
import { attachReportRevisionHeader } from '../reports/reportExecutionCache.js';

// Los datos llegan validados (schemas/externalDb.ts) y cada handler arma explícitamente lo que se
// escribe en MongoDB: el body nunca se pasa tal cual a una consulta o actualización.

export const getHomeCurrency = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof sourceHomeCurrencySchemas.get>(req);
  res.set('Cache-Control', 'no-store');
  res.json(await getSourceHomeCurrency(getAuthorizedCompanyId(res), params.id, res.locals.lang));
});

export const putHomeCurrency = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof sourceHomeCurrencySchemas.save>(req);
  res.set('Cache-Control', 'no-store');
  try {
    const companyId = getAuthorizedCompanyId(res);
    const updated = await saveSourceHomeCurrency(
      companyId, params.id, body, res.locals.lang, getRequestSession(req).user.id
    );
    await attachReportRevisionHeader(res, companyId);
    res.json(updated);
  } catch (error) {
    if (error instanceof AppError && error.code === 'COMPANY_ADVANCED_SETTINGS_STALE') {
      res.status(error.status).json({ error: error.message, code: error.code });
      return;
    }
    throw error;
  }
});

export const getExternalDbById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.byId>(req);
  const source = await externalDbService.getExternalDbById(params.id);
  res.json(source);
});

export const createExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof externalDbSchemas.create>(req);
  const companyId = getAuthorizedCompanyId(res);
  const requestedBy = getRequestSession(req).user.id;

  const created = await externalDbService.createExternalDb({
    name: body.name,
    endpointUrl: body.endpointUrl,
    ...pickDefined({
      typeOfOrigin: body.typeOfOrigin,
      auth: body.auth,
      status: body.status,
      syncMode: body.syncMode,
      automaticSyncMode: body.automaticSyncMode,
    }),
    companyId,
  }, requestedBy);
  await attachReportRevisionHeader(res, companyId);
  res.status(201).json(serializeExternalDb(created));
});

export const createExternalDbWithTables = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof externalDbSchemas.createFull>(req);
  const companyId = getAuthorizedCompanyId(res);
  const requestedBy = getRequestSession(req).user.id;

  const created = await externalDbService.createExternalDbWithTables(
    {
      name: body.name,
      endpointUrl: body.endpointUrl,
      ...pickDefined({
        typeOfOrigin: body.typeOfOrigin,
        auth: body.auth,
        status: body.status,
        syncMode: body.syncMode,
        automaticSyncMode: body.automaticSyncMode,
        tables: body.tables,
      }),
    },
    companyId,
    requestedBy
  );
  await attachReportRevisionHeader(res, companyId);
  res.status(201).json(created);
});

/**
 * Endpoint invocado por el Vercel Cron Job. Recorre todas las conexiones
 * ExternalDb con syncMode === automatic y sobrescribe por completo sus
 * tablas con la data más reciente del origen (QuickBooks, etc.).
 *
 * Protegido con CRON_SECRET: Vercel agrega automáticamente el header
 * `Authorization: Bearer <CRON_SECRET>` en sus invocaciones de Cron Jobs
 * cuando esa variable de entorno está configurada en el proyecto.
 */
export const runScheduledFullOverwriteSync = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);

  const expectedAuth = process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : undefined;
  if (!expectedAuth || req.headers.authorization !== expectedAuth) {
    logger.warn({ event: 'sync.cron.denied', result: 'denied', requestId: res.locals.requestId });
    assertOrThrow(false, 401, t.ERR_CRON_UNAUTHORIZED);
  }
  logger.info({ event: 'sync.cron.started', result: 'success', requestId: res.locals.requestId });

  const result = await runAutomaticFullOverwriteSync();

  res.json({ ok: true, ...result });
});

/**
 * Actualización manual disparada por el usuario (no por cron) para conexiones
 * con syncMode = manual. Recibe companyId + externalDbId + una lista de
 * nombres de tabla y las actualiza por upsert (nunca borra filas existentes).
 * Las tablas pedidas que no estén configuradas en la conexión se ignoran.
 */
export const runManualTableOverwriteSync = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof externalDbSchemas.manualSync>(req);
  const companyId = getAuthorizedCompanyId(res);
  const requestedBy = getRequestSession(req).user.id;
  const result = await overwriteSpecificTables(
    body.externalDbId,
    companyId,
    body.tables,
    requestedBy
  );
  await attachReportRevisionHeader(res, companyId);
  res.json({ ok: true, ...result });
});

/**
 * Progreso en vivo (tabla por tabla) de la actualización manual en curso
 * para una conexión. Pensado para ser consultado por polling mientras el
 * POST /manual-sync está en proceso. Si no hay ninguna actualización
 * registrada para ese id (nunca corrió, o corrió en otra instancia del
 * servidor), devuelve un snapshot vacío en vez de un error.
 */
export const getManualSyncProgress = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.byId>(req);
  res.json(await getActiveSyncRun(params.id, getAuthorizedCompanyId(res)));
});

export const getCurrentSyncRun = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.syncCurrent>(req);
  res.json(await getActiveSyncRun(params.id, getAuthorizedCompanyId(res)));
});

export const getSyncRun = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.syncRun>(req);
  res.json(await getSyncRunDetail(params.runId, getAuthorizedCompanyId(res), params.id));
});

export const getSyncTableRows = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidated<typeof externalDbSchemas.syncRows>(req);
  res.json(
    await getSyncTableRowsService(
      params.id,
      params.runId,
      getAuthorizedCompanyId(res),
      params.tableName,
      query.page,
      query.pageSize
    )
  );
});

export const getSyncHistory = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidated<typeof externalDbSchemas.syncHistory>(req);
  res.json(await listSyncRuns(params.id, getAuthorizedCompanyId(res), query.page, query.pageSize));
});

export const getActivityHistory = asyncHandler(async (req: Request, res: Response) => {
  const { params, query } = getValidated<typeof externalDbSchemas.activityHistory>(req);
  res.json(
    await listDataSourceActivity(
      params.id,
      getAuthorizedCompanyId(res),
      query.page,
      query.pageSize
    )
  );
});

export const retrySyncTable = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.syncRetry>(req);
  const result = await retryFailedTable(
    params.id,
    getAuthorizedCompanyId(res),
    params.runId,
    params.tableName,
    getRequestSession(req).user.id
  );
  res.status(202).json(result);
});

export const updateExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof externalDbSchemas.update>(req);

  // Una conexión no puede cambiar de empresa ni de _id: esos campos ni siquiera están en el esquema.
  const updated = await externalDbService.updateExternalDb(
    params.id,
    pickDefined({
      name: body.name,
      typeOfOrigin: body.typeOfOrigin,
      endpointUrl: body.endpointUrl,
      auth: body.auth,
      status: body.status,
      syncMode: body.syncMode,
      automaticSyncMode: body.automaticSyncMode,
      tables: body.tables,
    }),
    getRequestSession(req).user.id
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(updated);
});

export const deleteExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { params } = getValidated<typeof externalDbSchemas.byId>(req);

  const result = await externalDbService.requestDeleteExternalDb(
    params.id,
    getRequestSession(req).user.id
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));

  result.queued
    ? res.status(202).json({ queued: true, message: t.ERR_DELETION_QUEUED })
    : res.json(result.deleted);
});

export const addTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof externalDbSchemas.addTable>(req);
  const updated = await externalDbService.addTableToExternalDb(
    params.externalDbId,
    { ...pickDefined(body), name: body.name },
    undefined, getRequestSession(req).user.id
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(serializeExternalDb(updated));
});

export const updateTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof externalDbSchemas.updateTable>(req);

  const updated = await externalDbService.updateTableToExternalDb(
    params.externalDbId,
    params.tableName,
    pickDefined(body),
    getRequestSession(req).user.id
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));

  res.json(serializeExternalDb(updated));
});

export const removeTableFromExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.removeTable>(req);
  const updated = await externalDbService.removeTableFromExternalDb(params.externalDbId, params.tableName, getRequestSession(req).user.id);
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(serializeExternalDb(updated));
});

/**
 * Upsert incremental por lote: para cada tabla recibida (identificada por `name`),
 * la crea si no existe (por `name`) o actualiza sus campos si ya existe.
 * No toca el resto de las tablas de la conexión (a diferencia de
 * PUT /external-dbs/:id, que reemplaza el documento completo).
 */
export const upsertTablesBatch = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof externalDbSchemas.upsertTables>(req);
  const updated = await externalDbService.upsertTablesBatch(
    params.id,
    body.tables.map(table => ({ ...pickDefined(table), name: table.name })),
    getRequestSession(req).user.id
  );
  await attachReportRevisionHeader(res, getAuthorizedCompanyId(res));
  res.json(updated === null ? null : serializeExternalDb(updated));
});

export const pingExternalDbByDbURL = asyncHandler(async (req: Request, res: Response) => {
  const { query } = getValidated<typeof externalDbSchemas.ping>(req);

  const result = await externalDbService.pingExternalDbByDbURL(
    query.endpointUrl,
    query.typeOfOrigin as TypeOfOrigin,
    query.token
  );

  res.json({ ok: result });
});

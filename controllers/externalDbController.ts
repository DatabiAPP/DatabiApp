import { type Request, type Response } from 'express';
import * as externalDbService from '../services/externalDbService.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { type IExternalDb, type ITable, type TypeOfOrigin } from '@ikxvxn/databi-sharedtypes';
import {
  runAutomaticFullOverwriteSync,
  overwriteSpecificTables,
} from '../externalDbHelpers/externalDbGenericMaster.js';
import SyncProgressTracker from '../utils/syncProgressTracker.js';
import {
  assertUserOwnsCompany,
  assertUserOwnsExternalDb,
  getRequestSession,
} from '../utils/authorizationUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type externalDbSchemas } from '../schemas/externalDb.js';
import { pickDefined } from '../schemas/common.js';

// Los datos llegan validados (schemas/externalDb.ts) y cada handler arma explícitamente lo que se
// escribe en MongoDB: el body nunca se pasa tal cual a una consulta o actualización.

export const getExternalDbById = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.byId>(req);
  res.json(await externalDbService.getExternalDbById(params.id));
});

export const createExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof externalDbSchemas.create>(req);
  assertUserOwnsCompany(getRequestSession(req), body.companyId, res.locals.lang);

  const created = await externalDbService.createExternalDb(
    pickDefined({
      name: body.name,
      typeOfOrigin: body.typeOfOrigin,
      endpointUrl: body.endpointUrl,
      auth: body.auth,
      status: body.status,
      syncMode: body.syncMode,
      automaticSyncMode: body.automaticSyncMode,
      companyId: body.companyId,
    }) as Partial<IExternalDb>
  );
  res.status(201).json(created);
});

export const createExternalDbWithTables = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidated<typeof externalDbSchemas.createFull>(req);
  assertUserOwnsCompany(getRequestSession(req), body.companyId, res.locals.lang);

  const created = await externalDbService.createExternalDbWithTables(
    pickDefined({
      name: body.name,
      typeOfOrigin: body.typeOfOrigin,
      endpointUrl: body.endpointUrl,
      auth: body.auth,
      status: body.status,
      syncMode: body.syncMode,
      automaticSyncMode: body.automaticSyncMode,
      tables: body.tables,
    }) as Partial<IExternalDb>,
    body.companyId
  );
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
  assertOrThrow(
    expectedAuth && req.headers.authorization === expectedAuth,
    401,
    t.ERR_CRON_UNAUTHORIZED
  );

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

  await assertUserOwnsExternalDb(getRequestSession(req), body.externalDbId, res.locals.lang);

  const result = await overwriteSpecificTables(body.externalDbId, body.companyId, body.tables);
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

  const progress = SyncProgressTracker.getInstance().get(params.id);
  res.json(
    progress ?? {
      dbId: params.id,
      totalTables: 0,
      tables: [],
      startedAt: null,
    }
  );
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
    }) as Partial<IExternalDb>
  );
  res.json(updated);
});

export const deleteExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { params } = getValidated<typeof externalDbSchemas.byId>(req);

  const result = await externalDbService.requestDeleteExternalDb(params.id);

  result.queued
    ? res.status(202).json({ queued: true, message: t.ERR_DELETION_QUEUED })
    : res.json(result.deleted);
});

export const addTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof externalDbSchemas.addTable>(req);
  const updated = await externalDbService.addTableToExternalDb(
    params.externalDbId,
    pickDefined(body) as unknown as ITable
  );
  res.json(updated);
});

export const updateTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params, body } = getValidated<typeof externalDbSchemas.updateTable>(req);

  const updated = await externalDbService.updateTableToExternalDb(
    params.externalDbId,
    params.tableName,
    pickDefined(body) as Partial<ITable>
  );

  res.json(updated);
});

export const removeTableFromExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { params } = getValidated<typeof externalDbSchemas.removeTable>(req);
  res.json(await externalDbService.removeTableFromExternalDb(params.externalDbId, params.tableName));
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
    body.tables.map(table => pickDefined(table)) as unknown as ITable[]
  );
  res.json(updated);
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

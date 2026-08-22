import { type Request, type Response } from 'express';
import axios from 'axios';
import * as externalDbService from '../services/externalDbService.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import {
  type IExternalDb,
  type ITable,
  type TypeOfOrigin,
  TypeOfOriginEnum,
  DataSourceStatusEnum,
} from '@ikxvxn/databi-sharedtypes';
import { extractParams, getParamAsString } from '../utils/paramUtils.js';
import {
  runAutomaticFullOverwriteSync,
  overwriteSpecificTables,
} from '../externalDbHelpers/externalDbGenericMaster.js';

// =====================================================================
// TEMP TEST EMAIL BLOCK — SOLO PARA TESTING, ELIMINAR DESPUÉS.
// Envía un correo de confirmación cuando corre el cron de overwrite.
// No es parte de la funcionalidad final del endpoint.
// =====================================================================
async function sendCronOverwriteTestEmail(processed: number) {
  if (!process.env.RESEND_API_KEY) {
    console.warn('[cron/full-sync TEST EMAIL] RESEND_API_KEY no configurada, se omite el envío');
    return;
  }

  await axios.post(
    'https://api.resend.com/emails',
    {
      from: 'onboarding@resend.dev',
      to: 'dylanrodbar97@gmail.com',
      subject: 'DATABI - Cron full-sync ejecutado',
      text: `El cron de overwrite completo corrió correctamente el ${new Date().toISOString()}. Conexiones procesadas: ${processed}.`,
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
    }
  );
}
// =====================================================================
// FIN TEMP TEST EMAIL BLOCK
// =====================================================================

export const getExternalDbById = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);
  assertOrThrow(id, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);

  const found = await externalDbService.getExternalDbById(id);
  res.json(found);
});

export const createExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const payload = req.body as Partial<IExternalDb>;
  assertOrThrow(payload, 400, t.ERR_EXTERNAL_DB_DATA_REQUIRED);
  assertOrThrow(payload.name, 400, t.ERR_EXTERNAL_DB_NAME_REQUIRED);

  const created = await externalDbService.createExternalDb(payload);
  res.status(201).json(created);
});

export const createExternalDbWithTables = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { companyId, ...payload } = req.body as Partial<IExternalDb> & { companyId: string };
  assertOrThrow(payload, 400, t.ERR_EXTERNAL_DB_DATA_REQUIRED);
  assertOrThrow(payload.name, 400, t.ERR_EXTERNAL_DB_NAME_REQUIRED);
  assertOrThrow(payload.endpointUrl, 400, t.ERR_EXTERNAL_DB_URL_REQUIRED);
  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);

  const created = await externalDbService.createExternalDbWithTables(payload, companyId);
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

  // ===================================================================
  // TEMP TEST EMAIL BLOCK — SOLO PARA TESTING, ELIMINAR DESPUÉS.
  // ===================================================================
  try {
    await sendCronOverwriteTestEmail(result.processed);
  } catch (emailErr) {
    console.error('[cron/full-sync] Error enviando email de prueba:', emailErr);
  }
  // ===================================================================
  // FIN TEMP TEST EMAIL BLOCK
  // ===================================================================

  res.json({ ok: true, ...result });
});

/**
 * Overwrite manual disparado por el usuario (no por cron) para conexiones
 * con syncMode = manual. Recibe companyId + externalDbId + una lista de
 * nombres de tabla y sobrescribe (deleteMany + insertMany) solo esas tablas.
 * Las tablas pedidas que no estén configuradas en la conexión se ignoran.
 */
export const runManualTableOverwriteSync = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { companyId, externalDbId, tables } = req.body as {
    companyId?: string;
    externalDbId?: string;
    tables?: string[];
  };

  assertOrThrow(companyId, 400, t.ERR_COMPANY_ID_REQUIRED);
  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(Array.isArray(tables) && tables.length > 0, 400, t.ERR_TABLE_NAME_REQUIRED);

  const result = await overwriteSpecificTables(externalDbId, companyId, tables as string[]);
  res.json({ ok: true, ...result });
});

export const updateExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);
  const updates = req.body as Partial<IExternalDb>;

  assertOrThrow(id, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(updates, 400, t.ERR_EXTERNAL_DB_UPDATE_REQUIRED);

  const updated = await externalDbService.updateExternalDb(id, updates);
  res.json(updated);
});

export const deleteExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const id = getParamAsString(req.params.id);
  assertOrThrow(id, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);

  const result = await externalDbService.requestDeleteExternalDb(id);

  result.queued
    ? res.status(202).json({ queued: true, message: t.ERR_DELETION_QUEUED })
    : res.json(result.deleted);
});

export const addTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const table = req.body as ITable;

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(table, 400, t.ERR_TABLE_DATA_REQUIRED);
  assertOrThrow(table.name, 400, t.ERR_TABLE_NAME_REQUIRED);

  const updated = await externalDbService.addTableToExternalDb(externalDbId, table);
  res.json(updated);
});

export const updateTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);
  const tableUpdates = req.body as Partial<ITable>;

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);
  assertOrThrow(tableUpdates, 400, t.ERR_EXTERNAL_DB_UPDATE_REQUIRED);

  const updated = await externalDbService.updateTableToExternalDb(
    externalDbId,
    tableName,
    tableUpdates
  );

  res.json(updated);
});

export const removeTableFromExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.externalDbId);
  const tableName = getParamAsString(req.params.tableName);

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(tableName, 400, t.ERR_TABLE_NAME_REQUIRED);

  const updated = await externalDbService.removeTableFromExternalDb(externalDbId, tableName);
  res.json(updated);
});

/**
 * Upsert incremental por lote: recibe una lista de tablas y, para cada una,
 * la crea si no existe (por `name`) o actualiza sus campos si ya existe.
 * No toca el resto de las tablas de la conexión (a diferencia de
 * PUT /external-dbs/:id, que reemplaza el documento completo).
 */
export const upsertTablesBatch = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const externalDbId = getParamAsString(req.params.id);
  const { tables } = req.body as { tables?: Partial<ITable>[] };

  assertOrThrow(externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(Array.isArray(tables) && tables.length > 0, 400, t.ERR_TABLE_DATA_REQUIRED);
  tables!.forEach(table => assertOrThrow(table.name, 400, t.ERR_TABLE_NAME_REQUIRED));

  const updated = await externalDbService.upsertTablesBatch(externalDbId, tables as ITable[]);
  res.json(updated);
});

export const pingExternalDbByDbURL = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const { endpointUrl, typeOfOrigin, token } = extractParams(req, [
    'endpointUrl',
    'typeOfOrigin',
    'token',
  ]);
  assertOrThrow(endpointUrl, 400, t.ERR_ORIGIN_URL_REQUIRED);
  assertOrThrow(typeOfOrigin, 400, t.ERR_ORIGIN_REQUIRED);
  assertOrThrow(typeOfOrigin in TypeOfOriginEnum, 422, t.ERR_ORIGIN_NOT_SUPPORTED);

  const result = await externalDbService.pingExternalDbByDbURL(
    endpointUrl,
    typeOfOrigin as TypeOfOrigin,
    token
  );

  res.json({ ok: result });
});

import { type Request, type Response } from 'express';
import * as externalDbService from '../services/externalDbService.ts';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { getServerTexts } from '../i18n/index.ts';
import {
  type IExternalDb,
  type ITable,
  type TypeOfOrigin,
  TypeOfOriginEnum,
  DataSourceStatusEnum,
} from '@ikxvxn/databi-sharedtypes';
import { extractParams, getParamAsString } from '../utils/paramUtils.ts';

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

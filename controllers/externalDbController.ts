import { type Request, type Response } from 'express';
import * as externalDbService from '../services/externalDbService.ts';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.ts';
import {
  type IExternalDb,
  type ITable,
  type TypeOfOrigin,
  TypeOfOriginEnum,
  DataSourceStatusEnum,
} from '@ikxvxn/databi-sharedtypes';
import { extractParams } from '../utils/paramUtils.ts';

export const getExternalDbById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  assertOrThrow(id, 400, 'ID de base externa requerido');

  const found = await externalDbService.getExternalDbById(id);
  res.json(found);
});

export const createExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as Partial<IExternalDb>;
  assertOrThrow(payload, 400, 'Datos de base externa requeridos');
  assertOrThrow(payload.name, 400, 'El nombre de la base externa es requerido');

  const created = await externalDbService.createExternalDb(payload);
  res.status(201).json(created);
});

export const createExternalDbWithTables = asyncHandler(async (req: Request, res: Response) => {
  const { companyId, ...payload } = req.body as Partial<IExternalDb> & { companyId: string };
  assertOrThrow(payload, 400, 'Datos de base externa requeridos');
  assertOrThrow(payload.name, 400, 'El nombre de la base externa es requerido');
  assertOrThrow(payload.endpointUrl, 400, 'La URL de conexión es requerida');
  assertOrThrow(companyId, 400, 'El ID de compañía es requerido');

  const created = await externalDbService.createExternalDbWithTables(payload, companyId);
  res.status(201).json(created);
});

export const updateExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const updates = req.body as Partial<IExternalDb>;

  assertOrThrow(id, 400, 'ID de base externa requerido');
  assertOrThrow(updates, 400, 'Datos de actualización requeridos');

  const updated = await externalDbService.updateExternalDb(id, updates);
  res.json(updated);
});

export const deleteExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  assertOrThrow(id, 400, 'ID de base externa requerido');

  const result = await externalDbService.requestDeleteExternalDb(id);

  result.queued ? res.status(202).json({ queued: true, message: 'Deletion queued while sync active' })
  : res.json(result.deleted);
});

export const addTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { externalDbId } = req.params;
  const table = req.body as ITable;

  assertOrThrow(externalDbId, 400, 'ID de base externa requerido');
  assertOrThrow(table, 400, 'Datos de la tabla requeridos');
  assertOrThrow(table.name, 400, 'El nombre de la tabla es requerido');

  const updated = await externalDbService.addTableToExternalDb(externalDbId, table);
  res.json(updated);
});

export const updateTableToExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { externalDbId, tableName } = req.params;
  const tableUpdates = req.body as Partial<ITable>;

  assertOrThrow(externalDbId, 400, 'ID de base externa requerido');
  assertOrThrow(tableName, 400, 'El nombre de la tabla es requerido');
  assertOrThrow(tableUpdates, 400, 'Datos de actualización requeridos');

  const updated = await externalDbService.updateTableToExternalDb(
    externalDbId,
    tableName,
    tableUpdates
  );

  res.json(updated);
});

export const removeTableFromExternalDb = asyncHandler(async (req: Request, res: Response) => {
  const { externalDbId, tableName } = req.params;

  assertOrThrow(externalDbId, 400, 'ID de base externa requerido');
  assertOrThrow(tableName, 400, 'El nombre de la tabla es requerido');

  const updated = await externalDbService.removeTableFromExternalDb(externalDbId, tableName);
  res.json(updated);
});

export const pingExternalDbByDbURL = asyncHandler(async (req: Request, res: Response) => {
  const { endpointUrl, typeOfOrigin, token } = extractParams(req, [
    'endpointUrl',
    'typeOfOrigin',
    'token',
  ]);
  assertOrThrow(endpointUrl, 400, 'URL de conexión requerido');
  assertOrThrow(typeOfOrigin, 400, 'Tipo de fuente de origen es requerido');
  assertOrThrow(typeOfOrigin in TypeOfOriginEnum, 422, 'Tipo de fuente de origen no soportado');

  const result = await externalDbService.pingExternalDbByDbURL(
    endpointUrl,
    typeOfOrigin as TypeOfOrigin,
    token
  );

  res.json({ ok: result });
});

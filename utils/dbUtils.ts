import mongoose from 'mongoose';
import DynamicModelRegistry from './dynamicModelRegistry.ts';
import type { ITable, IParam } from '../interfaces/externalDbInterfaces.ts';
import { assertOrThrow } from './errorHandlerUtils.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';

function getSyncField(table: ITable): string | undefined {
  return table.initiallySynced ? table.progressiveSyncField : table.initialSyncField;
}

export function generateSelectClause(params?: string[]): string {
  if (!params || params.length === 0 || (params.length === 1 && params[0] === '*')) return '*';
  return params.join(', ');
}

export function generateSQL(params: string[], table: ITable): string {
  const selectClause = generateSelectClause(params);
  const syncField = getSyncField(table);

  let sql = `SELECT ${selectClause} FROM ${table.name}`;

  if (syncField && table.lastSync) {
    const lastSyncISO = table.lastSync.toISOString();
    sql += ` WHERE ${syncField} > '${lastSyncISO}'`;
  }

  if (syncField) {
    sql += ` ORDER BY ${syncField} ASC`;
  }

  return sql;
}

export const isQueryResult = (v: unknown): v is IQueryResult => {
  return (
    !!v && typeof v === 'object' && 'data' in (v as object) && 'nextPageToken' in (v as object)
  );
};

const dynamicRegistry = DynamicModelRegistry.getInstance();

export function getDynamicModel(
  collectionName: string,
  params?: IParam[]
): mongoose.Model<Record<string, unknown>> {
  return dynamicRegistry.getDynamicModel(collectionName, params);
}

export function buildSchemaFromParams(params?: IParam[]) {
  return (dynamicRegistry as any).buildSchemaFromParams?.(params);
}

export function computePageMaxTs(
  data: Record<string, unknown>[],
  timestampField?: string
): Date | undefined {
  if (!timestampField || data.length === 0) return undefined;

  const firstRowWithValue = (data[0] as Record<string, unknown>)[timestampField];
  assertOrThrow(
    firstRowWithValue || !(firstRowWithValue instanceof Date),
    500,
    `El campo "${timestampField}" debe ser de tipo Date para la sincronización`
  );

  const millis = data
    .map(r => (r as Record<string, unknown>)[timestampField as string])
    .filter(Boolean)
    .map(v => new Date(v as string).getTime())
    .filter(n => !Number.isNaN(n));
  return millis.length ? new Date(Math.max(...millis)) : undefined;
}

export function validateAndGetUniqueKey(table: ITable): string {
  assertOrThrow(
    table.params?.length,
    400,
    `La tabla "${table.name}" no tiene parámetros definidos`
  );

  const keyParams = table.params!.filter(p => p.isKey === true);

  assertOrThrow(
    keyParams.length === 1,
    400,
    `La tabla "${table.name}" debe tener exactamente un campo marcado como clave única (isKey: true). Encontrados: ${keyParams.length}`
  );

  return keyParams[0]!.name;
}

export function getUniqueKeyField(table: ITable): string {
  const keyParam = table.params!.find(p => p.isKey === true);
  return keyParam!.name;
}

import mongoose from 'mongoose';
import DynamicModelRegistry from './dynamicModelRegistry.js';
import type { ITable, IParam, IQueryResult } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from './errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

export function generateSelectClause(params?: string[]): string {
  if (!params || params.length === 0 || (params.length === 1 && params[0] === '*')) return '*';
  return params.join(', ');
}

export function generateSQL(params: string[], table: ITable): string {
  const selectClause = generateSelectClause(params);
  const { progressiveSyncField, lastSync } = table;

  let sql = `SELECT ${selectClause} FROM ${table.name}`;

  if (progressiveSyncField && lastSync) {
    const lastSyncISO = new Date(lastSync).toISOString();
    sql += ` WHERE ${progressiveSyncField} > '${lastSyncISO}'`;
  }

  if (progressiveSyncField) {
    sql += ` ORDER BY ${progressiveSyncField} ASC`;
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
  conn: mongoose.Connection,
  collectionName: string,
  params?: IParam[]
): mongoose.Model<Record<string, unknown>> {
  return dynamicRegistry.getDynamicModel(conn, collectionName, params);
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
  const t = getServerTexts();

  assertOrThrow(
    !firstRowWithValue || !(firstRowWithValue instanceof Date),
    500,
    t.ERR_FIELD_NOT_DATE(timestampField)
  );

  const millis = data
    .map(r => (r as Record<string, unknown>)[timestampField as string])
    .filter(Boolean)
    .map(v => new Date(v as string).getTime())
    .filter(n => !Number.isNaN(n));

  return millis.length ? new Date(Math.max(...millis)) : undefined;
}

export function validateAndGetUniqueKey(
  table: { name: string; params?: ReadonlyArray<Pick<IParam, 'name' | 'isKey'>> },
  lang?: string
): string {
  const t = getServerTexts(lang);

  assertOrThrow(table.params?.length, 400, t.ERR_TABLE_NO_PARAMS(table.name));

  const keyParams = table.params!.filter(p => p.isKey === true);

  assertOrThrow(keyParams.length === 1, 400, t.ERR_TABLE_UNIQUE_KEY(table.name, keyParams.length));

  return keyParams[0]!.name;
}

export function getUniqueKeyField(table: ITable): string {
  const keyParam = table.params!.find(p => p.isKey === true);
  return keyParam!.name;
}

import mongoose from 'mongoose';
import DynamicModelRegistry from './dynamicModelRegistry.ts';
import type { ITable } from '../interfaces/externalDbInterfaces.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';

export function generateSelectClause(params?: string[]): string {
  if (!params || params.length === 0 || (params.length === 1 && params[0] === '*')) return '*';
  return params.join(', ');
}

export function generateSQL(params: string[], table: ITable): string {
  const selectClause = generateSelectClause(params);
  let sql = `SELECT ${selectClause} FROM ${table.name}`;

  if (table.lastSync && table.syncField) {
    const lastSyncISO = table.lastSync.toISOString();
    sql += ` WHERE ${table.syncField} > '${lastSyncISO}'`;
  }

  if (table.syncField) {
    sql += ` ORDER BY ${table.syncField} ASC`;
  }

  return sql;
}

export const isQueryResult = (v: unknown): v is IQueryResult => {
  return (
    !!v && typeof v === 'object' && 'data' in (v as object) && 'nextPageToken' in (v as object)
  );
};

const dynamicRegistry = DynamicModelRegistry.getInstance();

export function sanitizeName(name: string): string {
  return dynamicRegistry.sanitizeName(name);
}

export function buildCollectionName(tableName: string, dbId: string): string {
  return dynamicRegistry.buildCollectionName(tableName, dbId);
}

export function getDynamicModel(collectionName: string): mongoose.Model<Record<string, unknown>> {
  return dynamicRegistry.getDynamicModel(collectionName);
}

export function computePageMaxTs(
  data: Record<string, unknown>[],
  syncField?: string
): Date | undefined {
  if (!syncField || data.length === 0) return undefined;
  const millis = data
    .map(r => (r as Record<string, unknown>)[syncField as string])
    .filter(Boolean)
    .map(v => new Date(v as string).getTime())
    .filter(n => !Number.isNaN(n));
  return millis.length ? new Date(Math.max(...millis)) : undefined;
}

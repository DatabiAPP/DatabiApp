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

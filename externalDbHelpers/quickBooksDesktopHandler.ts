import axios from 'axios';
import type { IExternalDB, ITable, IParam } from '../interfaces/externalDbInterfaces.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';
import { generateSQL, isQueryResult } from '../utils/dbUtils.ts';

async function executeQuery(
  db: IExternalDB,
  sql: string,
  pageToken?: string
): Promise<IQueryResult> {
  const body: { sql: string; nextPageToken?: string; pageSize: number } = { sql, pageSize: 1000 };
  if (pageToken) body.nextPageToken = pageToken;

  const response = await axios.post<{
    data?: Record<string, unknown>[];
    nextPageToken?: string | null;
  }>(`${db.endpointUrl}/execute`, body, {
    headers: {
      ...(db.auth?.token ? { Authorization: `Bearer ${db.auth.token}` } : {}),
      'Content-Type': 'application/json',
    },
  });

  const res = response.data || {};
  return {
    data: Array.isArray(res.data) ? res.data : [],
    db,
    sql,
    nextPageToken: res.nextPageToken ?? undefined,
  };
}

/*
Sincroniza una tabla de QuickBooks Desktop. Usando sobrecarga de funciones
Si viene un IExternalDB y un ITable, se ejecuta una consulta SQL para sincronizar la tabla.
Si viene un IQueryResult, se reutiliza la información de la consulta anterior.
*/
async function syncTable(db: IExternalDB, table: ITable): Promise<IQueryResult>;
async function syncTable(previousRes: IQueryResult): Promise<IQueryResult>;

async function syncTable(arg1: IExternalDB | IQueryResult, arg2?: ITable): Promise<IQueryResult> {
  if (isQueryResult(arg1)) {
    const { db, sql, nextPageToken } = arg1;
    return await executeQuery(db as IExternalDB, sql as string, nextPageToken || undefined);
  }

  const db = arg1 as IExternalDB;
  const table = arg2 as ITable;

  const paramsToFetch = (table.params || [])
    .filter((p: IParam) => !p.sourceRef)
    .map((p: IParam) => p.name);

  const finalParams = paramsToFetch.length ? paramsToFetch : ['*'];
  const sql = generateSQL(finalParams, table);

  return await executeQuery(db, sql);
}

export default { syncTable };

import axios from 'axios';
import type { IExternalDb, ITable, IParam, IQueryResult } from '@ikxvxn/databi-sharedtypes';
import { generateSQL, isQueryResult } from '../utils/dbUtils.ts';
import { decrypt } from '../utils/encryptationUtils.ts';

async function executeGet<T>(url: string, token?: string): Promise<T> {
  const response = await axios.get<T>(url, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
  });

  return response.data;
}

async function executeQuery(
  db: IExternalDb,
  sql: string,
  pageToken?: string
): Promise<IQueryResult> {
  const body: { sql: string; nextPageToken?: string; pageSize: number } = { sql, pageSize: 1000 };
  if (pageToken) body.nextPageToken = pageToken;

  const decodedEndpoint = decrypt(db.endpointUrl || '');

  const response = await axios.post<{
    data?: Record<string, unknown>[];
    nextPageToken?: string | null;
  }>(`${decodedEndpoint}/execute`, body, {
    headers: {
      ...(db.auth?.token ? { Authorization: `Bearer ${db.auth.token}` } : {}),
      'Content-Type': 'application/json',
    },
  });

  console.log('Response from QuickBooks Desktop:', response);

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
Si viene un IExternalDb y un ITable, se ejecuta una consulta SQL para sincronizar la tabla.
Si viene un IQueryResult, se reutiliza la información de la consulta anterior.
*/
async function syncTable(db: IExternalDb, table: ITable): Promise<IQueryResult>;
async function syncTable(previousRes: IQueryResult): Promise<IQueryResult>;

async function syncTable(arg1: IExternalDb | IQueryResult, arg2?: ITable): Promise<IQueryResult> {
  if (isQueryResult(arg1)) {
    const { db, sql, nextPageToken } = arg1;
    return await executeQuery(db as IExternalDb, sql as string, nextPageToken || undefined);
  }
  const db = arg1 as IExternalDb;
  const table = arg2 as ITable;

  // quitar cuando se publique el npm
  // @ts-expect-error sourceRef puede no estar en IParam en versiones antiguas
  const paramsToFetch = (table.params || [])
    .filter((p: IParam) => !p.sourceRef)
    .map((p: IParam) => p.name);

  const finalParams = paramsToFetch.length ? paramsToFetch : ['*'];
  const sql = generateSQL(finalParams, table);

  return await executeQuery(db, sql);
}

async function pingDbByUrl(url: string, token?: string): Promise<boolean> {
  return executeGet<{ ok?: boolean }>(`${url}/ping`, token).then(
    () => true,
    () => false
  );
}

export default { syncTable, pingDbByUrl };

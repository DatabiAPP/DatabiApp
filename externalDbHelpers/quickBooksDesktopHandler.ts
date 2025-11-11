import axios from 'axios';
import type {IExternalDB, ITable} from '../interfaces/externalDbInterfaces.ts';
import type {QueryResult} from '../interfaces/queryResult.ts';


function generateSelectClause(params? : string[]): string {
  if (!params || params.length === 0 || (params.length === 1 && params[0] === '*')) return '*';
  return params.join(', ');
}

function generateSQL(params : string[], table : ITable): string {
  const selectClause = generateSelectClause(params);
  let sql = `SELECT ${selectClause} FROM ${table.name}`;

  if (table.lastSync && table.syncField) {
    const lastSyncISO = table.lastSync.toISOString();
    sql += ` WHERE ${table.syncField} >= '${lastSyncISO}'`;
  }

  return sql;
}

async function executeQuery(db: IExternalDB, sql: string, pageToken?: string ): Promise<QueryResult> {
  
  const body: any  = { sql };
  
  if (pageToken) body.nextPageToken = pageToken;

  const response = await axios.post(`${db.endpointUrl}/execute`, body, {
    headers: {
      ...(db.auth?.token ? { Authorization: `Bearer ${db.auth.token}` } : {}),
      'Content-Type': 'application/json',
    },
  });

  const res = response.data || {};
  return {
    data: Array.isArray(res.data) ? res.data : [],
    nextPageToken: res.nextPageToken ?? null,
  };
}

/**
 * Sincroniza una tabla de QuickBooks Desktop.
 * No usa "since" porque es más lento que traer todo y filtrar en servidor.
 */
async function syncTable(db : IExternalDB, table : ITable) : Promise<any> {
  const paramsToFetch = (table.params || [])
    .filter((p: any) => !p.sourceRef)
    .map((p: any) => p.name);

  const finalParams = paramsToFetch.length ? paramsToFetch : ['*'];
  const sql = generateSQL(finalParams, table);

  let allData: any[] = [];
  let nextPageToken: string | null = null;

  do {
    const result: QueryResult = await executeQuery(db, sql, nextPageToken || undefined);
    allData.push(...result.data);
    nextPageToken = result.nextPageToken || null;
    break; // 1 iteracion por ahora para testing
  } while (nextPageToken);

  return allData;
}

export default { syncTable };
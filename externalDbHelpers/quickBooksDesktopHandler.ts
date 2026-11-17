import axios from 'axios';
import type { IExternalDb, ITable, IParam, IQueryResult } from '@ikxvxn/databi-sharedtypes';
import { generateSQL, isQueryResult } from '../utils/dbUtils.js';
import { decrypt } from '../utils/encryptationUtils.js';
import { quickBooksDesktopReportProvider } from '../reports/origins/quickbooksDesktop/reportProvider.js';

// Sin timeout a propósito: QuickBooks Desktop/Skyvia puede tardar más de 30s
// en tablas grandes; un timeout aquí hace fallar syncs legítimos (regresión
// ya confirmada antes, no reintroducir REQUEST_TIMEOUT_MS).
async function executeGet<T>(url: string, token?: string): Promise<T> {
  const response = await axios.get<T>(url, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
  });

  return response.data;
}

const QB_PAGE_SIZE = process.env.QB_PAGE_SIZE ? parseInt(process.env.QB_PAGE_SIZE, 10) : 5000;

// Keep this fallback local while the sharedtypes fix is not published. Existing
// connections may already contain these fields in their persisted params.
const NON_SELECTABLE_FIELDS: Record<string, readonly string[]> = {
  CreditMemo: ['TotalAmountInHomeCurrency'],
  ItemInventory: ['Max'],
  ItemService: ['Desc'],
  ItemNonInventory: ['Desc'],
  ItemOtherCharge: ['Desc'],
};

// Skyvia rejects valid field combinations for this table (for example,
// UnitOfMeasureSetId together with UnitOfMeasureSetName). SELECT * is accepted
// and the dynamic model keeps only the configured fields.
const TABLES_REQUIRING_WILDCARD_QUERY = new Set(['ItemOtherCharge']);

async function executeQuery(
  db: IExternalDb,
  sql: string,
  pageToken?: string
): Promise<IQueryResult> {
  const body: { sql: string; nextPageToken?: string; pageSize: number } = {
    sql,
    pageSize: QB_PAGE_SIZE,
  };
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

  const nonSelectableFields = new Set(NON_SELECTABLE_FIELDS[table.name] || []);
  const paramsToFetch = (table.params || [])
    .map((p: IParam) => p.name)
    .filter((name) => !nonSelectableFields.has(name));

  const removedFields = (table.params || [])
    .map((p: IParam) => p.name)
    .filter((name) => nonSelectableFields.has(name));
  if (removedFields.length > 0) {
    console.warn(
      `[QuickBooks Desktop] Campos omitidos de la consulta ${table.name}: ${removedFields.join(', ')}`
    );
  }

  const finalParams = TABLES_REQUIRING_WILDCARD_QUERY.has(table.name)
    ? ['*']
    : paramsToFetch.length
      ? paramsToFetch
      : ['*'];
  if (TABLES_REQUIRING_WILDCARD_QUERY.has(table.name)) {
    console.warn(`[QuickBooks Desktop] Usando SELECT * para ${table.name} por compatibilidad con Skyvia`);
  }
  const sql = generateSQL(finalParams, table);

  return await executeQuery(db, sql);
}

async function pingDbByUrl(url: string, token?: string): Promise<boolean> {
  try {
    console.log(`[pingDbByUrl] Probando conexión a: ${url}/ping`);
    const result = await executeGet<{ ok?: boolean }>(`${url}/ping`, token);
    console.log(`[pingDbByUrl] ✓ Conexión exitosa`);
    return true;
  } catch (error: any) {
    console.error(`[pingDbByUrl] ✗ Error de conexión:`, {
      url: `${url}/ping`,
      message: error?.message,
      code: error?.code,
      status: error?.response?.status,
      statusText: error?.response?.statusText,
      data: error?.response?.data,
    });
    return false;
  }
}

export default { syncTable, pingDbByUrl, reports: quickBooksDesktopReportProvider };

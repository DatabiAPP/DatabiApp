import axios from 'axios';
import {
  defaultTablesByExternalDb,
  quickBooksDesktopBaseCurrencySalesTables,
  quickBooksDesktopNonSelectableFields,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import type { IExternalDb, ITable, IParam, IQueryResult } from '@ikxvxn/databi-sharedtypes';
import { generateSQL, isQueryResult } from '../utils/dbUtils.js';
import { decrypt } from '../utils/encryptationUtils.js';
import { quickBooksDesktopReportProvider } from '../reports/origins/quickbooksDesktop/reportProvider.js';
import { quickBooksDesktopTableCurrencyStrategy } from '../reports/origins/quickbooksDesktop/homeCurrency.js';
import { itemImports } from './quickBooksDesktopItemImports.js';
import { getServerTexts } from '../i18n/index.js';

const DEFAULT_QB_REQUEST_TIMEOUT_MS = 7_200_000;

function readPositiveIntegerEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const QB_REQUEST_TIMEOUT_MS = readPositiveIntegerEnv(
  'QB_REQUEST_TIMEOUT_MS',
  DEFAULT_QB_REQUEST_TIMEOUT_MS
);

class ExternalSourceTimeoutError extends Error {
  readonly code = 'EXTERNAL_SOURCE_TIMEOUT';

  constructor() {
    super(getServerTexts().ERR_EXTERNAL_SOURCE_TIMEOUT(Math.ceil(QB_REQUEST_TIMEOUT_MS / 1000)));
    this.name = 'ExternalSourceTimeoutError';
  }
}

function isRequestTimeout(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = error.code;
  return code === 'ECONNABORTED' || code === 'ETIMEDOUT';
}

async function executeGet<T>(url: string, token?: string, signal?: AbortSignal): Promise<T> {
  try {
    const response = await axios.get<T>(url, {
      timeout: QB_REQUEST_TIMEOUT_MS,
      signal,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
    });

    return response.data;
  } catch (error) {
    if (isRequestTimeout(error)) throw new ExternalSourceTimeoutError();
    throw error;
  }
}

const QB_PAGE_SIZE = readPositiveIntegerEnv('QB_PAGE_SIZE', 5000);

// Skyvia rejects valid field combinations for ItemOtherCharge, and parses Desc
// as a SQL keyword in CreditMemoLineItem. SELECT * works for both; the dynamic
// model keeps only the configured fields.
const TABLES_REQUIRING_WILDCARD_QUERY = new Set(['CreditMemoLineItem', 'ItemOtherCharge']);
const SALES_SUMMARY_CURRENCY_TABLES = new Set<string>(
  quickBooksDesktopBaseCurrencySalesTables.filter(name => !name.endsWith('LineItem'))
);
const REQUIRED_SELECTABLE_CURRENCY_FIELDS = [
  'CurrencyId',
  'CurrencyName',
  'ExchangeRate',
  'TotalAmountInHomeCurrency',
] as const;

export function reconcileQuickBooksCurrencyParams(table: ITable): {
  params: IParam[];
  added: IParam[];
} {
  const existingParams = Array.isArray(table.params) ? table.params : [];
  if (!SALES_SUMMARY_CURRENCY_TABLES.has(table.name)) {
    return { params: existingParams, added: [] };
  }

  const defaultSchema = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop].find(
    candidate => candidate.table === table.name
  );
  if (!defaultSchema) return { params: existingParams, added: [] };

  const nonSelectable = new Set(quickBooksDesktopNonSelectableFields[table.name] || []);
  const existingNames = new Set(existingParams.map(param => param.name));
  const added: IParam[] = [];

  for (const fieldName of REQUIRED_SELECTABLE_CURRENCY_FIELDS) {
    if (nonSelectable.has(fieldName) || existingNames.has(fieldName)) continue;
    const def = defaultSchema.fields.find(field => field.name === fieldName);
    if (!def) continue;
    added.push({ name: def.name, type: def.type, isKey: false });
  }

  return added.length > 0
    ? { params: [...existingParams, ...added], added }
    : { params: existingParams, added: [] };
}

async function executeQuery(
  db: IExternalDb,
  sql: string,
  pageToken?: string,
  signal?: AbortSignal
): Promise<IQueryResult> {
  const body: { sql: string; nextPageToken?: string; pageSize: number } = {
    sql,
    pageSize: QB_PAGE_SIZE,
  };
  if (pageToken) body.nextPageToken = pageToken;

  const decodedEndpoint = decrypt(db.endpointUrl || '');

  let response;
  try {
    response = await axios.post<{
      data?: Record<string, unknown>[];
      nextPageToken?: string | null;
    }>(`${decodedEndpoint}/execute`, body, {
      timeout: QB_REQUEST_TIMEOUT_MS,
      signal,
      headers: {
        ...(db.auth?.token ? { Authorization: `Bearer ${db.auth.token}` } : {}),
        'Content-Type': 'application/json',
      },
    });
  } catch (error) {
    if (isRequestTimeout(error)) throw new ExternalSourceTimeoutError();
    throw error;
  }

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
async function syncTable(
  db: IExternalDb,
  table: ITable,
  pageToken?: string,
  signal?: AbortSignal
): Promise<IQueryResult>;
async function syncTable(previousRes: IQueryResult, signal?: AbortSignal): Promise<IQueryResult>;

async function syncTable(
  arg1: IExternalDb | IQueryResult,
  arg2?: ITable | AbortSignal,
  pageToken?: string,
  signal?: AbortSignal
): Promise<IQueryResult> {
  if (isQueryResult(arg1)) {
    const { db, sql, nextPageToken } = arg1;
    return await executeQuery(
      db as IExternalDb,
      sql as string,
      nextPageToken || undefined,
      arg2 as AbortSignal | undefined
    );
  }
  const db = arg1 as IExternalDb;
  const table = arg2 as ITable;

  const nonSelectableFields = new Set(quickBooksDesktopNonSelectableFields[table.name] || []);
  const { params: reconciledParams } = reconcileQuickBooksCurrencyParams(table);
  const paramsToFetch = reconciledParams
    .map((p: IParam) => p.name)
    .filter((name) => !nonSelectableFields.has(name));

  const removedFields = reconciledParams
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

  return await executeQuery(db, sql, pageToken, signal);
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

export default {
  syncTable,
  pingDbByUrl,
  reports: quickBooksDesktopReportProvider,
  tableCurrency: quickBooksDesktopTableCurrencyStrategy,
  imports: itemImports,
};

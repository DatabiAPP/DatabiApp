import { apiFetch } from './apiClient';
import { COMPANY_PATH, EXTERNAL_DBS_PATH } from '@/config/api';
import { TIMING } from '@/config/timing';
import type {
  DataSourceDetailResponse,
  DataSourceListItem,
  ITable,
  SyncRetryResponse,
  SyncRunDetail,
  SyncRunHistoryPage,
  SyncRunSummary,
  SyncTableRowsPage,
  SourceHomeCurrencyResponse,
  SourceHomeCurrencyUpdateInput,
} from '@ikxvxn/databi-sharedtypes';
import type { DataSourceActivityPage } from '@/types/dataSourceModal';

export function getSourceHomeCurrency(id: string, signal?: AbortSignal): Promise<SourceHomeCurrencyResponse> {
  return apiFetch(`${EXTERNAL_DBS_PATH}/${id}/home-currency`, { signal });
}

export function saveSourceHomeCurrency(
  id: string,
  payload: SourceHomeCurrencyUpdateInput,
  signal?: AbortSignal
): Promise<SourceHomeCurrencyResponse> {
  return apiFetch(`${EXTERNAL_DBS_PATH}/${id}/home-currency`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    signal,
  });
}

export function getCompanyDataSources(companyId: string): Promise<DataSourceListItem[]> {
  return apiFetch(`${COMPANY_PATH}/${companyId}${EXTERNAL_DBS_PATH}`);
}

export interface CreateExternalDbPayload {
  name: string;
  typeOfOrigin: string;
  endpointUrl: string;
  syncMode?: number;
  automaticSyncMode?: number;
  tables: ITable[];
  companyId: string;
}

export type CreateExternalDbFullResponse = DataSourceDetailResponse & {
  sync: SyncRunSummary;
  syncRunId: string;
};

/**
 * Crea una base de datos externa con todas sus tablas en una sola operación atómica.
 */
export async function createExternalDbFull(
  payload: CreateExternalDbPayload
): Promise<CreateExternalDbFullResponse> {
  const endpoint = `${EXTERNAL_DBS_PATH}/full`;
  return apiFetch(endpoint, {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: TIMING.EXTERNAL_DB_OPERATION_TIMEOUT_MS,
  });
}

/**
 * Ping a una base de datos externa para verificar conexión.
 */
export async function pingExternalDb(
  endpointUrl: string,
  typeOfOrigin: string,
  companyId: string,
  token?: string
): Promise<{ ok: boolean }> {
  const params = new URLSearchParams({
    companyId,
    endpointUrl,
    typeOfOrigin,
    ...(token && { token }),
  });
  const endpoint = `${EXTERNAL_DBS_PATH}/pingByDbURL?${params.toString()}`;
  return apiFetch(endpoint, { method: 'GET', timeoutMs: TIMING.EXTERNAL_DB_OPERATION_TIMEOUT_MS });
}

export interface UpdateExternalDbPayload {
  name?: string;
  syncMode?: number;
  automaticSyncMode?: number;
  tables?: ITable[];
}

/**
 * Actualiza una base de datos externa existente.
 */
export async function updateExternalDb(
  id: string,
  payload: UpdateExternalDbPayload
): Promise<DataSourceDetailResponse> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${id}`;
  return apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify(payload),
    timeoutMs: TIMING.EXTERNAL_DB_OPERATION_TIMEOUT_MS,
  });
}

/**
 * Elimina una fuente o la deja en cola si está sincronizando.
 */
export async function deleteExternalDb(
  id: string
): Promise<DataSourceDetailResponse | { queued: true; message: string } | null> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${id}`;
  try {
    return apiFetch(endpoint, { method: 'DELETE' });
  } catch {
    // Let the caller handle errors; return null on failure
    return null;
  }
}

export interface ManualSyncPayload {
  companyId: string;
  externalDbId: string;
  tables: string[];
}

export interface ManualSyncResponse {
  ok: true;
  runId: string;
  /** Nombres de tabla sobrescritas con éxito */
  processed: string[];
  /** Nombres pedidos que no existían en esa conexión (no es error) */
  skipped: string[];
  /** Errores de tablas que terminaron con éxito parcial. */
  failed: Record<string, string>;
}

/**
 * Fuerza una actualización manual de la definición de tablas de una conexión
 * (por ejemplo, para refrescar los campos disponibles de QuickBooks).
 */
export async function manualSyncExternalDbTables(
  payload: ManualSyncPayload
): Promise<ManualSyncResponse> {
  const endpoint = `${EXTERNAL_DBS_PATH}/manual-sync`;
  return apiFetch(endpoint, {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: TIMING.MANUAL_TABLE_SYNC_TIMEOUT_MS,
  });
}

export async function getCurrentSyncRun(externalDbId: string): Promise<SyncRunDetail | null> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${externalDbId}/sync-runs/current`;
  return apiFetch(endpoint, { method: 'GET' });
}

export async function getSyncRun(externalDbId: string, runId: string): Promise<SyncRunDetail> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${externalDbId}/sync-runs/${runId}`;
  return apiFetch(endpoint, { method: 'GET' });
}

export async function getSyncTableRows(
  externalDbId: string,
  runId: string,
  tableName: string,
  page = 1,
  pageSize = 50
): Promise<SyncTableRowsPage> {
  const endpoint =
    `${EXTERNAL_DBS_PATH}/${externalDbId}/sync-runs/${runId}/tables/` +
    `${encodeURIComponent(tableName)}/rows?page=${page}&pageSize=${pageSize}`;
  return apiFetch(endpoint, { method: 'GET' });
}

export async function getSyncHistory(
  externalDbId: string,
  page = 1,
  pageSize = 20
): Promise<SyncRunHistoryPage> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${externalDbId}/sync-runs/history?page=${page}&pageSize=${pageSize}`;
  return apiFetch(endpoint, { method: 'GET' });
}

export async function getDataSourceActivityHistory(
  externalDbId: string,
  page = 1,
  pageSize = 20
): Promise<DataSourceActivityPage> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${externalDbId}/activity-history?page=${page}&pageSize=${pageSize}`;
  return apiFetch(endpoint, { method: 'GET' });
}

export async function retrySyncTable(
  externalDbId: string,
  runId: string,
  tableName: string
): Promise<SyncRetryResponse> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${externalDbId}/sync-runs/${runId}/tables/${encodeURIComponent(tableName)}/retry`;
  return apiFetch(endpoint, {
    method: 'POST',
    timeoutMs: TIMING.MANUAL_TABLE_SYNC_TIMEOUT_MS,
  });
}

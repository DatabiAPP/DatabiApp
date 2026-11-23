import { apiFetch } from './apiClient';
import { EXTERNAL_DBS_PATH } from '@/config/api';
import { TIMING } from '@/config/timing';
import type { IExternalDbClient, ITable } from '@ikxvxn/databi-sharedtypes';

export interface CreateExternalDbPayload {
  name: string;
  typeOfOrigin: string;
  endpointUrl: string;
  syncMode?: number;
  automaticSyncMode?: number;
  tables: ITable[];
  companyId: string;
}

/**
 * Crea una base de datos externa con todas sus tablas en una sola operación atómica.
 */
export async function createExternalDbFull(
  payload: CreateExternalDbPayload
): Promise<IExternalDbClient> {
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
): Promise<IExternalDbClient> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${id}`;
  return apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify(payload),
    timeoutMs: TIMING.EXTERNAL_DB_OPERATION_TIMEOUT_MS,
  });
}

/**
 * Elimina una base de datos externa por id.
 */
export async function deleteExternalDb(id: string): Promise<{ ok: boolean } | null> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${id}`;
  try {
    return apiFetch(endpoint, { method: 'DELETE' });
  } catch (err) {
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
  /** Nombres de tabla sobrescritas con éxito */
  processed: string[];
  /** Nombres pedidos que no existían en esa conexión (no es error) */
  skipped: string[];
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

export type ManualSyncTableState = 'pending' | 'processing' | 'done' | 'error';

export interface ManualSyncTableProgress {
  name: string;
  state: ManualSyncTableState;
  error?: string;
}

export interface ManualSyncProgress {
  dbId: string;
  totalTables: number;
  tables: ManualSyncTableProgress[];
  startedAt: number | null;
  finishedAt?: number;
}

/**
 * Progreso en vivo (tabla por tabla) de una actualización manual en curso.
 * Pensado para consultarse por polling mientras `manualSyncExternalDbTables`
 * está en proceso.
 */
export async function getManualSyncProgress(externalDbId: string): Promise<ManualSyncProgress> {
  const endpoint = `${EXTERNAL_DBS_PATH}/${externalDbId}/manual-sync-progress`;
  return apiFetch(endpoint, { method: 'GET' });
}

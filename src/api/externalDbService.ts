import { apiFetch } from './apiClient';
import { EXTERNAL_DBS_PATH } from '@/config/api';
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
  });
}

/**
 * Ping a una base de datos externa para verificar conexión.
 */
export async function pingExternalDb(
  endpointUrl: string,
  typeOfOrigin: string,
  token?: string
): Promise<{ ok: boolean }> {
  const params = new URLSearchParams({
    endpointUrl,
    typeOfOrigin,
    ...(token && { token }),
  });
  const endpoint = `${EXTERNAL_DBS_PATH}/pingByDbURL?${params.toString()}`;
  return apiFetch(endpoint, { method: 'GET' });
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
  });
}

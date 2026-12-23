import { apiFetch } from './apiClient';
import {
  VIRTUAL_PARAMS_PATH,
  VIRTUAL_PARAM_BY_ID_PATH,
  VIRTUAL_PARAMS_BY_DB_PATH,
  VIRTUAL_PARAMS_BY_TABLE_PATH,
  VIRTUAL_PARAMS_UPLOAD_ALL_PATH,
} from '@/config/api';
import type {
  VirtualParam,
  CreateVirtualParameterPayload,
  UpdateVirtualParameterPayload,
  RenameVirtualParameterCategoryPayload,
  RenameVirtualParameterCategoryResult,
} from '@ikxvxn/databi-sharedtypes';

/**
 * Crea un nuevo VirtualParam
 */
export async function createVirtualParam(
  payload: CreateVirtualParameterPayload
): Promise<VirtualParam> {
  return apiFetch(VIRTUAL_PARAMS_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Lista VirtualParams por tabla específica
 */
export async function getVirtualParamsByExternalDb(externalDbId: string): Promise<VirtualParam[]> {
  return apiFetch(VIRTUAL_PARAMS_BY_DB_PATH(externalDbId), { method: 'GET' });
}

export async function getVirtualParamsByExternalDbs(
  externalDbIds: string[]
): Promise<VirtualParam[]> {
  const params = new URLSearchParams({ externalDbIds: externalDbIds.join(',') });
  return apiFetch(`${VIRTUAL_PARAMS_PATH}?${params.toString()}`, { method: 'GET' });
}

export async function getVirtualParamsByTable(
  externalDbId: string,
  tableName: string
): Promise<VirtualParam[]> {
  const endpoint = VIRTUAL_PARAMS_BY_TABLE_PATH(externalDbId, tableName);
  return apiFetch(endpoint, { method: 'GET' });
}

/**
 * Actualiza un VirtualParam (excepto externalDbId y tableName)
 */
export async function updateVirtualParam(
  id: string,
  updates: UpdateVirtualParameterPayload
): Promise<VirtualParam> {
  const endpoint = VIRTUAL_PARAM_BY_ID_PATH(id);
  return apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

export async function renameVirtualParameterCategory(
  id: string,
  payload: RenameVirtualParameterCategoryPayload
): Promise<RenameVirtualParameterCategoryResult> {
  return apiFetch(`${VIRTUAL_PARAM_BY_ID_PATH(id)}/rename-category`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Elimina un VirtualParam (transaccional con $unset)
 */
export async function deleteVirtualParam(id: string): Promise<void> {
  const endpoint = VIRTUAL_PARAM_BY_ID_PATH(id);
  await apiFetch(endpoint, { method: 'DELETE' });
}

/**
 * Inicia la subida de un Excel para poblar un VirtualParam
 * Envía el archivo como binary/octet-stream
 * El servidor responde con 202 (Accepted) porque el procesamiento es asincrónico
 */
export async function uploadVirtualParamExcel(
  virtualParamId: string,
  excelBuffer: ArrayBuffer
): Promise<VirtualParam> {
  const endpoint = `${VIRTUAL_PARAMS_PATH}/${virtualParamId}/upload`;
  return apiFetch(endpoint, {
    method: 'POST',
    body: excelBuffer,
    headers: {
      'Content-Type': 'application/octet-stream',
    },
  });
}

export interface AllParamsUploadResult {
  processed: string[];
  errors: { paramName: string; message: string }[];
}

/**
 * Sube un Excel multi-parámetro para procesar todos los defaultParams de una tabla.
 */
export async function uploadAllParamsExcel(
  externalDbId: string,
  tableName: string,
  excelBuffer: ArrayBuffer
): Promise<AllParamsUploadResult> {
  const endpoint = VIRTUAL_PARAMS_UPLOAD_ALL_PATH(externalDbId, tableName);
  return apiFetch(endpoint, {
    method: 'POST',
    body: excelBuffer,
    headers: {
      'Content-Type': 'application/octet-stream',
    },
  });
}

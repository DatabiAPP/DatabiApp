import { apiFetch } from './apiClient';
import {
  TABLE_DATA_PATH,
  TABLE_PARAMETER_TEMPLATE_PATH,
  TABLE_ALL_PARAMS_TEMPLATE_PATH,
  TABLE_ROW_PARAMS_PATH,
  TABLE_PARAM_SUGGESTIONS_PATH,
  API_BASE_URL,
} from '@/config/api';
import { buildQueryString } from '@/lib/utils';
import { getLocaleTexts } from '@/i18n';
import { downloadBlobAsFile } from '@/lib/downloadFile';
import type { ITable, IPaginatedResponse, ITableDataRequest } from '@ikxvxn/databi-sharedtypes';

export interface ParameterTemplateRequest {
  externalDbId: string;
  tableName: string;
  parameterName: string;
  parameterType: string;
  categories?: string[];
  discreteCount?: number;
}

export interface UpdateRowParamsError {
  paramName: string;
  message: string;
}

export interface UpdateRowParamsResult {
  updated: string[];
  errors: UpdateRowParamsError[];
  values: Record<string, unknown>;
}

export async function fetchParamSuggestions(
  externalDbId: string,
  tableName: string,
  paramName: string,
  search?: string,
  limit = 20,
  signal?: AbortSignal
): Promise<string[]> {
  const query = buildQueryString({
    search: search?.trim() || undefined,
    limit: String(limit),
  });
  const endpoint = `${TABLE_PARAM_SUGGESTIONS_PATH(externalDbId, tableName, paramName)}${
    query ? `?${query}` : ''
  }`;
  const response = await apiFetch<{ values: string[] }>(endpoint, { signal });
  return response.values;
}

/**
 * Obtiene los datos paginados de una tabla específica.
 */
export async function fetchTableData(
  params: ITableDataRequest
): Promise<IPaginatedResponse<Record<string, unknown>>> {
  const { externalDbId, tableName, ...queryParams } = params;
  const queryString = buildQueryString(queryParams);
  const endpoint = `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}${
    queryString ? `?${queryString}` : ''
  }`;
  return apiFetch(endpoint);
}

/**
 * Actualiza uno o varios VirtualParams (parámetros enriquecidos) de una fila puntual.
 */
export async function updateRowParams(
  externalDbId: string,
  tableName: string,
  rowKey: string,
  values: Record<string, unknown>
): Promise<UpdateRowParamsResult> {
  const endpoint = TABLE_ROW_PARAMS_PATH(externalDbId, tableName, rowKey);
  return apiFetch(endpoint, {
    method: 'PATCH',
    body: JSON.stringify({ values }),
  });
}

/**
 * Obtiene el esquema completo de una tabla.
 */
export async function fetchTableSchema(externalDbId: string, tableName: string): Promise<ITable> {
  const endpoint = `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/schema`;
  return apiFetch(endpoint);
}

/**
 * Obtiene solo las columnas (params) de una tabla.
 */
export async function fetchTableColumns(
  externalDbId: string,
  tableName: string
): Promise<{ name: string; alias?: string; type: string }[]> {
  const endpoint = `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}/columns`;
  return apiFetch(endpoint);
}

/**
 * Descarga la plantilla Excel para un parámetro dado.
 * Usa fetch directo (no apiFetch) porque la respuesta es un blob binario.
 */
export async function downloadTemplateFileForParamters(
  params: ParameterTemplateRequest
): Promise<void> {
  const locale = getLocaleTexts();
  const errorMessage =
    locale.pages.parameters.modal.ui?.downloadTemplateError ?? 'Error al descargar la plantilla';

  const { externalDbId, tableName, parameterName, parameterType, categories, discreteCount } =
    params;
  const query = buildQueryString({
    parameterName,
    parameterType,
    ...(categories && categories.length > 0 ? { categories: categories.join(',') } : {}),
    ...(discreteCount !== undefined ? { discreteCount: String(discreteCount) } : {}),
  });

  const url = `${TABLE_PARAMETER_TEMPLATE_PATH(externalDbId, tableName)}${query ? `?${query}` : ''}`;
  const response = await fetch(`${API_BASE_URL}${url}`, { credentials: 'include' });

  if (!response.ok) {
    throw new Error(errorMessage);
  }

  const blob = await response.blob();
  downloadBlobAsFile(blob, `${parameterName}_template.xlsx`);
}

/**
 * Descarga la plantilla Excel con TODOS los defaultParams de una tabla.
 */
export async function downloadAllParamsTemplate(
  externalDbId: string,
  tableName: string
): Promise<void> {
  const url = TABLE_ALL_PARAMS_TEMPLATE_PATH(externalDbId, tableName);
  const response = await fetch(`${API_BASE_URL}${url}`, { credentials: 'include' });

  if (!response.ok) {
    const locale = getLocaleTexts();
    const errorMessage =
      locale.pages.parameters.modal.ui.downloadTemplateError ?? 'Error al descargar la plantilla';
    throw new Error(errorMessage);
  }

  const blob = await response.blob();
  downloadBlobAsFile(blob, `${tableName}_params_template.xlsx`);
}

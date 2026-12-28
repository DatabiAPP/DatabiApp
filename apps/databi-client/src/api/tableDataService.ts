import { apiFetch, apiFetchBlob } from './apiClient';
import {
  TABLE_DATA_PATH,
  TABLE_PARAMETER_TEMPLATE_PATH,
  TABLE_ALL_PARAMS_TEMPLATE_PATH,
  TABLE_ROW_PARAMS_PATH,
  TABLE_PARAMETER_CELL_PATH,
  TABLE_PARAMETER_BATCH_PATH,
  TABLE_ROW_READ_PATH,
  TABLE_PARAM_SUGGESTIONS_PATH,
} from '@/config/api';
import { buildQueryString } from '@/lib/utils';
import { downloadBlobAsFile } from '@/lib/downloadFile';
import type { ITable, IPaginatedResponse, ITableDataRequest } from '@ikxvxn/databi-sharedtypes';
import type { IImportDateFilter, RequiredParameterStatus } from '@/types/tableViewer';

export type TableDataRequest = ITableDataRequest & {
  importDate?: IImportDateFilter;
  incompleteOnly?: boolean;
  missingRequiredParameter?: string;
};

export type TableDataResponse = IPaginatedResponse<Record<string, unknown>> & {
  requiredParameterStatus?: RequiredParameterStatus;
  customerTreeMaxDepth?: number;
};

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

export interface DataViewerParameterCellUpdateResult {
  status: 'updated' | 'rejected';
  recordId: string;
  parameterId: string;
  value?: unknown;
}

export interface DataViewerParameterBatchUpdateResult {
  status: 'updated' | 'rejected' | 'partial';
  parameterId: string;
  requestedCount: number;
  updatedCount: number;
  rejectedCount: number;
  failedCount: number;
  errors: { recordId?: string; code: string; message: string }[];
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
  params: TableDataRequest
): Promise<TableDataResponse> {
  const { externalDbId, tableName, importDate, ...queryParams } = params;
  const query = new URLSearchParams(buildQueryString(queryParams));
  if (importDate) {
    query.set('importDate', importDate.date);
    query.set('timeZone', importDate.timeZone);
  }
  const queryString = query.toString();
  const endpoint = `${TABLE_DATA_PATH}/${externalDbId}/${encodeURIComponent(tableName)}${
    queryString ? `?${queryString}` : ''
  }`;
  return apiFetch(endpoint);
}

export function recordTableRowRead(externalDbId: string, tableName: string, rowKey: string) {
  return apiFetch<{ accepted: boolean }>(TABLE_ROW_READ_PATH(externalDbId, tableName, rowKey), {
    method: 'POST',
  });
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

export async function updateDataViewerParameterCell(
  externalDbId: string,
  tableName: string,
  rowKey: string,
  parameterId: string,
  value: unknown
): Promise<DataViewerParameterCellUpdateResult> {
  return apiFetch(TABLE_PARAMETER_CELL_PATH(externalDbId, tableName, rowKey, parameterId), {
    method: 'PATCH',
    body: JSON.stringify({ value }),
  });
}

export async function updateDataViewerParameterBatch(
  externalDbId: string,
  tableName: string,
  parameterId: string,
  recordIds: string[],
  value: unknown,
  options?: {
    recordValues?: Record<string, unknown>;
    applyToAll?: boolean;
    excludedIds?: string[];
    search?: string;
    incompleteOnly?: boolean;
    missingRequiredParameter?: string;
  }
): Promise<DataViewerParameterBatchUpdateResult> {
  const payload: Record<string, unknown> = { value };
  if (options?.applyToAll) {
    payload.applyToAll = true;
    if (options.excludedIds?.length) payload.excludedIds = options.excludedIds;
    if (options.search?.trim()) payload.search = options.search.trim();
    if (options.incompleteOnly) payload.incompleteOnly = true;
    if (options.missingRequiredParameter) {
      payload.missingRequiredParameter = options.missingRequiredParameter;
    }
  } else {
    payload.recordIds = recordIds;
  }
  if (options?.recordValues && Object.keys(options.recordValues).length > 0) {
    payload.recordValues = options.recordValues;
  }
  return apiFetch(TABLE_PARAMETER_BATCH_PATH(externalDbId, tableName, parameterId), {
    method: 'POST',
    body: JSON.stringify(payload),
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
 */
export async function downloadTemplateFileForParamters(
  params: ParameterTemplateRequest
): Promise<void> {
  const { externalDbId, tableName, parameterName, parameterType, categories, discreteCount } =
    params;
  const query = buildQueryString({
    parameterName,
    parameterType,
    ...(categories && categories.length > 0 ? { categories: categories.join(',') } : {}),
    ...(discreteCount !== undefined ? { discreteCount: String(discreteCount) } : {}),
  });

  const url = `${TABLE_PARAMETER_TEMPLATE_PATH(externalDbId, tableName)}${query ? `?${query}` : ''}`;
  const blob = await apiFetchBlob(url);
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
  const blob = await apiFetchBlob(url);
  downloadBlobAsFile(blob, `${tableName}_params_template.xlsx`);
}

import { apiFetch } from './apiClient';
import { TABLE_DATA_PATH } from '@/config/api';
import { buildQueryString } from '@/lib/utils';
import type {
  ITable,
  IPaginationInfo,
  IPaginatedResponse,
  ITableDataRequest,
} from '@ikxvxn/databi-sharedtypes';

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

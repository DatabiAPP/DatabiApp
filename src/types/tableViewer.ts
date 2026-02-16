import type { IParam, IPaginationInfo } from '@ikxvxn/databi-sharedtypes';

export type { IPaginationInfo };

/**
 * Estado del visor de tablas en Redux.
 */
export interface TableViewerState {
  // Cache por tabla: Map<`${dbId}:${tableName}:${page}`, datos>
  tableCache: Record<
    string,
    {
      data: Record<string, unknown>[];
      pagination: IPaginationInfo;
      lastFetched: number; // timestamp
    }
  >;
  // Cache de schemas
  schemaCache: Record<string, IParam[]>;
  // Estado actual de visualización
  currentDbId: string | null;
  currentTableName: string | null;
  loading: boolean;
  error: string | null;
}

/**
 * Payload para cargar datos de una tabla.
 */
export interface FetchTableDataPayload {
  externalDbId: string;
  tableName: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
}

/**
 * Columna renderizable en la tabla.
 */
export interface TableColumn {
  key: string;
  label: string;
  type?: string;
}

/**
 * Resultado del hook useTableViewer.
 */
export interface UseTableViewerResult {
  // Datos
  data: Record<string, unknown>[];
  columns: TableColumn[];
  // Paginación
  page: number;
  totalPages: number;
  totalItems: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  // Timestamps
  lastFetched: number | null;
  lastSync: number | null;
  // Estado
  loading: boolean;
  error: string | null;
  // Acciones
  goToPage: (page: number) => void;
  nextPage: () => void;
  prevPage: () => void;
  refresh: () => void;
  search: (query: string) => void;
}

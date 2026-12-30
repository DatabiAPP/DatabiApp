import type { IParam, IPaginationInfo, VirtualPopulationMethod } from '@ikxvxn/databi-sharedtypes';
import type { ReactNode } from 'react';

export type { IPaginationInfo };

export interface IImportDateFilter {
  date: string;
  timeZone: string;
}

export interface RequiredParameterStatus {
  requiredParameterNames: string[];
  incompleteRowCount: number;
  missingRequiredParameterCounts?: Record<string, number>;
}

/**
 * Estado del visor de tablas en Redux.
 */
export interface TableViewerState {
  // Cache por tabla: Map<`${dbId}:${tableName}:${page}` o `${dbId}:${tableName}:${page}:${search}`, datos>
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
 * Columna renderizable en la tabla.
 */
export interface TableColumn {
  key: string;
  label: string;
  logicalExpression?: string;
  description?: string;
  headerAdornment?: string;
  type?: string;
  /** Ancho mínimo opcional (px) respetado al calcular el layout de columnas (p. ej. columnas con badges/pills). */
  minWidth?: number;
  /** Tope opcional (px) para el ancho ajustado inicial de la columna antes de distribuir espacio libre. */
  maxWidth?: number;
  /** Reduce el relleno vertical de celda (`h-[37px] py-0.5 align-middle`) cuando renderiza controles inline compactos. */
  compactCell?: boolean;
  populationMethod?: VirtualPopulationMethod;
  /** Cómo se escribe el valor al exportar (Excel, PDF): con símbolo de moneda, número o porcentaje. */
  exportFormat?: 'currency' | 'number' | 'percent';
  /** Métrica dentro de `_homeCurrency.values` que alimenta esta columna en filas de resumen consolidado. */
  homeCurrencyMetricKey?: string;
  exportValue?: (value: unknown, row: Record<string, unknown>) => string | number | boolean;
  render?: (value: unknown, row: Record<string, unknown>) => ReactNode;
}

/**
 * Resultado del hook useTableViewer.
 */
export interface UseTableViewerResult {
  appliedFilters?: {
    searchQuery: string;
    incompleteOnly?: boolean;
    missingRequiredParameter?: string;
  };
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
  lastSync: string | null;
  // Estado
  loading: boolean;
  error: string | null;
  keyField: string | null;
  searchQuery: string;
  requiredParameterStatus?: RequiredParameterStatus;
  customerTreeMaxDepth?: number;
  // Acciones
  goToPage: (page: number) => void;
  nextPage: () => void;
  prevPage: () => void;
  refresh: () => void;
  search: (query: string) => void;
}

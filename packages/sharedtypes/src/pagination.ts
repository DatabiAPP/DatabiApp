/**
 * Interfaces para paginación de consultas de datos
 */

/** Máximo de documentos por página permitido */
export const MAX_PAGE_SIZE = 100;

/** Tamaño de página por defecto */
export const DEFAULT_PAGE_SIZE = 20;

export interface IPaginatedRequest {
  page?: number; // Página actual (1-indexed)
  limit?: number; // Items por página (default: 20, max: 100)
  sortBy?: string; // Campo para ordenar
  sortOrder?: "asc" | "desc";
  search?: string; // Búsqueda general
}

export interface IPaginationInfo {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface IPaginatedResponse<T> {
  data: T[];
  pagination: IPaginationInfo;
}

/**
 * Parámetros para solicitar datos paginados de una tabla.
 * Usado tanto por el cliente (al enviar la request) como por el servidor (al recibirla).
 */
export interface ITableDataRequest extends IPaginatedRequest {
  externalDbId: string;
  tableName: string;
  searchColumns?: string[]; // Columnas donde buscar (opcional)
  importDate?: { date: string; timeZone: string };
}

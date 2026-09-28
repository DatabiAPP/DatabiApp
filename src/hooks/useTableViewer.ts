import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import {
  loadTableData,
  loadTableSchema,
  setCurrentTable,
  clearCurrentTable,
  invalidateCache,
  invalidateSearchCache,
  selectTableViewerLoading,
  selectTableViewerError,
  type IPaginationInfo,
} from '@/store/tableViewerSlice';
import type { TableColumn, UseTableViewerResult } from '@/types/tableViewer';
import type { IParam } from '@ikxvxn/databi-sharedtypes';
import { DEFAULT_PAGE_SIZE } from '@ikxvxn/databi-sharedtypes';
import { getFieldAliasForSource } from '@/i18n/sourceAliases';

export interface UseTableViewerOptions {
  externalDbId: string;
  tableName: string;
  sourceKey?: string | number;
  initialPage?: number;
  limit?: number;
}

// Cache key helpers (duplicados del slice para consistencia)
const getCacheKey = (
  dbId: string,
  tableName: string,
  page: number,
  limit: number,
  search?: string
) =>
  search
    ? `${dbId}:${tableName}:${page}:${limit}:${search}`
    : `${dbId}:${tableName}:${page}:${limit}`;

const getSchemaKey = (dbId: string, tableName: string) => `${dbId}:${tableName}`;

export function useTableViewer(options: UseTableViewerOptions): UseTableViewerResult {
  const {
    externalDbId,
    tableName,
    sourceKey,
    initialPage = 1,
    limit = DEFAULT_PAGE_SIZE,
  } = options;

  const dispatch = useAppDispatch();
  const loading = useAppSelector(selectTableViewerLoading);
  const error = useAppSelector(selectTableViewerError);
  const tableCache = useAppSelector((state) => state.tableViewer.tableCache);
  const schemaCache = useAppSelector((state) => state.tableViewer.schemaCache);

  // Estado local para página actual y búsqueda
  const [page, setPage] = useState(initialPage);
  const [searchQuery, setSearchQuery] = useState('');
  const lastPaginationRef = useRef<IPaginationInfo | null>(null);
  const lastLimitRef = useRef(limit);

  // Resetear a página 1 cuando cambia el límite (resize de ventana)
  useEffect(() => {
    if (lastLimitRef.current !== limit && limit > 0) {
      lastLimitRef.current = limit;
      setPage(1);
    }
  }, [limit]);

  // Datos cacheados actuales
  const cacheKey = getCacheKey(externalDbId, tableName, page, limit, searchQuery || undefined);
  const schemaKey = getSchemaKey(externalDbId, tableName);
  const tableData = tableCache[cacheKey] ?? null;
  const schema = schemaCache[schemaKey] ?? [];

  // Si ya tenemos el esquema pero no hay entrada de tabla en cache (null),
  // tratamos la vista como "loading" hasta que llegue la respuesta de datos.
  const effectiveLoading = loading || (schema.length > 0 && tableData === null);

  const lastFetched = tableData?.lastFetched ?? null;
  // Hay que revisarlo para usar lo del server
  const lastSync = lastFetched ?? null;

  // Establecer tabla actual al montar/cambiar
  useEffect(() => {
    if (!externalDbId || !tableName) return;

    dispatch(setCurrentTable({ dbId: externalDbId, tableName }));
    dispatch(loadTableSchema({ externalDbId, tableName }));

    return () => {
      dispatch(clearCurrentTable());
    };
  }, [dispatch, externalDbId, tableName]);

  // Cargar datos cuando cambia la página o búsqueda
  // Esperar a que limit > 0 (useDynamicPageSize inicia en 0 antes de medir el contenedor)
  useEffect(() => {
    if (!externalDbId || !tableName || limit <= 0) return;

    dispatch(
      loadTableData({
        externalDbId,
        tableName,
        page,
        limit,
        search: searchQuery || undefined,
      })
    );
  }, [dispatch, externalDbId, tableName, page, limit, searchQuery]);

  // Resetear página cuando cambia la tabla
  useEffect(() => {
    setPage(initialPage);
    setSearchQuery('');
    lastPaginationRef.current = null;
  }, [externalDbId, tableName, initialPage]);

  // Columnas derivadas del schema
  const columns: TableColumn[] = useMemo(() => {
    return schema.map((param: IParam) => ({
      key: param.name,
      label: getFieldAliasForSource(sourceKey, tableName, param.name, param.alias || param.name),
      type: param.type,
      populationMethod: param.populationMethod,
    }));
  }, [schema, sourceKey, tableName]);

  // Campo clave (isKey) de la tabla actual
  const keyField = useMemo(
    () => schema.find((p: IParam) => p.isKey === true)?.name ?? null,
    [schema]
  );

  // Datos de paginación - mantener últimos valores conocidos durante carga
  const currentPagination = tableData?.pagination ?? null;

  // Actualizar ref cuando llegan datos reales
  if (currentPagination) {
    lastPaginationRef.current = currentPagination;
  }

  // Usar paginación actual, o la última conocida como fallback estable
  const pagination: IPaginationInfo = currentPagination ??
    lastPaginationRef.current ?? {
      page,
      limit,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    };

  // Datos memoizados para evitar re-renders innecesarios
  const data = useMemo(() => tableData?.data ?? [], [tableData]);

  // Acciones
  const goToPage = useCallback((newPage: number) => {
    setPage(newPage);
  }, []);

  const nextPage = useCallback(() => {
    if (pagination.hasNextPage) {
      setPage((p) => p + 1);
    }
  }, [pagination.hasNextPage]);

  const prevPage = useCallback(() => {
    if (pagination.hasPrevPage) {
      setPage((p) => p - 1);
    }
  }, [pagination.hasPrevPage]);

  const refresh = useCallback(() => {
    if (!externalDbId || !tableName) return;

    // invalidateCache también limpia schemaCache; sin esto las columnas quedan vacías tras invalidar.
    dispatch(loadTableSchema({ externalDbId, tableName }));
    dispatch(
      loadTableData({
        externalDbId,
        tableName,
        page,
        limit,
        search: searchQuery || undefined,
      })
    );
  }, [dispatch, externalDbId, tableName, page, limit, searchQuery]);

  const search = useCallback(
    (query: string) => {
      // Si estábamos buscando y ahora limpiamos, invalidar cache de búsquedas
      if (searchQuery && !query) {
        dispatch(invalidateSearchCache({ dbId: externalDbId, tableName }));
      }
      setSearchQuery(query);
      setPage(1); // Reset a primera página al buscar
    },
    [searchQuery, dispatch, externalDbId, tableName]
  );

  return {
    data,
    columns,
    keyField,
    page,
    lastFetched,
    lastSync,
    totalPages: pagination.totalPages,
    totalItems: pagination.totalItems,
    hasNextPage: pagination.hasNextPage,
    hasPrevPage: pagination.hasPrevPage,
    loading: effectiveLoading,
    error,
    goToPage,
    nextPage,
    prevPage,
    refresh,
    search,
  };
}

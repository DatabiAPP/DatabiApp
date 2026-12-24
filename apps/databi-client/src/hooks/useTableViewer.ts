import { startTransition, useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { createSelector } from '@reduxjs/toolkit';
import { useAppDispatch, useAppSelector } from './useStore';
import {
  loadTableData,
  getTableCacheKey,
  loadTableSchema,
  setCurrentTable,
  clearCurrentTable,
  invalidateTableData,
  invalidateSearchCache,
  selectTableViewerError,
  type IPaginationInfo,
} from '@/store/tableViewerSlice';
import type { IImportDateFilter, TableColumn, UseTableViewerResult } from '@/types/tableViewer';
import type { IParam } from '@ikxvxn/databi-sharedtypes';
import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  DEFAULT_PAGE_SIZE,
  getTableValueAlias,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { getFieldAliasForSource, getValueAliasesForSource } from '@/i18n/sourceAliases';
import {
  getLogicalExpressionsByName,
  hasLogicalOperation,
  localizeLogicalExpression,
} from '@/lib/utils';
import { resolveOriginKey } from '@/config/visibleSchema';
import type { RootState } from '@/store/store';

export interface UseTableViewerOptions {
  externalDbId: string;
  tableName: string;
  sourceKey?: string | number;
  initialPage?: number;
  limit?: number;
  importDate?: IImportDateFilter;
  incompleteOnly?: boolean;
  missingRequiredParameter?: string;
  customerTree?: boolean;
  incremental?: boolean;
}

const getSchemaKey = (dbId: string, tableName: string) => `${dbId}:${tableName}`;
const EMPTY_SCHEMA: IParam[] = [];
const EMPTY_DATA: Record<string, unknown>[] = [];

export function useTableViewer(options: UseTableViewerOptions): UseTableViewerResult {
  const {
    externalDbId,
    tableName,
    sourceKey,
    initialPage = 1,
    limit = DEFAULT_PAGE_SIZE,
    importDate,
    incompleteOnly = false,
    missingRequiredParameter,
    customerTree,
    incremental = false,
  } = options;

  const dispatch = useAppDispatch();
  const error = useAppSelector(selectTableViewerError);

  // Estado local para página actual y búsqueda
  const [page, setPage] = useState(initialPage);
  const [searchQuery, setSearchQuery] = useState('');
  const searchQueryRef = useRef(searchQuery);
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
  const cacheKey = getTableCacheKey({
    externalDbId,
    tableName,
    page,
    limit,
    search: searchQuery || undefined,
    importDate,
    incompleteOnly: incompleteOnly || undefined,
    missingRequiredParameter,
    customerTree,
  });
  const schemaKey = getSchemaKey(externalDbId, tableName);
  const loading = useAppSelector((state) => Boolean(
    state.tableViewer.pendingData[cacheKey] || state.tableViewer.pendingSchemas[schemaKey]
  ));
  const tableData = useAppSelector((state) => state.tableViewer.tableCache[cacheKey] ?? null);
  const incrementalPageKeys = useMemo(() => {
    if (!incremental) return [];
    return Array.from({ length: page }, (_, index) => index + 1).map(pageNumber => {
      const pageKey = getTableCacheKey({
        externalDbId,
        tableName,
        page: pageNumber,
        limit,
        search: searchQuery || undefined,
        importDate,
        incompleteOnly: incompleteOnly || undefined,
        missingRequiredParameter,
        customerTree,
      });
      return pageKey;
    });
  }, [
    customerTree,
    externalDbId,
    importDate,
    incremental,
    incompleteOnly,
    limit,
    missingRequiredParameter,
    page,
    searchQuery,
    tableName,
  ]);
  const incrementalDataSelector = useMemo(() => {
    if (incrementalPageKeys.length === 0) {
      return () => EMPTY_DATA;
    }
    const pageSelectors = incrementalPageKeys.map(
      (pageKey) => (state: RootState) => state.tableViewer.tableCache[pageKey]?.data ?? EMPTY_DATA
    );
    return createSelector(pageSelectors, (...pages) => pages.flatMap(pageData => pageData));
  }, [incrementalPageKeys]);
  const incrementalData = useAppSelector(incrementalDataSelector);
  const schema = useAppSelector((state) => state.tableViewer.schemaCache[schemaKey] ?? EMPTY_SCHEMA);
  const tableLastSync = useAppSelector((state) =>
    state.dataSources?.items.find((source) => source.id === externalDbId)
      ?.tables?.find((table) => table.name === tableName)?.lastSync
  );
  const [presentedCacheKey, setPresentedCacheKey] = useState<string | null>(null);
  const hasTableData = tableData !== null;
  const hasSelection = Boolean(externalDbId && tableName && limit > 0);
  const presentationPending = presentedCacheKey !== cacheKey;

  const effectiveLoading = loading || (hasSelection && !error && (!hasTableData || presentationPending));

  useEffect(() => {
    setPresentedCacheKey(null);
  }, [cacheKey]);

  useEffect(() => {
    if (!hasSelection || !hasTableData || loading || error) return;

    let renderTimer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      renderTimer = setTimeout(() => {
        startTransition(() => setPresentedCacheKey(cacheKey));
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(renderTimer);
    };
  }, [cacheKey, hasSelection, hasTableData, loading, error]);

  const lastFetched = tableData?.lastFetched ?? null;
  const lastSync = tableLastSync ?? null;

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
        importDate,
        incompleteOnly: incompleteOnly || undefined,
        missingRequiredParameter,
        customerTree,
      })
    );
  }, [
    dispatch,
    externalDbId,
    tableName,
    page,
    limit,
    searchQuery,
    importDate,
    incompleteOnly,
    missingRequiredParameter,
    customerTree,
  ]);

  // Resetear página cuando cambia la tabla
  useEffect(() => {
    setPage(initialPage);
    setSearchQuery('');
    searchQueryRef.current = '';
    lastPaginationRef.current = null;
  }, [externalDbId, tableName, initialPage]);

  // Columnas derivadas del schema
  const columns: TableColumn[] = useMemo(() => {
    const origin = resolveOriginKey(sourceKey);
    const logicalExpressions = getLogicalExpressionsByName(
      origin,
      tableName,
      []
    );
    const valueAliases = getValueAliasesForSource(sourceKey, tableName);
    const result = schema.map<TableColumn>((param: IParam) => {
      const aliases = valueAliases?.[param.name];
      return {
        key: param.name,
        label:
          param.name === AMOUNT_IN_BASE_CURRENCY_FIELD && param.alias
            ? param.alias
            : getFieldAliasForSource(sourceKey, tableName, param.name, param.alias || param.name),
        logicalExpression: hasLogicalOperation(logicalExpressions.get(param.name))
          ? localizeLogicalExpression(logicalExpressions.get(param.name)!, sourceKey, tableName)
          : undefined,
        type: param.type,
        populationMethod: param.populationMethod,
        render: aliases
          ? (value: unknown) => getTableValueAlias(aliases, value) ?? String(value ?? '-')
          : undefined,
      };
    });
    if (result.length && origin === TypeOfOriginEnum.quickbooks_desktop && tableName === 'Customer') {
      result.unshift({
        key: 'customerHierarchy',
        label: getLocaleTexts().common.customerHierarchy,
        type: 'string',
      });
    }
    return result;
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

  const data = incremental ? incrementalData : presentationPending ? EMPTY_DATA : tableData?.data ?? EMPTY_DATA;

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

    dispatch(invalidateTableData({ dbId: externalDbId, tableName }));
    dispatch(
      loadTableData({
        externalDbId,
        tableName,
        page,
        limit,
        search: searchQuery || undefined,
        importDate,
        incompleteOnly: incompleteOnly || undefined,
        missingRequiredParameter,
        customerTree,
        force: true,
      })
    );
  }, [
    dispatch,
    externalDbId,
    tableName,
    page,
    limit,
    searchQuery,
    importDate,
    incompleteOnly,
    missingRequiredParameter,
    customerTree,
  ]);

  const search = useCallback(
    (query: string) => {
      // Si estábamos buscando y ahora limpiamos, invalidar cache de búsquedas
      if (searchQueryRef.current && !query) {
        dispatch(invalidateSearchCache({ dbId: externalDbId, tableName }));
      }
      searchQueryRef.current = query;
      setSearchQuery(query);
      setPage(1); // Reset a primera página al buscar
    },
    [dispatch, externalDbId, tableName]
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
    searchQuery,
    requiredParameterStatus: tableData?.requiredParameterStatus,
    customerTreeMaxDepth: tableData?.customerTreeMaxDepth,
    goToPage,
    nextPage,
    prevPage,
    refresh,
    search,
  };
}

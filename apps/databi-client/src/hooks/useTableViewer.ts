import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { createSelector } from '@reduxjs/toolkit';
import { useAppDispatch, useAppSelector } from './useStore';
import {
  loadTableData,
  getTableCacheKey,
  loadTableSchema,
  setCurrentTable,
  clearCurrentTable,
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
import { renderCustomerHierarchyCell } from '@/components/tableViewer/customerHierarchyCell';
import { formatPricingPercentage, formatPublicPriceFormula, isPricingPercentage } from '@/utils/pricingPercentage';

export interface UseTableViewerOptions {
  externalDbId: string;
  tableName: string;
  sourceKey?: string | number;
  initialPage?: number;
  initialSearchQuery?: string;
  limit?: number;
  importDate?: IImportDateFilter;
  incompleteOnly?: boolean;
  missingRequiredParameter?: string;
  customerTree?: boolean;
  incremental?: boolean;
  isolated?: boolean;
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
    initialSearchQuery = '',
    limit = DEFAULT_PAGE_SIZE,
    importDate,
    incompleteOnly = false,
    missingRequiredParameter,
    customerTree,
    incremental = false,
    isolated = false,
  } = options;

  const dispatch = useAppDispatch();
  const error = useAppSelector(selectTableViewerError);

  // Estado local para página actual y búsqueda
  const [page, setPage] = useState(initialPage);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const searchQueryRef = useRef(initialSearchQuery);
  const initialPageRef = useRef(initialPage);
  const initialSearchQueryRef = useRef(initialSearchQuery);
  initialPageRef.current = initialPage;
  initialSearchQueryRef.current = initialSearchQuery;
  const lastPaginationRef = useRef<IPaginationInfo | null>(null);
  const lastTableDataRef = useRef<{
    scope: string;
    data: Record<string, unknown>[];
    filters: { searchQuery: string; incompleteOnly?: boolean; missingRequiredParameter?: string };
  } | null>(null);
  const lastLimitRef = useRef(limit);
  const tableScope = externalDbId && tableName ? `${externalDbId}:${tableName}` : '';
  const activeScopeRef = useRef(tableScope);

  // Resetear a página 1 cuando cambia el límite (resize de ventana)
  useEffect(() => {
    if (lastLimitRef.current !== limit && limit > 0) {
      lastLimitRef.current = limit;
      setPage(1);
    }
  }, [limit]);

  // Datos cacheados actuales
  const cacheKey = useMemo(
    () =>
      getTableCacheKey({
        externalDbId,
        tableName,
        page,
        limit,
        search: searchQuery || undefined,
        importDate,
        incompleteOnly: incompleteOnly || undefined,
        missingRequiredParameter,
        customerTree,
      }),
    [
      customerTree,
      externalDbId,
      importDate,
      incompleteOnly,
      limit,
      missingRequiredParameter,
      page,
      searchQuery,
      tableName,
    ]
  );
  const schemaKey = getSchemaKey(externalDbId, tableName);
  const loading = useAppSelector((state) => Boolean(
    state.tableViewer.pendingData[cacheKey] || state.tableViewer.pendingSchemas[schemaKey]
  ));
  const tableData = useAppSelector((state) => state.tableViewer.tableCache[cacheKey] ?? null);
  const cacheInvalidationEpoch = useAppSelector(
    (state) => state.tableViewer.cacheInvalidationEpoch ?? 0
  );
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
  const hasTableData = tableData !== null;
  const hasSelection = Boolean(externalDbId && tableName && limit > 0);
  const previousResult =
    lastTableDataRef.current && lastTableDataRef.current.scope === tableScope
      ? lastTableDataRef.current
      : null;

  useEffect(() => {
    if (tableData && tableScope) {
      lastTableDataRef.current = {
        scope: tableScope,
        data: tableData.data,
        filters: { searchQuery, incompleteOnly, missingRequiredParameter },
      };
    }
  }, [tableData, tableScope, searchQuery, incompleteOnly, missingRequiredParameter]);

  const effectiveLoading = loading || (hasSelection && !error && !hasTableData);

  const lastFetched = tableData?.lastFetched ?? null;
  const lastSync = tableLastSync ?? null;

  // Establecer tabla actual al montar/cambiar
  useEffect(() => {
    if (!externalDbId || !tableName) return;

    if (!isolated) {
      dispatch(setCurrentTable({ dbId: externalDbId, tableName }));
    }
    dispatch(loadTableSchema({ externalDbId, tableName }));

    return () => {
      if (!isolated) {
        dispatch(clearCurrentTable());
      }
    };
  }, [dispatch, externalDbId, isolated, tableName]);

  // Cargar datos cuando cambia la página o búsqueda
  // Esperar a que limit > 0 (useDynamicPageSize inicia en 0 antes de medir el contenedor)
  useEffect(() => {
    if (!externalDbId || !tableName || limit <= 0) return;

    if (activeScopeRef.current !== tableScope) {
      activeScopeRef.current = tableScope;
      if (page !== initialPageRef.current || searchQuery !== initialSearchQueryRef.current) {
        return;
      }
    }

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
    tableScope,
    page,
    limit,
    searchQuery,
    importDate,
    incompleteOnly,
    missingRequiredParameter,
    customerTree,
    cacheInvalidationEpoch,
  ]);

  // Resetear página cuando cambia la tabla
  useEffect(() => {
    setPage(initialPageRef.current);
    setSearchQuery(initialSearchQueryRef.current);
    searchQueryRef.current = initialSearchQueryRef.current;
    lastPaginationRef.current = null;
    lastTableDataRef.current = null;
  }, [externalDbId, tableName]);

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
      const expression = param.logicalExpression ?? logicalExpressions.get(param.name);
      const publicPriceFormula = expression && param.name === 'publicPrice' &&
        origin === TypeOfOriginEnum.quickbooks_desktop && tableName === 'Items'
        ? formatPublicPriceFormula(expression)
        : undefined;
      return {
        key: param.name,
        label:
          param.name === AMOUNT_IN_BASE_CURRENCY_FIELD && param.alias
            ? param.alias
            : getFieldAliasForSource(sourceKey, tableName, param.name, param.alias || param.name),
        description: publicPriceFormula,
        logicalExpression: !publicPriceFormula && expression && hasLogicalOperation(expression)
          ? localizeLogicalExpression(expression, sourceKey, tableName)
          : undefined,
        type: param.type,
        populationMethod: param.populationMethod,
        render: aliases
          ? (value: unknown) => getTableValueAlias(aliases, value) ?? String(value ?? '-')
          : origin === TypeOfOriginEnum.quickbooks_desktop && tableName === 'Items' && isPricingPercentage(param.name)
            ? (value: unknown) => formatPricingPercentage(value) ?? String(value ?? '-')
            : undefined,
      };
    });
    if (result.length && origin === TypeOfOriginEnum.quickbooks_desktop && tableName === 'Customer') {
      result.unshift({
        key: 'customerHierarchy',
        label: getLocaleTexts().common.customerHierarchy,
        type: 'string',
        render: renderCustomerHierarchyCell,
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

  useEffect(() => {
    if (currentPagination) {
      lastPaginationRef.current = currentPagination;
    }
  }, [currentPagination]);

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

  const data = incremental
    ? incrementalData
    : hasTableData
      ? tableData.data
      : previousResult?.data ?? EMPTY_DATA;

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
    appliedFilters: tableData ? { searchQuery, incompleteOnly, missingRequiredParameter } : previousResult?.filters,
    requiredParameterStatus: tableData?.requiredParameterStatus,
    customerTreeMaxDepth: tableData?.customerTreeMaxDepth,
    goToPage,
    nextPage,
    prevPage,
    refresh,
    search,
  };
}

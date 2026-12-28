import { createSlice, createAsyncThunk, createSelector, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { fetchTableData, fetchTableSchema } from '@/api/tableDataService';
import type { IParam, IPaginationInfo, ITableDataRequest } from '@ikxvxn/databi-sharedtypes';
import { stableSerializeQuery } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { clearSession, restoreSession, setSelectedCompany, clearSelectedCompany, setSession } from './authSlice';
import type { IImportDateFilter, RequiredParameterStatus } from '@/types/tableViewer';

export type { IPaginationInfo };

// TTL para cache (5 minutos)
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
/** Cache por fuente, tabla y consulta completa, con TTL y limite por separado para datos y esquema.
 * Los request IDs impiden que una respuesta invalidada vuelva a poblar el cache. */
export interface TableDataCacheRequest extends ITableDataRequest {
  importDate?: IImportDateFilter;
  incompleteOnly?: boolean;
  missingRequiredParameter?: string;
  filters?: Record<string, unknown>;
  force?: boolean;
}

/** Normaliza defaults y ordena propiedades; force refresca pero no crea otra identidad de consulta. */
export function getTableCacheKey(params: TableDataCacheRequest): string {
  const { externalDbId, tableName, ...query } = params;
  delete query.force;
  const normalized = {
    ...query,
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    search: params.search ?? '',
    sortOrder: params.sortOrder ?? 'asc',
  };
  return `${externalDbId}:${tableName}:${stableSerializeQuery(normalized)}`;
}

/** El esquema depende de fuente y tabla, no de filtros, pagina ni busqueda. */
const getSchemaKey = (dbId: string, tableName: string) => `${dbId}:${tableName}`;

// Estado inicial
interface TableCacheEntry {
  data: Record<string, unknown>[];
  pagination: IPaginationInfo;
  requiredParameterStatus?: RequiredParameterStatus;
  customerTreeMaxDepth?: number;
  lastFetched: number;
}

interface TableViewerState {
  tableCache: Record<string, TableCacheEntry>;
  cacheInvalidationEpoch: number;
  schemaCache: Record<string, IParam[]>;
  schemaFetchedAt: Record<string, number>;
  pendingData: Record<string, string>;
  pendingSchemas: Record<string, string>;
  currentDbId: string | null;
  currentTableName: string | null;
  selectedCompanyId: string | null;
  loading: boolean;
  error: string | null;
}

const initialState: TableViewerState = {
  tableCache: {},
  cacheInvalidationEpoch: 0,
  schemaCache: {},
  schemaFetchedAt: {},
  pendingData: {},
  pendingSchemas: {},
  currentDbId: null,
  currentTableName: null,
  selectedCompanyId: null,
  loading: false,
  error: null,
};

// Async Thunks

interface LoadTableDataResult {
  data: Record<string, unknown>[];
  pagination: IPaginationInfo;
  requiredParameterStatus?: RequiredParameterStatus;
  customerTreeMaxDepth?: number;
  fromCache: boolean;
  cacheKey: string;
}

export const loadTableData = createAsyncThunk<
  LoadTableDataResult,
  TableDataCacheRequest,
  { state: RootState; rejectValue: string }
>(
  'tableViewer/loadTableData',
  async (params, { getState, rejectWithValue }) => {
    try {
      const state = getState();
      const cacheKey = getTableCacheKey(params);
      const cached = state.tableViewer.tableCache[cacheKey];

      // Verificar cache válido
      if (!params.force && cached && Date.now() - cached.lastFetched < CACHE_TTL_MS) {
        return {
          data: cached.data,
          pagination: cached.pagination,
          requiredParameterStatus: cached.requiredParameterStatus,
          customerTreeMaxDepth: cached.customerTreeMaxDepth,
          fromCache: true,
          cacheKey,
        };
      }

      const request = { ...params };
      delete request.force;
      const response = await fetchTableData(request);
      return {
        data: response.data,
        pagination: response.pagination,
        requiredParameterStatus: response.requiredParameterStatus,
        customerTreeMaxDepth: response.customerTreeMaxDepth,
        fromCache: false,
        cacheKey,
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : getLocaleTexts().common.errors.loadData;
      return rejectWithValue(message);
    }
  },
  {
    condition: (params, { getState }) => {
      if (params.force) return true;
      const { pendingData, tableCache } = getState().tableViewer;
      const cacheKey = getTableCacheKey(params);
      if (pendingData[cacheKey]) return false;
      const cached = tableCache[cacheKey];
      if (cached && Date.now() - cached.lastFetched < CACHE_TTL_MS) return false;
      return true;
    },
  }
);

interface LoadTableSchemaResult {
  params: IParam[];
  fromCache: boolean;
  schemaKey: string;
}

export const loadTableSchema = createAsyncThunk<
  LoadTableSchemaResult,
  { externalDbId: string; tableName: string; force?: boolean },
  { state: RootState; rejectValue: string }
>(
  'tableViewer/loadTableSchema',
  async ({ externalDbId, tableName, force }, { getState, rejectWithValue }) => {
    try {
      const state = getState();
      const schemaKey = getSchemaKey(externalDbId, tableName);
      const cached = state.tableViewer.schemaCache[schemaKey];

      if (
        !force &&
        cached &&
        Date.now() - (state.tableViewer.schemaFetchedAt[schemaKey] ?? 0) < CACHE_TTL_MS
      ) {
        return { params: cached, fromCache: true, schemaKey };
      }

      const table = await fetchTableSchema(externalDbId, tableName);
      return { params: table.params ?? [], fromCache: false, schemaKey };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : getLocaleTexts().common.errors.loadSchema;
      return rejectWithValue(message);
    }
  },
  {
    condition: (params, { getState }) => {
      if (params.force) return true;
      const { pendingSchemas, schemaCache, schemaFetchedAt } = getState().tableViewer;
      const schemaKey = getSchemaKey(params.externalDbId, params.tableName);
      if (pendingSchemas[schemaKey]) return false;
      const cached = schemaCache[schemaKey];
      if (cached && Date.now() - (schemaFetchedAt[schemaKey] ?? 0) < CACHE_TTL_MS) return false;
      return true;
    },
  }
);

/** Deriva loading de todas las peticiones pendientes, no de la ultima respuesta. */
function updateLoading(state: TableViewerState) {
  state.loading =
    Object.keys(state.pendingData).length > 0 || Object.keys(state.pendingSchemas).length > 0;
}

/** Elimina entradas expiradas y luego las mas antiguas para respetar el limite de memoria. */
function pruneCache(state: TableViewerState) {
  for (const [key, entry] of Object.entries(state.tableCache)) {
    if (Date.now() - entry.lastFetched >= CACHE_TTL_MS) delete state.tableCache[key];
  }
  const dataKeys = Object.keys(state.tableCache).sort(
    (left, right) => state.tableCache[left].lastFetched - state.tableCache[right].lastFetched
  );
  for (const key of dataKeys.slice(0, Math.max(0, dataKeys.length - CACHE_MAX_ENTRIES)))
    delete state.tableCache[key];
  const activeSchemaKey = state.currentDbId && state.currentTableName
    ? getSchemaKey(state.currentDbId, state.currentTableName)
    : null;
  const schemaKeys = Object.keys(state.schemaCache).sort((left, right) => {
    if (left === activeSchemaKey) return 1;
    if (right === activeSchemaKey) return -1;
    return (state.schemaFetchedAt[left] ?? 0) - (state.schemaFetchedAt[right] ?? 0);
  });
  for (const [index, key] of schemaKeys.entries()) {
    if (
      index < schemaKeys.length - CACHE_MAX_ENTRIES ||
      (key !== activeSchemaKey && Date.now() - (state.schemaFetchedAt[key] ?? 0) >= CACHE_TTL_MS)
    ) {
      delete state.schemaCache[key];
      delete state.schemaFetchedAt[key];
    }
  }
}

// Slice
const tableViewerSlice = createSlice({
  name: 'tableViewer',
  initialState,
  reducers: {
    setCurrentTable(state, action: PayloadAction<{ dbId: string; tableName: string }>) {
      state.currentDbId = action.payload.dbId;
      state.currentTableName = action.payload.tableName;
    },
    clearCurrentTable(state) {
      state.currentDbId = null;
      state.currentTableName = null;
    },
    invalidateCache(state, action: PayloadAction<{ dbId: string; tableName?: string }>) {
      const { dbId, tableName } = action.payload;
      const prefix = tableName ? `${dbId}:${tableName}:` : `${dbId}:`;

      Object.keys(state.tableCache).forEach((key) => {
        if (key.startsWith(prefix)) {
          delete state.tableCache[key];
        }
      });
      for (const key of Object.keys(state.pendingData)) {
        if (key.startsWith(prefix)) delete state.pendingData[key];
      }

      if (tableName) {
        delete state.schemaCache[`${dbId}:${tableName}`];
        delete state.schemaFetchedAt[`${dbId}:${tableName}`];
        delete state.pendingSchemas[`${dbId}:${tableName}`];
      } else {
        Object.keys(state.schemaCache).forEach((key) => {
          if (key.startsWith(`${dbId}:`)) {
            delete state.schemaCache[key];
            delete state.schemaFetchedAt[key];
          }
        });
        for (const key of Object.keys(state.pendingSchemas)) {
          if (key.startsWith(`${dbId}:`)) delete state.pendingSchemas[key];
        }
      }
      state.cacheInvalidationEpoch += 1;
      updateLoading(state);
    },
    invalidateSearchCache(state, action: PayloadAction<{ dbId: string; tableName: string }>) {
      const { dbId, tableName } = action.payload;
      const prefix = `${dbId}:${tableName}:`;

      Object.keys(state.tableCache).forEach((key) => {
        if (key.startsWith(prefix) && JSON.parse(key.slice(prefix.length)).search) {
          delete state.tableCache[key];
        }
      });
      for (const key of Object.keys(state.pendingData)) {
        if (key.startsWith(prefix) && JSON.parse(key.slice(prefix.length)).search)
          delete state.pendingData[key];
      }
      updateLoading(state);
    },
    // Invalida solo las filas cacheadas (no el schema/isKey), para refrescar datos
    // tras editar una fila sin romper el keyField/columnas de la tabla.
    invalidateTableData(state, action: PayloadAction<{ dbId: string; tableName: string }>) {
      const { dbId, tableName } = action.payload;
      const prefix = `${dbId}:${tableName}:`;

      Object.keys(state.tableCache).forEach((key) => {
        if (key.startsWith(prefix)) {
          delete state.tableCache[key];
        }
      });
      for (const key of Object.keys(state.pendingData)) {
        if (key.startsWith(prefix)) delete state.pendingData[key];
      }
      state.cacheInvalidationEpoch += 1;
      updateLoading(state);
    },
    invalidateTableNameCache(state, action: PayloadAction<{ tableName: string }>) {
      const { tableName } = action.payload;
      const matchesTable = (key: string) => {
        const firstSeparator = key.indexOf(':');
        const secondSeparator = key.indexOf(':', firstSeparator + 1);
        return (
          firstSeparator >= 0 &&
          secondSeparator > firstSeparator &&
          key.slice(firstSeparator + 1, secondSeparator) === tableName
        );
      };

      for (const key of Object.keys(state.tableCache)) {
        if (matchesTable(key)) delete state.tableCache[key];
      }
      for (const key of Object.keys(state.pendingData)) {
        if (matchesTable(key)) delete state.pendingData[key];
      }
      state.cacheInvalidationEpoch += 1;
      updateLoading(state);
    },
    invalidateAllTableData(state) {
      state.tableCache = {};
      state.schemaCache = {};
      state.pendingData = {};
      state.pendingSchemas = {};
      state.cacheInvalidationEpoch += 1;
      updateLoading(state);
    },
    updateCachedRow(
      state,
      action: PayloadAction<{
        dbId: string;
        tableName: string;
        keyField: string;
        rowKey: string;
        values: Record<string, unknown>;
      }>
    ) {
      const { dbId, tableName, keyField, rowKey, values } = action.payload;
      const prefix = `${dbId}:${tableName}:`;

      Object.entries(state.tableCache).forEach(([key, entry]) => {
        if (!key.startsWith(prefix)) return;
        entry.data = entry.data.map((row) => {
          if (String(row[keyField]) !== rowKey) return row;
          return {
            ...row,
            virtualParams: {
              ...(row.virtualParams as Record<string, unknown> | undefined),
              ...values,
            },
          };
        });
      });
    },
    updateCachedRows(
      state,
      action: PayloadAction<{
        dbId: string;
        tableName: string;
        keyField: string;
        updates: Array<{ rowKey: string; values: Record<string, unknown> }>;
      }>
    ) {
      const { dbId, tableName, keyField, updates } = action.payload;
      if (updates.length === 0) return;
      const prefix = `${dbId}:${tableName}:`;
      const valuesByKey = new Map(updates.map((u) => [u.rowKey, u.values]));

      Object.entries(state.tableCache).forEach(([key, entry]) => {
        if (!key.startsWith(prefix)) return;
        entry.data = entry.data.map((row) => {
          const patch = valuesByKey.get(String(row[keyField]));
          if (!patch) return row;
          return {
            ...row,
            virtualParams: {
              ...(row.virtualParams as Record<string, unknown> | undefined),
              ...patch,
            },
          };
        });
      });
    },
    replaceCachedParameterValue(
      state,
      action: PayloadAction<{
        dbId: string;
        tableName: string;
        parameterName: string;
        oldValue: string;
        newValue: string;
      }>
    ) {
      const { dbId, tableName, parameterName, oldValue, newValue } = action.payload;
      const prefix = `${dbId}:${tableName}:`;

      Object.entries(state.tableCache).forEach(([key, entry]) => {
        if (!key.startsWith(prefix)) return;
        entry.data = entry.data.map(row => {
          const virtualParams = row.virtualParams as Record<string, unknown> | undefined;
          const currentValue = virtualParams?.[parameterName];
          if (typeof currentValue !== 'string' || currentValue.trim() !== oldValue) {
            return row;
          }
          return {
            ...row,
            virtualParams: {
              ...virtualParams,
              [parameterName]: newValue,
            },
          };
        });
      });
    },
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // loadTableData
      .addCase(loadTableData.pending, (state, action) => {
        state.pendingData[getTableCacheKey(action.meta.arg)] = action.meta.requestId;
        updateLoading(state);
        state.error = null;
      })
      .addCase(loadTableData.fulfilled, (state, action) => {
        const key = getTableCacheKey(action.meta.arg);
        if (state.pendingData[key] !== action.meta.requestId) return;
        delete state.pendingData[key];
        updateLoading(state);
        if (!action.payload.fromCache) {
          state.tableCache[action.payload.cacheKey] = {
            data: action.payload.data,
            pagination: action.payload.pagination,
            requiredParameterStatus: action.payload.requiredParameterStatus,
            customerTreeMaxDepth: action.payload.customerTreeMaxDepth,
            lastFetched: Date.now(),
          };
          pruneCache(state);
        }
      })
      .addCase(loadTableData.rejected, (state, action) => {
        const key = getTableCacheKey(action.meta.arg);
        if (state.pendingData[key] !== action.meta.requestId) return;
        delete state.pendingData[key];
        updateLoading(state);
        state.error = action.payload ?? getLocaleTexts().common.errors.unknown;
      })
      // loadTableSchema
      .addCase(loadTableSchema.pending, (state, action) => {
        state.pendingSchemas[
          getSchemaKey(action.meta.arg.externalDbId, action.meta.arg.tableName)
        ] = action.meta.requestId;
        updateLoading(state);
      })
      .addCase(loadTableSchema.fulfilled, (state, action) => {
        const key = getSchemaKey(action.meta.arg.externalDbId, action.meta.arg.tableName);
        if (state.pendingSchemas[key] !== action.meta.requestId) return;
        delete state.pendingSchemas[key];
        updateLoading(state);
        if (!action.payload.fromCache) {
          state.schemaCache[action.payload.schemaKey] = action.payload.params;
          state.schemaFetchedAt[action.payload.schemaKey] = Date.now();
          pruneCache(state);
        }
      })
      .addCase(loadTableSchema.rejected, (state, action) => {
        const key = getSchemaKey(action.meta.arg.externalDbId, action.meta.arg.tableName);
        if (state.pendingSchemas[key] !== action.meta.requestId) return;
        delete state.pendingSchemas[key];
        updateLoading(state);
        state.error = action.payload ?? getLocaleTexts().common.errors.unknown;
      })
      .addCase(clearSession, () => initialState)
      .addCase(setSession, () => initialState)
      .addCase(restoreSession, (_state, action) => ({
        ...initialState,
        selectedCompanyId: action.payload.selectedCompanyId,
      }))
      .addCase(setSelectedCompany, (state, action) => {
        if (state.selectedCompanyId === action.payload) return;
        if (
          state.selectedCompanyId === null &&
          Object.keys(state.tableCache).length === 0 &&
          Object.keys(state.schemaCache).length === 0 &&
          Object.keys(state.pendingData).length === 0 &&
          Object.keys(state.pendingSchemas).length === 0
        ) {
          state.selectedCompanyId = action.payload;
          return;
        }
        return { ...initialState, selectedCompanyId: action.payload };
      })
      .addCase(clearSelectedCompany, () => initialState);
  },
});

// Actions
export const {
  setCurrentTable,
  clearCurrentTable,
  invalidateCache,
  invalidateSearchCache,
  invalidateTableData,
  invalidateAllTableData,
  invalidateTableNameCache,
  updateCachedRow,
  updateCachedRows,
  replaceCachedParameterValue,
  clearError,
} = tableViewerSlice.actions;

// Selectors memoizados
export const selectTableViewerLoading = (state: RootState) => state.tableViewer.loading;
export const selectTableViewerError = (state: RootState) => state.tableViewer.error;

export const selectCurrentTableData = createSelector(
  [
    (state: RootState) => state.tableViewer.tableCache,
    (state: RootState) => state.tableViewer.currentDbId,
    (state: RootState) => state.tableViewer.currentTableName,
    (_state: RootState, page: number) => page,
    (_state: RootState, _page: number, limit: number) => limit,
    (_state: RootState, _page: number, _limit: number, search?: string) => search,
  ],
  (cache, dbId, tableName, page, limit, search) => {
    if (!dbId || !tableName) return null;
    const key = getTableCacheKey({ externalDbId: dbId, tableName, page, limit, search });
    return cache[key] ?? null;
  }
);

export const selectCurrentSchema = createSelector(
  [
    (state: RootState) => state.tableViewer.schemaCache,
    (state: RootState) => state.tableViewer.currentDbId,
    (state: RootState) => state.tableViewer.currentTableName,
  ],
  (cache, dbId, tableName) => {
    if (!dbId || !tableName) return [];
    return cache[`${dbId}:${tableName}`] ?? [];
  }
);

export const selectSchemaByKey = createSelector(
  [
    (state: RootState) => state.tableViewer.schemaCache,
    (_state: RootState, schemaKey: string) => schemaKey,
  ],
  (cache, schemaKey) => cache[schemaKey] ?? []
);

export default tableViewerSlice.reducer;

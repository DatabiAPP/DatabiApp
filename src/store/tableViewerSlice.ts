import { createSlice, createAsyncThunk, createSelector, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { fetchTableData, fetchTableSchema } from '@/api/tableDataService';
import type { IParam, IPaginationInfo, ITableDataRequest } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';

export type { IPaginationInfo };

// TTL para cache (5 minutos)
const CACHE_TTL_MS = 5 * 60 * 1000;

// Helpers para cache keys
// Los cache keys incluyen limit para evitar conflictos cuando cambia pageSize
// Formato: dbId:tableName:page:limit o dbId:tableName:page:limit:search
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

// Estado inicial
interface TableCacheEntry {
  data: Record<string, unknown>[];
  pagination: IPaginationInfo;
  lastFetched: number;
}

interface TableViewerState {
  tableCache: Record<string, TableCacheEntry>;
  schemaCache: Record<string, IParam[]>;
  currentDbId: string | null;
  currentTableName: string | null;
  loading: boolean;
  error: string | null;
}

const initialState: TableViewerState = {
  tableCache: {},
  schemaCache: {},
  currentDbId: null,
  currentTableName: null,
  loading: false,
  error: null,
};

// Async Thunks

interface LoadTableDataResult {
  data: Record<string, unknown>[];
  pagination: IPaginationInfo;
  fromCache: boolean;
  cacheKey: string;
}

export const loadTableData = createAsyncThunk<
  LoadTableDataResult,
  ITableDataRequest,
  { state: RootState; rejectValue: string }
>('tableViewer/loadTableData', async (params, { getState, rejectWithValue }) => {
  try {
    const state = getState();
    const cacheKey = getCacheKey(
      params.externalDbId,
      params.tableName,
      params.page ?? 1,
      params.limit ?? 20,
      params.search
    );
    const cached = state.tableViewer.tableCache[cacheKey];

    // Verificar cache válido
    if (cached && Date.now() - cached.lastFetched < CACHE_TTL_MS) {
      return {
        data: cached.data,
        pagination: cached.pagination,
        fromCache: true,
        cacheKey,
      };
    }

    const response = await fetchTableData(params);
    return {
      data: response.data,
      pagination: response.pagination,
      fromCache: false,
      cacheKey,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : getLocaleTexts().common.errors.loadData;
    return rejectWithValue(message);
  }
});

interface LoadTableSchemaResult {
  params: IParam[];
  fromCache: boolean;
  schemaKey: string;
}

export const loadTableSchema = createAsyncThunk<
  LoadTableSchemaResult,
  { externalDbId: string; tableName: string },
  { state: RootState; rejectValue: string }
>(
  'tableViewer/loadTableSchema',
  async ({ externalDbId, tableName }, { getState, rejectWithValue }) => {
    try {
      const state = getState();
      const schemaKey = getSchemaKey(externalDbId, tableName);
      const cached = state.tableViewer.schemaCache[schemaKey];

      if (cached) {
        return { params: cached, fromCache: true, schemaKey };
      }

      const table = await fetchTableSchema(externalDbId, tableName);
      return { params: table.params ?? [], fromCache: false, schemaKey };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : getLocaleTexts().common.errors.loadSchema;
      return rejectWithValue(message);
    }
  }
);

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
      const prefix = tableName ? `${dbId}:${tableName}` : dbId;

      Object.keys(state.tableCache).forEach((key) => {
        if (key.startsWith(prefix)) {
          delete state.tableCache[key];
        }
      });

      if (tableName) {
        delete state.schemaCache[`${dbId}:${tableName}`];
      } else {
        Object.keys(state.schemaCache).forEach((key) => {
          if (key.startsWith(dbId)) {
            delete state.schemaCache[key];
          }
        });
      }
    },
    invalidateSearchCache(state, action: PayloadAction<{ dbId: string; tableName: string }>) {
      const { dbId, tableName } = action.payload;
      const prefix = `${dbId}:${tableName}:`;

      // Eliminar solo cache keys con 4 segmentos (búsquedas)
      Object.keys(state.tableCache).forEach((key) => {
        if (key.startsWith(prefix) && key.split(':').length === 4) {
          delete state.tableCache[key];
        }
      });
    },
    // Invalida solo las filas cacheadas (no el schema/isKey), para refrescar datos
    // tras editar una fila sin romper el keyField/columnas de la tabla.
    invalidateTableData(state, action: PayloadAction<{ dbId: string; tableName: string }>) {
      const { dbId, tableName } = action.payload;
      const prefix = `${dbId}:${tableName}`;

      Object.keys(state.tableCache).forEach((key) => {
        if (key.startsWith(prefix)) {
          delete state.tableCache[key];
        }
      });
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
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // loadTableData
      .addCase(loadTableData.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadTableData.fulfilled, (state, action) => {
        state.loading = false;
        if (!action.payload.fromCache) {
          state.tableCache[action.payload.cacheKey] = {
            data: action.payload.data,
            pagination: action.payload.pagination,
            lastFetched: Date.now(),
          };
        }
      })
      .addCase(loadTableData.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload ?? getLocaleTexts().common.errors.unknown;
      })
      // loadTableSchema
      .addCase(loadTableSchema.pending, (state) => {
        state.loading = true;
      })
      .addCase(loadTableSchema.fulfilled, (state, action) => {
        state.loading = false;
        if (!action.payload.fromCache) {
          state.schemaCache[action.payload.schemaKey] = action.payload.params;
        }
      })
      .addCase(loadTableSchema.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload ?? getLocaleTexts().common.errors.unknown;
      });
  },
});

// Actions
export const {
  setCurrentTable,
  clearCurrentTable,
  invalidateCache,
  invalidateSearchCache,
  invalidateTableData,
  updateCachedRow,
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
    const key = getCacheKey(dbId, tableName, page, limit, search);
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

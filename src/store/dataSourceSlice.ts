import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { apiFetch, ApiError } from '@/api/apiClient';
import { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { mockDataSources } from '@/mockups/dataSources';
import { COMPANY_PATH, EXTERNAL_DBS_PATH } from '@/config/api';
import { getLocaleTexts } from '@/i18n';
import { formatOrigin } from '@/utils/formatOrigin';
import { toEnumValue, toEnumKey, getStoredCurrentCompanyId } from '@/lib/utils';
import { selectCurrentCompanyId } from './authSlice';

export const DATA_SOURCE_TTL_MS = 60_000;
const ACTIVE_REQUEST_TIMEOUT_MS = 30_000;
type DataSourceFetchError = { message: string; status?: number };
type FetchDataSourcesArg = string | { companyId?: string; force?: boolean } | undefined;

// Tipo normalizado con typeOfOrigin siempre como número
export type NormalizedDataSource = Omit<IExternalDbClient, 'typeOfOrigin'> & {
  typeOfOrigin: number;
};

// Selector: items con typeOfOrigin normalizado a número
export const selectNormalizedDataSources = createSelector(
  [(state: RootState) => state.dataSources.items],
  (items: IExternalDbClient[]): NormalizedDataSource[] =>
    items.map((ds) => ({
      ...ds,
      typeOfOrigin: toEnumValue(TypeOfOriginEnum, ds.typeOfOrigin, -1),
    }))
);

// Selector: mapa de orígenes únicos
export const selectOriginTypeMap = createSelector(
  [selectNormalizedDataSources],
  (items: NormalizedDataSource[]) => {
    const map = new Map<number, string>();
    for (const ds of items) {
      if (ds.typeOfOrigin < 0 || map.has(ds.typeOfOrigin)) continue;

      const enumKey = toEnumKey(TypeOfOriginEnum, ds.typeOfOrigin);
      if (enumKey) {
        map.set(ds.typeOfOrigin, formatOrigin(enumKey));
      }
    }
    return map;
  }
);

// Async thunk
// TODO: Con notificaciones de cambios, invalidar/refrescar desde ese evento.
export const fetchDataSources = createAsyncThunk<
  { companyId: string; items: IExternalDbClient[] },
  FetchDataSourcesArg,
  { rejectValue: DataSourceFetchError }
>(
  'dataSources/fetchDataSources',
  async (arg: FetchDataSourcesArg, { getState, rejectWithValue }) => {
    try {
      const companyId = typeof arg === 'string' ? arg : arg?.companyId;
      const companyIdFromStore = selectCurrentCompanyId(getState() as RootState);
      const resolvedCompanyId = companyId ?? companyIdFromStore ?? getStoredCurrentCompanyId();

      if (!resolvedCompanyId) {
        return rejectWithValue({
          message: getLocaleTexts().common.errors.loadDataSources,
        });
      }

      const endpoint = `${COMPANY_PATH}/${resolvedCompanyId}${EXTERNAL_DBS_PATH}`;
      const data = await apiFetch<IExternalDbClient[]>(endpoint);
      return {
        companyId: resolvedCompanyId,
        items: [...data, ...mockDataSources] as IExternalDbClient[],
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : getLocaleTexts().common.errors.loadDataSources;
      return rejectWithValue({
        message,
        status: error instanceof ApiError ? error.status : undefined,
      });
    }
  },
  {
    condition: (arg, { getState }) => {
      const state = getState() as RootState;
      const companyId = typeof arg === 'string' ? arg : arg?.companyId;
      const force = typeof arg === 'object' && arg?.force === true;
      const resolvedCompanyId = companyId ?? selectCurrentCompanyId(state);
      const {
        loadedAt,
        loadedCompanyId,
        activeRequestId,
        activeRequestCompanyId,
        activeRequestStartedAt,
      } = state.dataSources;

      const hasRecentActiveRequest =
        activeRequestId !== null &&
        activeRequestCompanyId === resolvedCompanyId &&
        activeRequestStartedAt !== undefined &&
        Date.now() - activeRequestStartedAt < ACTIVE_REQUEST_TIMEOUT_MS;

      if (!resolvedCompanyId || (hasRecentActiveRequest && !force)) {
        return false;
      }

      if (force) return true;

      return !(
        loadedCompanyId === resolvedCompanyId &&
        loadedAt !== null &&
        Date.now() - loadedAt < DATA_SOURCE_TTL_MS
      );
    },
  }
);

// Slice
const dataSourceSlice = createSlice({
  name: 'dataSources',
  initialState: {
    items: [] as IExternalDbClient[],
    loading: false,
    error: null as string | null,
    loadedAt: null as number | null,
    loadedCompanyId: null as string | null,
    activeRequestId: null as string | null,
    activeRequestCompanyId: null as string | null,
    activeRequestStartedAt: undefined as number | undefined,
  },
  reducers: {
    addDataSource(state, action) {
      state.items.push(action.payload);
    },
    updateDataSource(state, action) {
      const index = state.items.findIndex((ds) => ds.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = { ...state.items[index], ...action.payload };
      }
    },
    removeDataSource(state, action) {
      const id = action.payload as string;
      state.items = state.items.filter((ds) => ds.id !== id);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDataSources.pending, (state, action) => {
        // Revalidación en segundo plano: no ocultar datos ya cargados.
        state.loading = state.items.length === 0;
        state.error = null;
        state.activeRequestId = action.meta.requestId;
        state.activeRequestCompanyId =
          typeof action.meta.arg === 'string'
            ? action.meta.arg
            : (action.meta.arg?.companyId ?? null);
        state.activeRequestStartedAt = Date.now();
      })
      .addCase(fetchDataSources.fulfilled, (state, action) => {
        if (state.activeRequestId !== action.meta.requestId) return;
        state.loading = false;
        state.items = action.payload.items;
        state.loadedAt = Date.now();
        state.loadedCompanyId = action.payload.companyId;
        state.activeRequestId = null;
        state.activeRequestCompanyId = null;
        state.activeRequestStartedAt = undefined;
      })
      .addCase(fetchDataSources.rejected, (state, action) => {
        if (state.activeRequestId !== action.meta.requestId) return;
        state.loading = false;
        state.error =
          (action.payload as DataSourceFetchError | undefined)?.message ??
          getLocaleTexts().common.errors.unknown;
        state.activeRequestId = null;
        state.activeRequestCompanyId = null;
        state.activeRequestStartedAt = undefined;
      });
  },
});

export const { addDataSource, updateDataSource } = dataSourceSlice.actions;
export default dataSourceSlice.reducer;
export const { removeDataSource } = dataSourceSlice.actions;

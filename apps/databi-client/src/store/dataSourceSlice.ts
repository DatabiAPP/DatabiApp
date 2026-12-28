import { createSlice, createAsyncThunk, createSelector, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { ApiError } from '@/api/apiClient';
import { getCompanyDataSources } from '@/api/externalDbService';
import type { DataSourceDetailResponse, DataSourceListItem } from '@ikxvxn/databi-sharedtypes';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';
import { formatOrigin } from '@/utils/formatOrigin';
import { toEnumValue, toEnumKey, getStoredCurrentCompanyId } from '@/lib/utils';
import {
  clearSelectedCompany,
  clearSession,
  restoreSession,
  setSession,
  selectCurrentCompanyId,
  setSelectedCompany,
} from './authSlice';

export const DATA_SOURCE_TTL_MS = 60_000;
const ACTIVE_REQUEST_TIMEOUT_MS = 30_000;
type DataSourceFetchError = { message: string; status?: number };
type FetchDataSourcesArg = string | { companyId?: string; force?: boolean } | undefined;

function getRequestedCompanyId(arg: FetchDataSourcesArg): string | undefined {
  return typeof arg === 'string' ? arg : arg?.companyId;
}

function shouldForceFetch(arg: FetchDataSourcesArg): boolean {
  return typeof arg !== 'string' && arg?.force === true;
}

// Tipo normalizado con typeOfOrigin siempre como número
export type NormalizedDataSource = Omit<DataSourceListItem, 'typeOfOrigin'> & {
  typeOfOrigin: number;
};

// Selector: items con typeOfOrigin normalizado a número
export const selectNormalizedDataSources = createSelector(
  [(state: RootState) => state.dataSources.items],
  (items: DataSourceListItem[]): NormalizedDataSource[] =>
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
  { companyId: string; items: DataSourceListItem[] },
  FetchDataSourcesArg,
  { rejectValue: DataSourceFetchError }
>(
  'dataSources/fetchDataSources',
  async (request: FetchDataSourcesArg, { getState, rejectWithValue }) => {
    try {
      const companyIdFromStore = selectCurrentCompanyId(getState() as RootState);
      const requestedCompanyId = getRequestedCompanyId(request);
      const resolvedCompanyId =
        requestedCompanyId ?? companyIdFromStore ?? getStoredCurrentCompanyId();

      if (!resolvedCompanyId) {
        return rejectWithValue({
          message: getLocaleTexts().common.errors.loadDataSources,
        });
      }

      const data = await getCompanyDataSources(resolvedCompanyId);
      return {
        companyId: resolvedCompanyId,
        items: data,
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
    condition: (request, { getState }) => {
      const state = getState() as RootState;
      const resolvedCompanyId =
        getRequestedCompanyId(request) ?? selectCurrentCompanyId(state);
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

      if (!resolvedCompanyId || hasRecentActiveRequest) {
        return false;
      }

      if (shouldForceFetch(request)) return true;

      return !(
        loadedCompanyId === resolvedCompanyId &&
        loadedAt !== null &&
        Date.now() - loadedAt < DATA_SOURCE_TTL_MS
      );
    },
  }
);

const initialDataSourceState = {
  items: [] as DataSourceListItem[],
  loading: false,
  error: null as string | null,
  loadedAt: null as number | null,
  loadedCompanyId: null as string | null,
  activeRequestId: null as string | null,
  activeRequestCompanyId: null as string | null,
  activeRequestStartedAt: undefined as number | undefined,
  activeModalDataSourceId: null as string | null,
};

// Slice
const dataSourceSlice = createSlice({
  name: 'dataSources',
  initialState: initialDataSourceState,
  reducers: {
    setActiveDataSourceModal(state, action: PayloadAction<string | null>) {
      state.activeModalDataSourceId = action.payload;
    },
    addDataSource(state, action: PayloadAction<DataSourceListItem>) {
      state.items.push(action.payload);
    },
    updateDataSource(state, action: PayloadAction<DataSourceDetailResponse>) {
      const index = state.items.findIndex((ds) => ds.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = { ...state.items[index], ...action.payload };
      }
    },
    removeDataSource(state, action) {
      const id = action.payload as string;
      state.items = state.items.filter((ds) => ds.id !== id);
    },
    invalidateDataSources(state) {
      state.loadedAt = null;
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
          getRequestedCompanyId(action.meta.arg) ?? state.activeRequestCompanyId;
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
        state.loadedAt = null;
        state.error =
          (action.payload as DataSourceFetchError | undefined)?.message ??
          getLocaleTexts().common.errors.unknown;
        state.activeRequestId = null;
        state.activeRequestCompanyId = null;
        state.activeRequestStartedAt = undefined;
      })
      .addCase(clearSession, () => initialDataSourceState)
      .addCase(setSession, () => initialDataSourceState)
      .addCase(restoreSession, (state, action) => {
        if (
          action.payload.selectedCompanyId &&
          state.loadedCompanyId === action.payload.selectedCompanyId
        ) {
          return;
        }
        return initialDataSourceState;
      })
      .addCase(clearSelectedCompany, () => initialDataSourceState)
      .addCase(setSelectedCompany, (state, action) => {
        if (
          state.loadedCompanyId === action.payload ||
          state.activeRequestCompanyId === action.payload ||
          (state.loadedCompanyId === null && state.activeRequestCompanyId === null && state.items.length === 0)
        ) {
          return;
        }
        return initialDataSourceState;
      });
  },
});

export const {
  addDataSource,
  updateDataSource,
  setActiveDataSourceModal,
  invalidateDataSources,
} = dataSourceSlice.actions;
export default dataSourceSlice.reducer;
export const { removeDataSource } = dataSourceSlice.actions;

import { createSlice, createAsyncThunk, createSelector, type PayloadAction } from '@reduxjs/toolkit';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { getVirtualParamsByExternalDbs } from '@/api/virtualParamService';
import type { RootState } from './store';
import {
  clearSelectedCompany,
  clearSession,
  restoreSession,
  setSelectedCompany,
  setSession,
} from './authSlice';

const PARAMETER_TTL_MS = 120_000;

interface ParameterState {
  items: VirtualParam[];
  loading: boolean;
  error: string | null;
  loadedAt: number | null;
  loadedExternalDbIds: string[];
  loadedTablesByKey: Record<string, true>;
  selectedCompanyId: string | null;
  activeRequestId: string | null;
  invalidationEpoch: number;
}

const initialState: ParameterState = {
  items: [],
  loading: false,
  error: null,
  loadedAt: null,
  loadedExternalDbIds: [],
  loadedTablesByKey: {},
  selectedCompanyId: null,
  activeRequestId: null,
  invalidationEpoch: 0,
};
export const fetchParameters = createAsyncThunk(
  'parameter/fetchAll',
  async (externalDbIds: string[], { rejectWithValue }) => {
    try {
      return await getVirtualParamsByExternalDbs(externalDbIds);
    } catch (error: unknown) {
      return rejectWithValue(error instanceof Error ? error.message : 'Error al cargar parámetros');
    }
  },
  {
    condition: (externalDbIds, { getState }) => {
      const state = getState() as RootState;
      const { loading, loadedAt, loadedExternalDbIds } = state.parameter;
      const requestedIds = [...externalDbIds].sort();
      const cachedIds = [...loadedExternalDbIds].sort();
      const sameSources =
        requestedIds.length === cachedIds.length &&
        requestedIds.every((id, index) => id === cachedIds[index]);

      if (loading || requestedIds.length === 0) return false;
      return !(sameSources && loadedAt !== null && Date.now() - loadedAt < PARAMETER_TTL_MS);
    },
  }
);

const parameterSlice = createSlice({
  name: 'parameter',
  initialState,
  reducers: {
    addParameter(state, action: PayloadAction<VirtualParam>) {
      const index = state.items.findIndex((item) => item.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = action.payload;
      } else {
        state.items.push(action.payload);
      }
    },
    updateParameter(state, action: PayloadAction<VirtualParam>) {
      const index = state.items.findIndex((item) => item.id === action.payload.id);
      if (index !== -1) {
        state.items[index] = action.payload;
      }
    },
    removeParameter(state, action: PayloadAction<string>) {
      state.items = state.items.filter((item) => item.id !== action.payload);
    },
    upsertTableParameters(
      state,
      action: PayloadAction<{
        externalDbId: string;
        tableName: string;
        items: VirtualParam[];
      }>
    ) {
      const { externalDbId, tableName, items } = action.payload;
      const remaining = state.items.filter(
        (item) => !(item.externalDbId === externalDbId && item.tableName === tableName)
      );
      state.items = [...remaining, ...items];
      state.loadedTablesByKey[`${externalDbId}:${tableName}`] = true;
    },
    invalidateParameters(state) {
      state.loadedAt = null;
      state.loadedExternalDbIds = [];
      state.loadedTablesByKey = {};
      state.invalidationEpoch += 1;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchParameters.pending, (state, action) => {
        // Revalidación en segundo plano: no ocultar datos ya cargados.
        state.loading = state.items.length === 0;
        state.error = null;
        state.activeRequestId = action.meta.requestId;
      })
      .addCase(fetchParameters.fulfilled, (state, action) => {
        if (state.activeRequestId !== action.meta.requestId) return;
        state.loading = false;
        state.activeRequestId = null;
        state.items = action.payload;
        state.loadedAt = Date.now();
        state.loadedExternalDbIds = action.meta.arg;
        for (const item of action.payload) {
          state.loadedTablesByKey[`${item.externalDbId}:${item.tableName}`] = true;
        }
      })
      .addCase(fetchParameters.rejected, (state, action) => {
        if (state.activeRequestId !== action.meta.requestId) return;
        state.loading = false;
        state.activeRequestId = null;
        state.error = action.payload as string;
      })
      .addCase(clearSession, () => initialState)
      .addCase(setSession, () => initialState)
      .addCase(restoreSession, (_state, action) => ({
        ...initialState,
        selectedCompanyId: action.payload.selectedCompanyId,
      }))
      .addCase(clearSelectedCompany, () => initialState)
      .addCase(setSelectedCompany, (state, action) => {
        if (state.selectedCompanyId === action.payload) return;
        if (state.selectedCompanyId === null && state.items.length === 0) {
          state.selectedCompanyId = action.payload;
          state.loadedTablesByKey = {};
          return;
        }
        return { ...initialState, selectedCompanyId: action.payload };
      });
  },
});

export const {
  addParameter,
  updateParameter,
  removeParameter,
  upsertTableParameters,
  invalidateParameters,
} = parameterSlice.actions;

const EMPTY_PARAMETERS: VirtualParam[] = [];

// Selectors
export const selectAllParameters = (state: { parameter: ParameterState }) => state.parameter.items;
export const selectParametersLoading = (state: { parameter: ParameterState }) =>
  state.parameter.loading;
export const selectParametersError = (state: { parameter: ParameterState }) =>
  state.parameter.error;

export const selectParameterById = (state: { parameter: ParameterState }, id: string) =>
  state.parameter.items.find((item) => item.id === id);

export const selectAreParametersLoadedForDb = (
  state: { parameter?: ParameterState },
  externalDbId: string
): boolean =>
  Boolean(
    externalDbId &&
      state.parameter?.loadedAt !== null &&
      state.parameter?.loadedAt !== undefined &&
      state.parameter.loadedExternalDbIds?.includes(externalDbId)
  );

export const selectAreParametersLoadedForTable = (
  state: { parameter?: ParameterState },
  externalDbId: string,
  tableName: string
): boolean =>
  Boolean(
    externalDbId &&
      tableName &&
      (selectAreParametersLoadedForDb(state, externalDbId) ||
        state.parameter?.loadedTablesByKey?.[`${externalDbId}:${tableName}`])
  );

export const selectParametersByTable = createSelector(
  [
    (state: { parameter?: ParameterState }) => state.parameter?.items ?? EMPTY_PARAMETERS,
    (_state: { parameter?: ParameterState }, externalDbId: string) => externalDbId,
    (_state: { parameter?: ParameterState }, _externalDbId: string, tableName: string) => tableName,
  ],
  (items, externalDbId, tableName): VirtualParam[] => {
    if (!externalDbId || !tableName) return EMPTY_PARAMETERS;
    const filtered = items.filter(
      (item) => item.externalDbId === externalDbId && item.tableName === tableName
    );
    return filtered.length > 0 ? filtered : EMPTY_PARAMETERS;
  }
);

export default parameterSlice.reducer;

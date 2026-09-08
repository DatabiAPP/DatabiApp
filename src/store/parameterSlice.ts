import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { getVirtualParamsByExternalDb } from '@/api/virtualParamService';
import type { RootState } from './store';

const PARAMETER_TTL_MS = 120_000;

interface ParameterState {
  items: VirtualParam[];
  loading: boolean;
  error: string | null;
  loadedAt: number | null;
  loadedExternalDbIds: string[];
}

const initialState: ParameterState = {
  items: [],
  loading: false,
  error: null,
  loadedAt: null,
  loadedExternalDbIds: [],
};
export const fetchParameters = createAsyncThunk(
  'parameter/fetchAll',
  async (externalDbIds: string[], { rejectWithValue }) => {
    try {
      const results = await Promise.all(
        externalDbIds.map((id) => getVirtualParamsByExternalDb(id))
      );
      return results.flat();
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
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchParameters.pending, (state) => {
        // Revalidación en segundo plano: no ocultar datos ya cargados.
        state.loading = state.items.length === 0;
        state.error = null;
      })
      .addCase(fetchParameters.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
        state.loadedAt = Date.now();
        state.loadedExternalDbIds = action.meta.arg;
      })
      .addCase(fetchParameters.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { addParameter, updateParameter, removeParameter } = parameterSlice.actions;

// Selectors
export const selectAllParameters = (state: { parameter: ParameterState }) => state.parameter.items;
export const selectParametersLoading = (state: { parameter: ParameterState }) =>
  state.parameter.loading;
export const selectParametersError = (state: { parameter: ParameterState }) =>
  state.parameter.error;

export const selectParameterById = (state: { parameter: ParameterState }, id: string) =>
  state.parameter.items.find((item) => item.id === id);

export default parameterSlice.reducer;

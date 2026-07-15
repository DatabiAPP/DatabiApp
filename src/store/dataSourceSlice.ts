import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { apiFetch } from '@/api/apiClient';
import { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { mockDataSources } from '@/mockups/dataSources';
import { COMPANY_PATH, EXTERNAL_DBS_PATH } from '@/config/api';
import { getLocaleTexts } from '@/i18n';
import { formatOrigin } from '@/utils/formatOrigin';
import { toEnumValue, toEnumKey, getStoredCurrentCompanyId } from '@/lib/utils';
import { selectCurrentCompanyId } from './authSlice';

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
export const fetchDataSources = createAsyncThunk(
  'dataSources/fetchDataSources',
  async (companyId: string | undefined, { getState, rejectWithValue }) => {
    try {
      const companyIdFromStore = selectCurrentCompanyId(getState() as RootState);
      const resolvedCompanyId = companyId ?? companyIdFromStore ?? getStoredCurrentCompanyId();

      if (!resolvedCompanyId) {
        return rejectWithValue(getLocaleTexts().common.errors.loadDataSources);
      }

      const endpoint = `${COMPANY_PATH}/${resolvedCompanyId}${EXTERNAL_DBS_PATH}`;
      const data = await apiFetch<IExternalDbClient[]>(endpoint);
      return [...data, ...mockDataSources] as IExternalDbClient[];
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : getLocaleTexts().common.errors.loadDataSources;
      return rejectWithValue(message);
    }
  }
);

// Slice
const dataSourceSlice = createSlice({
  name: 'dataSources',
  initialState: {
    items: [] as IExternalDbClient[],
    loading: true,
    error: null as string | null,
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
      .addCase(fetchDataSources.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDataSources.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchDataSources.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) ?? getLocaleTexts().common.errors.unknown;
      });
  },
});

export const { addDataSource, updateDataSource } = dataSourceSlice.actions;
export default dataSourceSlice.reducer;
export const { removeDataSource } = dataSourceSlice.actions;

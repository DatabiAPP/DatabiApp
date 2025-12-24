import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { apiFetch } from '@/api/apiClient';
import { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { mockDataSources } from '@/mockups/dataSources';
import { COMPANY_PATH, COMPANY_ID, EXTERNAL_DBS_PATH } from '@/config/api';
import { formatOrigin } from '@/utils/formatOrigin';

// Selector
export const selectOriginTypeMap = createSelector(
  [(state: RootState) => state.dataSources.items],
  (items: IExternalDbClient[]) => {
    const map = new Map<number, string>();
    const enumObj = TypeOfOriginEnum as unknown as Record<string, string | number>;
    for (const ds of items) {
      let keyNum: number | undefined;
      let label = '';

      if (typeof ds.typeOfOrigin === 'string' && enumObj[ds.typeOfOrigin] !== undefined) {
        keyNum = Number(enumObj[ds.typeOfOrigin]);
        label = formatOrigin(ds.typeOfOrigin);
      } else {
        const foundKey = (Object.keys(enumObj) as string[]).find(
          (k) => String(enumObj[k]) === String(ds.typeOfOrigin)
        );
        if (foundKey) {
          keyNum = Number(enumObj[foundKey]);
          label = formatOrigin(foundKey);
        }
      }

      if (keyNum !== undefined && !Number.isNaN(keyNum) && !map.has(keyNum)) {
        map.set(keyNum, label);
      }
    }
    return map;
  }
);

// Async thunk
export const fetchDataSources = createAsyncThunk(
  'dataSources/fetchDataSources',
  async (companyId: string, { rejectWithValue }) => {
    try {
      const endpoint = `${COMPANY_PATH}/${COMPANY_ID}${EXTERNAL_DBS_PATH}`;
      const data = await apiFetch(endpoint);
      return [...data, ...mockDataSources] as IExternalDbClient[];
    } catch (error: any) {
      return rejectWithValue(error.message || 'Error fetching data sources');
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
        state.error = action.error.message || 'Error';
      });
  },
});

export const { addDataSource } = dataSourceSlice.actions;
export default dataSourceSlice.reducer;

import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from './store';
import { formatOrigin } from '@/utils/formatOrigin';

export const selectOriginTypeMap = createSelector(
  [(state: RootState) => state.dataSources.items],
  (items: DataSource[]) => {
    const map = new Map<string, string>();
    for (const ds of items) {
      if (!map.has(ds.typeOfOrigin)) {
        map.set(ds.typeOfOrigin, formatOrigin(ds.typeOfOrigin));
      }
    }
    return map;
  }
);
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { apiFetch } from '@/api/apiClient';
import type { DataSource } from '@/config/pagesSchema';
import { mockDataSources } from '@/mockups/dataSources';
import { API_BASE_URL } from '@/config/api';
import { COMPANY_PATH, COMPANY_ID, EXTERNAL_DBS_PATH } from '@/config/api';

export const fetchDataSources = createAsyncThunk(
  'dataSources/fetchDataSources',
  async (companyId: string, { rejectWithValue }) => {
    try {
      const endpoint = `${API_BASE_URL}${COMPANY_PATH}/${COMPANY_ID}${EXTERNAL_DBS_PATH}`;
      const data = await apiFetch(endpoint);
      return data as DataSource[];
    } catch (error: any) {
      return rejectWithValue(error.message || 'Error fetching data sources');
    }
  }
);

const dataSourceSlice = createSlice({
  name: 'dataSources',
  initialState: {
    items: [...mockDataSources] as DataSource[],
    loading: false,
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

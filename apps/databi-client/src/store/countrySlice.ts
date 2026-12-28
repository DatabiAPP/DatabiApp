import { createAsyncThunk, createSelector, createSlice } from '@reduxjs/toolkit';
import type { Country } from '@ikxvxn/databi-sharedtypes';
import { getCountries } from '@/api/countryService';

interface CountryState {
  items: Country[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

const initialState: CountryState = {
  items: [],
  loading: false,
  loaded: false,
  error: null,
};

export const fetchCountries = createAsyncThunk(
  'countries/fetchCountries',
  async (_, { rejectWithValue }) => {
    try {
      return await getCountries();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'countries-load-failed');
    }
  },
  {
    condition: (_, { getState }) => {
      const { countries } = getState() as { countries: CountryState };
      return !countries.loading && !countries.loaded;
    },
  }
);

const countrySlice = createSlice({
  name: 'countries',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCountries.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCountries.fulfilled, (state, action) => {
        state.loading = false;
        state.loaded = true;
        state.items = action.payload;
      })
      .addCase(fetchCountries.rejected, (state, action) => {
        state.loading = false;
        state.error = String(action.payload ?? 'countries-load-failed');
      });
  },
});

export const selectCountries = (state: { countries: CountryState }) => state.countries.items;
export const selectCountriesLoading = (state: { countries: CountryState }) =>
  state.countries.loading;
export const selectCountriesLoaded = (state: { countries: CountryState }) => state.countries.loaded;
export const selectCountriesError = (state: { countries: CountryState }) => state.countries.error;

const selectCountryMap = createSelector(
  [selectCountries],
  (items) => new Map(items.map((country) => [country.code, country.name]))
);

export const selectCountryNameByCode = (
  state: { countries: CountryState },
  code: string | null | undefined
): string | undefined => (code ? selectCountryMap(state).get(code) : undefined);

export default countrySlice.reducer;

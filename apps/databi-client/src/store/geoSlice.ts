import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { RootState } from './store';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';
import {
  getProvinciasList,
  getCantonsByProvincia,
  getDistritosByCanton,
  getDistritoAncestry,
  type IGeoAncestry,
} from '@/api/geoService';
import { getLocaleTexts } from '@/i18n';
import { TIMING } from '@/config/timing';

/**
 * Aplica un delay mínimo para UX (evitar flickering de spinner)
 */
async function applyMinDelay(startTime: number, minMs = TIMING.MIN_ACTION_DELAY_MS / 2) {
  const elapsed = Date.now() - startTime;
  if (elapsed < minMs) {
    await new Promise((r) => setTimeout(r, minMs - elapsed));
  }
}

interface GeoState {
  provincias: IProvincia[];
  cantones: ICanton[];
  distritos: IDistrito[];
  loadingProvincias: boolean;
  loadingCantones: boolean;
  loadingDistritos: boolean;
  error: string | null;
  errorPointer: number | null; // 1=provincias, 2=cantones, 3=distritos
  selectedProvincia: number | null;
  selectedCanton: number | null;
  cantonsByProvincia: Record<number, ICanton[]>;
  distritosByCanton: Record<number, IDistrito[]>;
  distritoAncestry: Record<number, IGeoAncestry>;
  loadingAncestryFor: Record<number, boolean>;
}

const initialState: GeoState = {
  provincias: [],
  cantones: [],
  distritos: [],
  loadingProvincias: false,
  loadingCantones: false,
  loadingDistritos: false,
  error: null,
  errorPointer: null,
  selectedProvincia: null,
  selectedCanton: null,
  cantonsByProvincia: {},
  distritosByCanton: {},
  distritoAncestry: {},
  loadingAncestryFor: {},
};

// Thunks
export const fetchProvinciasList = createAsyncThunk(
  'geo/fetchProvinciasList',
  async (_, { rejectWithValue }) => {
    const startTime = Date.now();
    try {
      const data = await getProvinciasList();
      await applyMinDelay(startTime);
      return data;
    } catch {
      await applyMinDelay(startTime);
      const t = getLocaleTexts();
      return rejectWithValue(t.pages?.register?.errors?.geoConnectionError);
    }
  }
);

export const fetchCantonsByProvincia = createAsyncThunk(
  'geo/fetchCantonsByProvincia',
  async (idProvincia: number, { rejectWithValue }) => {
    const startTime = Date.now();
    try {
      const data = await getCantonsByProvincia(idProvincia);
      await applyMinDelay(startTime);
      return data;
    } catch {
      await applyMinDelay(startTime);
      const t = getLocaleTexts();
      return rejectWithValue(t.pages?.register?.errors?.geoConnectionError);
    }
  }
);

export const fetchDistritosByCanton = createAsyncThunk(
  'geo/fetchDistritosByCanton',
  async (idCanton: number, { rejectWithValue }) => {
    const startTime = Date.now();
    try {
      const data = await getDistritosByCanton(idCanton);
      await applyMinDelay(startTime);
      return data;
    } catch {
      await applyMinDelay(startTime);
      const t = getLocaleTexts();
      return rejectWithValue(t.pages?.register?.errors?.geoConnectionError);
    }
  }
);

/** Resuelve provincia/cantón de un distrito (lookup inverso), cacheado por idDistrito. */
export const fetchDistritoAncestry = createAsyncThunk<
  { idDistrito: number; ancestry: IGeoAncestry | null },
  number,
  { state: RootState }
>('geo/fetchDistritoAncestry', async (idDistrito, { getState }) => {
  const cached = getState().geo.distritoAncestry[idDistrito];
  if (cached) return { idDistrito, ancestry: cached };

  const ancestry = await getDistritoAncestry(idDistrito);
  return { idDistrito, ancestry };
});

const geoSlice = createSlice({
  name: 'geo',
  initialState,
  reducers: {
    setSelectedProvincia(state, action) {
      if (state.selectedProvincia === action.payload) return;
      state.selectedProvincia = action.payload;
      state.selectedCanton = null;
      state.cantones = state.cantonsByProvincia[action.payload] || [];
      state.distritos = [];
    },
    setSelectedCanton(state, action) {
      if (state.selectedCanton === action.payload) return;
      state.selectedCanton = action.payload;
      state.distritos = state.distritosByCanton[action.payload] || [];
    },
    resetGeo(state) {
      state.provincias = [];
      state.cantones = [];
      state.distritos = [];
      state.selectedProvincia = null;
      state.selectedCanton = null;
      state.error = null;
      state.errorPointer = null;
    },
  },
  extraReducers: (builder) => {
    // Provincias
    builder
      .addCase(fetchProvinciasList.pending, (state) => {
        state.loadingProvincias = true;
        state.error = null;
        state.errorPointer = null;
      })
      .addCase(fetchProvinciasList.fulfilled, (state, action) => {
        state.loadingProvincias = false;
        state.provincias = action.payload;
      })
      .addCase(fetchProvinciasList.rejected, (state, action) => {
        state.loadingProvincias = false;
        state.errorPointer = 1;
        state.error = action.payload as string;
      });

    // Cantones
    builder
      .addCase(fetchCantonsByProvincia.pending, (state) => {
        state.loadingCantones = true;
        state.error = null;
        state.errorPointer = null;
      })
      .addCase(fetchCantonsByProvincia.fulfilled, (state, action) => {
        state.loadingCantones = false;
        state.cantones = action.payload;
        state.cantonsByProvincia[action.meta.arg] = action.payload;
      })
      .addCase(fetchCantonsByProvincia.rejected, (state, action) => {
        state.loadingCantones = false;
        state.error = action.payload as string;
        state.errorPointer = 2;
        state.cantones = [];
      });

    // Distritos
    builder
      .addCase(fetchDistritosByCanton.pending, (state) => {
        state.loadingDistritos = true;
        state.error = null;
        state.errorPointer = null;
      })
      .addCase(fetchDistritosByCanton.fulfilled, (state, action) => {
        state.loadingDistritos = false;
        state.distritos = action.payload;
        state.distritosByCanton[action.meta.arg] = action.payload;
      })
      .addCase(fetchDistritosByCanton.rejected, (state, action) => {
        state.loadingDistritos = false;
        state.error = action.payload as string;
        state.errorPointer = 3;
        state.distritos = [];
      });

    // Ancestry (lookup inverso de distrito)
    builder
      .addCase(fetchDistritoAncestry.pending, (state, action) => {
        state.loadingAncestryFor[action.meta.arg] = true;
      })
      .addCase(fetchDistritoAncestry.fulfilled, (state, action) => {
        state.loadingAncestryFor[action.payload.idDistrito] = false;
        if (action.payload.ancestry) {
          state.distritoAncestry[action.payload.idDistrito] = action.payload.ancestry;
        }
      })
      .addCase(fetchDistritoAncestry.rejected, (state, action) => {
        state.loadingAncestryFor[action.meta.arg] = false;
      });
  },
});

export const { setSelectedProvincia, setSelectedCanton, resetGeo } = geoSlice.actions;

// Selectors
export const selectProvincias = (state: RootState) => state.geo.provincias;
export const selectCantones = (state: RootState) => state.geo.cantones;
export const selectDistritos = (state: RootState) => state.geo.distritos;
export const selectLoadingProvincias = (state: RootState) => state.geo.loadingProvincias;
export const selectLoadingCantones = (state: RootState) => state.geo.loadingCantones;
export const selectLoadingDistritos = (state: RootState) => state.geo.loadingDistritos;
export const selectGeoError = (state: RootState) => state.geo.error;
export const selectGeoErrorPointer = (state: RootState) => state.geo.errorPointer;
export const selectSelectedProvincia = (state: RootState) => state.geo.selectedProvincia;
export const selectSelectedCanton = (state: RootState) => state.geo.selectedCanton;
export const selectDistritoAncestryMap = (state: RootState) => state.geo.distritoAncestry;
export const selectLoadingAncestryFor = (state: RootState) => state.geo.loadingAncestryFor;
export const selectCantonsByProvincia = (state: RootState) => state.geo.cantonsByProvincia;
export const selectDistritosByCanton = (state: RootState) => state.geo.distritosByCanton;

export default geoSlice.reducer;

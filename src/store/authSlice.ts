import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';
import type { RootState } from './store';

interface AuthState {
  session: AuthSession | null;
  selectedCompanyId: string | null;
}

const initialState: AuthState = {
  session: null,
  selectedCompanyId: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setSession(state, action: PayloadAction<AuthSession>) {
      state.session = action.payload;
    },
    clearSession(state) {
      state.session = null;
      state.selectedCompanyId = null;
    },
    setSelectedCompany(state, action: PayloadAction<string>) {
      state.selectedCompanyId = action.payload;
    },
    clearSelectedCompany(state) {
      state.selectedCompanyId = null;
    },
  },
});

export const { setSession, clearSession, setSelectedCompany, clearSelectedCompany } = authSlice.actions;

export const selectSession = (state: RootState) => state.auth.session;
export const selectIsAuthenticated = (state: RootState) => state.auth.session !== null;
export const selectCurrentUser = (state: RootState) => state.auth.session?.user ?? null;
export const selectSelectedCompanyId = (state: RootState) => state.auth.selectedCompanyId;

export default authSlice.reducer;

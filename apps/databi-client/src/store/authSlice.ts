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
    restoreSession(state, action: PayloadAction<{ session: AuthSession; selectedCompanyId: string | null }>) {
      state.session = action.payload.session;
      state.selectedCompanyId = action.payload.selectedCompanyId;
    },
    addSessionCompany(state, action: PayloadAction<{ userId: string; companyId: string }>) {
      const { userId, companyId } = action.payload;
      const user = state.session?.user;
      if (user?.id === userId && !user.companyIds.includes(companyId)) user.companyIds.push(companyId);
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

export const { setSession, restoreSession, addSessionCompany, clearSession, setSelectedCompany, clearSelectedCompany } =
  authSlice.actions;

export const selectSession = (state: RootState) => state.auth.session;
export const selectIsAuthenticated = (state: RootState) => state.auth.session !== null;
export const selectCurrentUser = (state: RootState) => state.auth.session?.user ?? null;

export const selectSelectedCompanyId = (state: RootState): string | null => {
  const { selectedCompanyId, session } = state.auth;
  if (selectedCompanyId) return selectedCompanyId;
  return session?.user?.companyIds?.[0] ?? null;
};

/**
 * Empresa activa para las operaciones que se limitan por tenant.
 *
 * `selectedCompanyId` solo representa una elección explícita en el cliente y
 * se pierde al crear el store. El modelo de sesión ya entrega las empresas
 * autorizadas, por lo que su primera empresa es el respaldo correcto mientras
 * no exista una selección explícita.
 */
export const selectCurrentCompanyId = (state: RootState) =>
  state.auth.selectedCompanyId ?? state.auth.session?.user.companyIds?.[0] ?? null;

export default authSlice.reducer;

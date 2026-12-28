import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';
import type { RootState } from './store';

export interface CompanyNameSummary {
  id: string;
  name: string;
}

interface AuthState {
  session: AuthSession | null;
  selectedCompanyId: string | null;
  companiesById: Record<string, CompanyNameSummary>;
}

const initialState: AuthState = {
  session: null,
  selectedCompanyId: null,
  companiesById: {},
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setSession(state, action: PayloadAction<AuthSession>) {
      const previousUserId = state.session?.user?.id ?? null;
      state.session = action.payload;
      if (previousUserId !== action.payload.user.id) {
        state.companiesById = {};
      }
    },
    restoreSession(state, action: PayloadAction<{ session: AuthSession; selectedCompanyId: string | null }>) {
      const previousUserId = state.session?.user?.id ?? null;
      state.session = action.payload.session;
      state.selectedCompanyId = action.payload.selectedCompanyId;
      if (previousUserId !== action.payload.session.user.id) {
        state.companiesById = {};
      }
    },
    addSessionCompany(state, action: PayloadAction<{ userId: string; companyId: string }>) {
      const { userId, companyId } = action.payload;
      const user = state.session?.user;
      if (user?.id === userId && !user.companyIds.includes(companyId)) user.companyIds.push(companyId);
    },
    upsertCompanies(state, action: PayloadAction<CompanyNameSummary[]>) {
      if (!state.companiesById) state.companiesById = {};
      for (const company of action.payload) {
        if (company?.id) {
          state.companiesById[company.id] = { id: company.id, name: company.name };
        }
      }
    },
    clearSession(state) {
      state.session = null;
      state.selectedCompanyId = null;
      state.companiesById = {};
    },
    setSelectedCompany(state, action: PayloadAction<string>) {
      state.selectedCompanyId = action.payload;
    },
    clearSelectedCompany(state) {
      state.selectedCompanyId = null;
    },
  },
});

export const {
  setSession,
  restoreSession,
  addSessionCompany,
  upsertCompanies,
  clearSession,
  setSelectedCompany,
  clearSelectedCompany,
} = authSlice.actions;

export const selectSession = (state: RootState) => state.auth.session;
export const selectIsAuthenticated = (state: RootState) => state.auth.session !== null;
export const selectCurrentUser = (state: RootState) => state.auth.session?.user ?? null;
export const selectCompanyNameById = (
  state: RootState,
  companyId: string | null | undefined
): string | null => (companyId ? (state.auth.companiesById?.[companyId]?.name ?? null) : null);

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

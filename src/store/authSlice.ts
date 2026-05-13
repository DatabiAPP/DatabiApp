import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';
import type { RootState } from './store';

interface AuthState {
  session: AuthSession | null;
}

const initialState: AuthState = {
  session: null,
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
    },
  },
});

export const { setSession, clearSession } = authSlice.actions;

export const selectSession = (state: RootState) => state.auth.session;
export const selectIsAuthenticated = (state: RootState) => state.auth.session !== null;
export const selectCurrentUser = (state: RootState) => state.auth.session?.user ?? null;

export default authSlice.reducer;

import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { clearSelectedCompany, clearSession, restoreSession, setSession } from './authSlice';

interface AuthzState {
  revisionsByOrg: Record<string, number>;
  activeOrgId: string | null;
  lastInvalidatedAt: number | null;
}

const initialState: AuthzState = {
  revisionsByOrg: {},
  activeOrgId: null,
  lastInvalidatedAt: null,
};

function nextInvalidationTick(current: number | null): number {
  const now = Date.now();
  return current !== null && now <= current ? current + 1 : now;
}

const authzSlice = createSlice({
  name: 'authz',
  initialState,
  reducers: {
    recordObservedAuthzRevision(
      state,
      action: PayloadAction<{ organizationId: string; revision: number }>
    ) {
      const { organizationId, revision } = action.payload;
      const previous = state.revisionsByOrg[organizationId] ?? 0;
      state.activeOrgId = organizationId;
      if (revision > previous) {
        state.revisionsByOrg[organizationId] = revision;
        state.lastInvalidatedAt = nextInvalidationTick(state.lastInvalidatedAt);
      }
    },
    markAuthzInvalidated(state) {
      state.lastInvalidatedAt = nextInvalidationTick(state.lastInvalidatedAt);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(clearSession, () => initialState)
      .addCase(setSession, () => initialState)
      .addCase(restoreSession, () => initialState)
      .addCase(clearSelectedCompany, (state) => {
        state.activeOrgId = null;
      });
  },
});

export const { recordObservedAuthzRevision, markAuthzInvalidated } = authzSlice.actions;

export const selectActiveOrgAuthzRevision = (state: { authz?: AuthzState }) =>
  state.authz?.activeOrgId ? state.authz.revisionsByOrg[state.authz.activeOrgId] ?? null : null;

export const selectAuthzInvalidationTick = (state: { authz?: AuthzState }) =>
  state.authz?.lastInvalidatedAt ?? null;

export default authzSlice.reducer;

import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import dataSourceReducer from './dataSourceSlice';
import mappingsReducer from './mappingsSlice';
import tableViewerReducer from './tableViewerSlice';
import geoReducer from './geoSlice';
import authReducer, {
  clearSelectedCompany,
  clearSession,
  restoreSession,
  selectCurrentCompanyId,
  setSelectedCompany,
} from './authSlice';
import authzReducer, {
  markAuthzInvalidated,
  recordObservedAuthzRevision,
} from './authzSlice';
import parameterReducer from './parameterSlice';
import countryReducer from './countrySlice';
import { clearScopedCache } from '@/api/scopedCache';
import {
  broadcastAuthzRevision,
  invalidateAuthzScopedCaches,
  setActiveCompanyIdGetter,
  setAuthzForbiddenObserver,
  setAuthzRevisionObserver,
} from '@/api/authzObserver';

const scopedCacheMiddleware = createListenerMiddleware();
scopedCacheMiddleware.startListening({
  matcher: isAnyOf(clearSession, restoreSession, clearSelectedCompany, setSelectedCompany),
  effect: (action, listenerApi) => {
    if (setSelectedCompany.match(action)) {
      const prevState = listenerApi.getOriginalState() as { auth?: { selectedCompanyId?: string | null } };
      if (prevState.auth?.selectedCompanyId === action.payload) {
        return;
      }
    }
    clearScopedCache();
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    authz: authzReducer,
    dataSources: dataSourceReducer,
    mappings: mappingsReducer,
    tableViewer: tableViewerReducer,
    geo: geoReducer,
    parameter: parameterReducer,
    countries: countryReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().prepend(scopedCacheMiddleware.middleware),
});

setActiveCompanyIdGetter(() => selectCurrentCompanyId(store.getState()));
setAuthzForbiddenObserver(() => {
  store.dispatch(markAuthzInvalidated());
});
setAuthzRevisionObserver(({ organizationId, revision, fromBroadcast }) => {
  const prevRevision = store.getState().authz.revisionsByOrg[organizationId] ?? 0;
  if (revision <= prevRevision) return;
  store.dispatch(recordObservedAuthzRevision({ organizationId, revision }));
  if (prevRevision > 0 || fromBroadcast) {
    invalidateAuthzScopedCaches();
  }
  if (!fromBroadcast) {
    broadcastAuthzRevision({ organizationId, revision });
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

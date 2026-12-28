import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import dataSourceReducer, { invalidateDataSources } from './dataSourceSlice';
import mappingsReducer from './mappingsSlice';
import tableViewerReducer, { invalidateAllTableData } from './tableViewerSlice';
import geoReducer from './geoSlice';
import authReducer, {
  clearSelectedCompany,
  clearSession,
  restoreSession,
  selectCurrentCompanyId,
  setSelectedCompany,
  setSession,
} from './authSlice';
import authzReducer, {
  markAuthzInvalidated,
  recordObservedAuthzRevision,
} from './authzSlice';
import parameterReducer, { invalidateParameters } from './parameterSlice';
import countryReducer from './countrySlice';
import { clearScopedCache } from '@/api/scopedCache';
import { clearParamSuggestionsCache } from '@/hooks/useParamSuggestions';
import {
  clearReportDataRevisions,
  setReportDataRevisionObserver,
} from '@/api/reportDataObserver';
import {
  broadcastAuthzRevision,
  invalidateAuthzScopedCaches,
  setActiveCompanyIdGetter,
  setAuthzForbiddenObserver,
  setAuthzRevisionObserver,
} from '@/api/authzObserver';

const scopedCacheMiddleware = createListenerMiddleware();
scopedCacheMiddleware.startListening({
  matcher: isAnyOf(clearSession, setSession, restoreSession, clearSelectedCompany, setSelectedCompany),
  effect: (action, listenerApi) => {
    if (setSelectedCompany.match(action)) {
      const prevState = listenerApi.getOriginalState() as { auth?: { selectedCompanyId?: string | null } };
      if (prevState.auth?.selectedCompanyId === action.payload) {
        return;
      }
    }
    clearScopedCache();
    clearParamSuggestionsCache();
    if (clearSession.match(action) || setSession.match(action)) {
      clearReportDataRevisions();
    }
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
setReportDataRevisionObserver(({ companyId }) => {
  if (companyId !== selectCurrentCompanyId(store.getState())) return;
  clearParamSuggestionsCache();
  store.dispatch(invalidateAllTableData());
  store.dispatch(invalidateParameters());
  store.dispatch(invalidateDataSources());
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

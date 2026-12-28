import assert from 'node:assert/strict';
import test from 'node:test';
import reducer, {
  getTableCacheKey,
  invalidateCache,
  invalidateSearchCache,
  invalidateTableData,
  invalidateTableNameCache,
  loadTableData,
  loadTableSchema,
  replaceCachedParameterValue,
  updateCachedRows,
} from '../src/store/tableViewerSlice';
import { isMissingParameterValue } from '../src/utils/parameterValue';
import parameterReducer, {
  selectAreParametersLoadedForTable,
  upsertTableParameters,
} from '../src/store/parameterSlice';
import countryReducer, { fetchCountries } from '../src/store/countrySlice';
import geoReducer, { fetchCantonsByProvincia, fetchProvinciasList } from '../src/store/geoSlice';
import {
  markAuthzInvalidated,
  selectActiveOrgAuthzRevision,
  selectAuthzInvalidationTick,
} from '../src/store/authzSlice';
import {
  clearScopedCache,
  getScopedCached,
  isScopedCacheFresh,
  peekScopedCached,
  subscribeScopedCache,
} from '../src/api/scopedCache';
import {
  notifyAuthzRevisionHeader,
  parseAuthzRevisionHeader,
} from '../src/api/authzObserver';
import {
  clearReportDataRevisions,
  getObservedReportRevision,
  initReportDataBroadcastListener,
  notifyReportDataRevisionHeader,
  parseReportDataRevisionHeader,
} from '../src/api/reportDataObserver';
import { configureStore } from '@reduxjs/toolkit';
import { store } from '../src/store/store';
import { clearSession, setSelectedCompany } from '../src/store/authSlice';

const query = { externalDbId: 'db', tableName: 'Invoice', page: 1, limit: 20 };
const pagination = {
  page: 1,
  limit: 20,
  totalItems: 1,
  totalPages: 1,
  hasNextPage: false,
  hasPrevPage: false,
};

test('cache keys include every query dimension and canonicalize filter objects', () => {
  const base = getTableCacheKey(query);
  for (const variation of [
    { search: 'a:b' },
    { sortBy: 'TotalAmount' },
    { sortOrder: 'desc' as const },
    { searchColumns: ['CustomerName'] },
    { filters: { amount: 10 } },
  ]) {
    assert.notEqual(getTableCacheKey({ ...query, ...variation }), base);
  }
  assert.equal(
    getTableCacheKey({ ...query, filters: { a: 1, b: 2 } }),
    getTableCacheKey({ ...query, filters: { b: 2, a: 1 } })
  );
  assert.equal(getTableCacheKey({ ...query, force: true }), base);
});

test('search invalidation preserves normal pages and similarly named tables', () => {
  let state = reducer(undefined, { type: 'init' });
  for (const request of [
    query,
    { ...query, search: 'a:b' },
    { ...query, tableName: 'InvoiceLine' },
  ]) {
    state = reducer(state, loadTableData.pending('request', request));
    state = reducer(
      state,
      loadTableData.fulfilled(
        { data: [], pagination, fromCache: false, cacheKey: getTableCacheKey(request) },
        'request',
        request
      )
    );
  }
  state = reducer(state, invalidateSearchCache({ dbId: 'db', tableName: 'Invoice' }));
  assert.deepEqual(
    Object.keys(state.tableCache).sort(),
    [getTableCacheKey(query), getTableCacheKey({ ...query, tableName: 'InvoiceLine' })].sort()
  );
  state = reducer(state, invalidateCache({ dbId: 'db', tableName: 'Invoice' }));
  assert.deepEqual(Object.keys(state.tableCache), [
    getTableCacheKey({ ...query, tableName: 'InvoiceLine' }),
  ]);
});

test('invalidated and superseded requests cannot repopulate cache or end another loading request', () => {
  let state = reducer(undefined, loadTableData.pending('old', query));
  state = reducer(state, invalidateCache({ dbId: 'db', tableName: 'Invoice' }));
  state = reducer(state, loadTableData.pending('new', { ...query, force: true }));
  state = reducer(
    state,
    loadTableData.fulfilled(
      { data: [{ stale: true }], pagination, fromCache: false, cacheKey: getTableCacheKey(query) },
      'old',
      query
    )
  );
  assert.equal(state.loading, true);
  assert.deepEqual(state.tableCache, {});
  state = reducer(state, loadTableSchema.pending('schema', query));
  state = reducer(
    state,
    loadTableData.fulfilled(
      { data: [], pagination, fromCache: false, cacheKey: getTableCacheKey(query) },
      'new',
      { ...query, force: true }
    )
  );
  assert.equal(state.loading, true);
  state = reducer(
    state,
    loadTableSchema.fulfilled(
      { params: [], fromCache: false, schemaKey: 'db:Invoice' },
      'schema',
      query
    )
  );
  assert.equal(state.loading, false);
  assert.ok(state.schemaFetchedAt['db:Invoice']);
});

test('changing company or ending the session clears cached and pending data', () => {
  const pending = reducer(undefined, loadTableData.pending('request', query));
  for (const action of [clearSession(), setSelectedCompany('other-company')]) {
    const cleared = reducer(pending, action);
    assert.deepEqual(cleared.pendingData, {});
    assert.deepEqual(cleared.tableCache, {});
    assert.equal(cleared.loading, false);
  }
});

test('renames cached parameter values without touching other tables or fields', () => {
  const otherQuery = { ...query, tableName: 'Customer' };
  let state = reducer(undefined, { type: 'init' });
  for (const request of [query, otherQuery]) {
    state = reducer(state, loadTableData.pending(request.tableName, request));
    state = reducer(
      state,
      loadTableData.fulfilled(
        {
          data: [
            { Id: '1', virtualParams: { Brand: ' Nikes ', Other: 'keep' } },
            { Id: '2', virtualParams: { Brand: 'Nike' } },
          ],
          pagination,
          fromCache: false,
          cacheKey: getTableCacheKey(request),
        },
        request.tableName,
        request
      )
    );
  }

  state = reducer(
    state,
    replaceCachedParameterValue({
      dbId: 'db',
      tableName: 'Invoice',
      parameterName: 'Brand',
      oldValue: 'Nikes',
      newValue: 'Nike',
    })
  );

  const invoiceRows = state.tableCache[getTableCacheKey(query)].data;
  const invoiceFirstVirtualParams = invoiceRows[0].virtualParams as Record<string, unknown>;
  const invoiceSecondVirtualParams = invoiceRows[1].virtualParams as Record<string, unknown>;
  const customerVirtualParams = state.tableCache[getTableCacheKey(otherQuery)].data[0]
    .virtualParams as Record<string, unknown>;
  assert.equal(
    invoiceFirstVirtualParams.Brand,
    'Nike'
  );
  assert.equal(invoiceFirstVirtualParams.Other, 'keep');
  assert.equal(invoiceSecondVirtualParams.Brand, 'Nike');
  assert.equal(customerVirtualParams.Brand, ' Nikes ');
});

test('updateCachedRows patches only matching rows in target table cache', () => {
  const otherQuery = { ...query, tableName: 'Customer' };
  let state = reducer(undefined, { type: 'init' });
  for (const request of [query, otherQuery]) {
    state = reducer(state, loadTableData.pending(request.tableName, request));
    state = reducer(
      state,
      loadTableData.fulfilled(
        {
          data: [
            { Id: '1', virtualParams: { Country: 'US', Keep: 'ok' } },
            { Id: '2', virtualParams: { Country: 'CA' } },
          ],
          pagination,
          fromCache: false,
          cacheKey: getTableCacheKey(request),
        },
        request.tableName,
        request
      )
    );
  }

  state = reducer(
    state,
    updateCachedRows({
      dbId: 'db',
      tableName: 'Invoice',
      keyField: 'Id',
      updates: [{ rowKey: '1', values: { Country: 'CR' } }],
    })
  );

  const invoiceRows = state.tableCache[getTableCacheKey(query)].data;
  const customerRows = state.tableCache[getTableCacheKey(otherQuery)].data;
  assert.deepEqual(invoiceRows[0].virtualParams, { Country: 'CR', Keep: 'ok' });
  assert.deepEqual(invoiceRows[1].virtualParams, { Country: 'CA' });
  assert.deepEqual(customerRows[0].virtualParams, { Country: 'US', Keep: 'ok' });
});

test('parameterSlice loadedTablesByKey tracks loaded tables independently', () => {
  let state = parameterReducer(undefined, { type: 'init' });
  assert.equal(
    selectAreParametersLoadedForTable({ parameter: state }, 'db', 'Customer'),
    false
  );
  state = parameterReducer(
    state,
    upsertTableParameters({
      externalDbId: 'db',
      tableName: 'Customer',
      items: [],
    })
  );
  assert.equal(
    selectAreParametersLoadedForTable({ parameter: state }, 'db', 'Customer'),
    true
  );
  assert.equal(
    selectAreParametersLoadedForTable({ parameter: state }, 'db', 'Invoice'),
    false
  );
});

test('countrySlice and geoSlice thunk conditions short-circuit redundant loads', async () => {
  const store = configureStore({
    reducer: {
      countries: countryReducer,
      geo: geoReducer,
    },
    preloadedState: {
      countries: {
        items: [{ _id: '1', name: 'Costa Rica', code: 'CR', active: true, sortOrder: 1 }],
        loading: false,
        loaded: true,
        error: null,
      },
      geo: {
        provincias: [{ idProvincia: 1, nombre: 'San José' }],
        cantones: [],
        distritos: [],
        cantonsByProvincia: { 1: [{ idCanton: 101, idProvincia: 1, nombre: 'Central' }] },
        distritosByCanton: {},
        loadingProvincias: false,
        loadingCantones: false,
        loadingDistritos: false,
        error: null,
        errorPointer: null,
        selectedProvincia: null,
        selectedCanton: null,
        distritoAncestry: {},
        loadingAncestryFor: {},
      },
    },
  });

  const countryResult = await store.dispatch(fetchCountries(undefined));
  assert.equal((countryResult.meta as { condition?: boolean }).condition, true);
  const provResult = await store.dispatch(fetchProvinciasList());
  assert.equal((provResult.meta as { condition?: boolean }).condition, true);
  const cantonResult = await store.dispatch(fetchCantonsByProvincia(1));
  assert.equal((cantonResult.meta as { condition?: boolean }).condition, true);
});

test('scopedCache and authzObserver invalidate authz caches only when revision changes', async () => {
  clearScopedCache();

  try {
    let listenerCalls = 0;
    const unsub = subscribeScopedCache('company-permissions:u1:s1:c1', () => {
      listenerCalls += 1;
    });
    const value = await getScopedCached('company-permissions:u1:s1:c1', async () => ({ ok: 1 }));
    assert.deepEqual(value, { ok: 1 });
    assert.deepEqual(peekScopedCached('company-permissions:u1:s1:c1'), { ok: 1 });
    assert.equal(isScopedCacheFresh('company-permissions:u1:s1:c1'), true);
    assert.equal(listenerCalls, 1);

    assert.deepEqual(parseAuthzRevisionHeader('org-1:4'), { organizationId: 'org-1', revision: 4 });
    assert.equal(parseAuthzRevisionHeader('invalid'), null);

    // First observed header records baseline without clearing fresh cache
    notifyAuthzRevisionHeader('org-1:4');
    assert.equal(selectActiveOrgAuthzRevision(store.getState()), 4);
    const tickBaseline = selectAuthzInvalidationTick(store.getState()) ?? 0;
    assert.equal(isScopedCacheFresh('company-permissions:u1:s1:c1'), true);

    // Repeated same revision does not invalidate or bump tick
    notifyAuthzRevisionHeader('org-1:4');
    assert.equal(selectAuthzInvalidationTick(store.getState()), tickBaseline);
    assert.equal(isScopedCacheFresh('company-permissions:u1:s1:c1'), true);

    // Higher revision invalidates authz scoped caches and bumps invalidation tick
    notifyAuthzRevisionHeader('org-1:5');
    assert.equal(selectActiveOrgAuthzRevision(store.getState()), 5);
    const tickAfterBump = selectAuthzInvalidationTick(store.getState()) ?? 0;
    assert.ok(tickAfterBump > tickBaseline);
    assert.equal(peekScopedCached('company-permissions:u1:s1:c1'), undefined);
    assert.ok(listenerCalls >= 2);

    store.dispatch(markAuthzInvalidated());
    const tickAfterManualInvalidation = selectAuthzInvalidationTick(store.getState()) ?? 0;
    assert.ok(tickAfterManualInvalidation > tickAfterBump);
    unsub();
  } finally {
    store.dispatch(clearSession());
    clearScopedCache();
  }
});

test('invalidateTableData and invalidateTableNameCache clear table cache and bump cacheInvalidationEpoch', () => {
  let state = reducer(undefined, { type: 'init' });
  assert.equal(state.cacheInvalidationEpoch, 0);

  for (const request of [
    query,
    { ...query, missingRequiredParameter: 'country' },
    { ...query, tableName: 'Customer' },
  ]) {
    state = reducer(state, loadTableData.pending('req', request));
    state = reducer(
      state,
      loadTableData.fulfilled(
        {
          data: [],
          pagination,
          requiredParameterStatus: {
            requiredParameterNames: ['country'],
            incompleteRowCount: 3,
            missingRequiredParameterCounts: { country: 3 },
          },
          fromCache: false,
          cacheKey: getTableCacheKey(request),
        },
        'req',
        request
      )
    );
  }

  state = reducer(state, invalidateTableData({ dbId: 'db', tableName: 'Invoice' }));
  assert.equal(state.cacheInvalidationEpoch, 1);
  assert.deepEqual(Object.keys(state.tableCache), [
    getTableCacheKey({ ...query, tableName: 'Customer' }),
  ]);

  state = reducer(state, invalidateTableNameCache({ tableName: 'Customer' }));
  assert.equal(state.cacheInvalidationEpoch, 2);
  assert.deepEqual(state.tableCache, {});
});

test('isMissingParameterValue detects blank required values while treating valid entries as present', () => {
  assert.equal(isMissingParameterValue(undefined), true);
  assert.equal(isMissingParameterValue(null), true);
  assert.equal(isMissingParameterValue(''), true);
  assert.equal(isMissingParameterValue('   \t '), true);
  assert.equal(isMissingParameterValue([]), true);
  assert.equal(isMissingParameterValue({}), true);

  assert.equal(isMissingParameterValue('CR'), false);
  assert.equal(isMissingParameterValue(0), false);
  assert.equal(isMissingParameterValue(false), false);
  assert.equal(isMissingParameterValue({ districtId: 10101 }), false);
});

test('scopedCache enforces bounded LRU eviction per namespace', async () => {
  clearScopedCache();
  await getScopedCached('report-result:1', async () => 'r1', { namespace: 'report-result:', maxEntries: 2, ttlMs: 60_000 });
  await getScopedCached('report-result:2', async () => 'r2', { namespace: 'report-result:', maxEntries: 2, ttlMs: 60_000 });
  // Access entry 1 to promote it to MRU so entry 2 becomes oldest.
  await getScopedCached('report-result:1', async () => 'r1-new', { namespace: 'report-result:', maxEntries: 2, ttlMs: 60_000 });
  await getScopedCached('other:1', async () => 'keep-me', { ttlMs: 60_000 });
  await getScopedCached('report-result:3', async () => 'r3', { namespace: 'report-result:', maxEntries: 2, ttlMs: 60_000 });

  assert.equal(peekScopedCached('report-result:2'), undefined);
  assert.equal(peekScopedCached('report-result:1'), 'r1');
  assert.equal(peekScopedCached('report-result:3'), 'r3');
  assert.equal(peekScopedCached('other:1'), 'keep-me');
});

test('reportDataObserver invalidates report caches on X-Databi-Report-Rev advance and cross-tab broadcast', async () => {
  clearScopedCache();
  clearReportDataRevisions();

  assert.deepEqual(parseReportDataRevisionHeader('comp-1:0'), { companyId: 'comp-1', revision: 0 });
  assert.deepEqual(parseReportDataRevisionHeader('comp-1:5'), { companyId: 'comp-1', revision: 5 });
  assert.equal(parseReportDataRevisionHeader('bad-header'), null);
  assert.equal(parseReportDataRevisionHeader('comp-1:-1'), null);

  await getScopedCached('report-result:a', async () => 'v1', { ttlMs: 60_000 });
  await getScopedCached('reports-catalog:a', async () => 'c1', { ttlMs: 60_000 });
  await getScopedCached('unrelated:a', async () => 'u1', { ttlMs: 60_000 });

  // First observation seeds revision without wiping already-fetched entries.
  notifyReportDataRevisionHeader('comp-1:2');
  assert.equal(getObservedReportRevision('comp-1'), 2);
  assert.equal(peekScopedCached('report-result:a'), 'v1');

  // Same or lower revision leaves cache intact.
  notifyReportDataRevisionHeader('comp-1:2');
  notifyReportDataRevisionHeader('comp-1:1');
  assert.equal(getObservedReportRevision('comp-1'), 2);
  assert.equal(peekScopedCached('report-result:a'), 'v1');

  // Higher revision invalidates report-result: and reports-catalog: only.
  notifyReportDataRevisionHeader('comp-1:3');
  assert.equal(getObservedReportRevision('comp-1'), 3);
  assert.equal(peekScopedCached('report-result:a'), undefined);
  assert.equal(peekScopedCached('reports-catalog:a'), undefined);
  assert.equal(peekScopedCached('unrelated:a'), 'u1');

  // BroadcastChannel message from sibling tab also invalidates.
  if (typeof BroadcastChannel !== 'undefined') {
    await getScopedCached('report-result:b', async () => 'v2', { ttlMs: 60_000 });
    const stop = initReportDataBroadcastListener();
    try {
      const sender = new BroadcastChannel('databi:report-data');
      sender.postMessage({ companyId: 'comp-1', revision: 4 });
      sender.close();
      await new Promise(resolve => setTimeout(resolve, 25));
      assert.equal(getObservedReportRevision('comp-1'), 4);
      assert.equal(peekScopedCached('report-result:b'), undefined);
    } finally {
      stop();
    }
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import reducer, {
  getTableCacheKey,
  invalidateCache,
  invalidateSearchCache,
  loadTableData,
  loadTableSchema,
  replaceCachedParameterValue,
} from '../src/store/tableViewerSlice';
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

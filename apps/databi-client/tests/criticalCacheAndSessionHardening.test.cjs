const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { JSDOM } = require('jsdom');

require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' },
});
require('tsconfig-paths').register({
  baseUrl: require('node:path').resolve(__dirname, '..'),
  paths: require('../tsconfig.json').compilerOptions.paths,
});

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost',
  pretendToBeVisual: true,
});
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
for (const name of [
  'window',
  'document',
  'HTMLElement',
  'HTMLButtonElement',
  'HTMLInputElement',
  'Element',
  'Node',
  'NodeFilter',
  'MutationObserver',
  'CustomEvent',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
  'DocumentFragment',
]) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const { render, renderHook, cleanup, act, fireEvent } = require('@testing-library/react');
const { NextRequest } = require('next/server');

const { store } = require('../src/store/store');
const {
  setSession,
  clearSession,
  setSelectedCompany,
} = require('../src/store/authSlice');
const { recordObservedAuthzRevision } = require('../src/store/authzSlice');
const { fetchDataSources } = require('../src/store/dataSourceSlice');
const { fetchParameters } = require('../src/store/parameterSlice');
const {
  loadTableData,
  loadTableSchema,
  setCurrentTable,
  getTableCacheKey,
} = require('../src/store/tableViewerSlice');
const {
  getScopedCached,
  peekScopedCached,
  clearScopedCache,
} = require('../src/api/scopedCache');
const {
  notifyReportDataRevisionHeader,
  getObservedReportRevision,
  clearReportDataRevisions,
} = require('../src/api/reportDataObserver');
const tableDataService = require('../src/api/tableDataService');
const {
  preloadParamSuggestions,
  clearParamSuggestionsCache,
} = require('../src/hooks/useParamSuggestions');
const { useHasChanges } = require('../src/hooks/useHasChanges');
const { Tabs, TabsList, TabsTrigger, TabsContent } = require('../src/components/ui/tabs');
const { middleware, config: middlewareConfig } = require('../src/middleware');

const originalFetchParamSuggestions = tableDataService.fetchParamSuggestions;

function makeSession(userId, companyIds) {
  return {
    user: {
      id: userId,
      name: `User ${userId}`,
      email: `${userId}@example.com`,
      companyIds,
      role: 'admin',
      isActive: true,
    },
    accessToken: `token-${userId}`,
  };
}

function makeDataSource(id, companyId) {
  return {
    id,
    name: `Source ${id}`,
    companyId,
    typeOfOrigin: 1,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function makeVirtualParam(id, externalDbId, tableName, name) {
  return {
    id,
    externalDbId,
    tableName,
    name,
    type: 'string',
    required: false,
  };
}

async function seedTenantState({ companyId, userId, dbId = 'db-1', tableName = 'sales' }) {
  store.dispatch(setSession(makeSession(userId, [companyId])));
  store.dispatch(setSelectedCompany(companyId));

  // Seed authz
  store.dispatch(recordObservedAuthzRevision({ organizationId: companyId, revision: 3 }));

  // Seed dataSources via pending -> fulfilled
  const dsReqId = `ds-req-${userId}-${companyId}`;
  store.dispatch(fetchDataSources.pending(dsReqId, companyId));
  store.dispatch(
    fetchDataSources.fulfilled(
      { companyId, items: [makeDataSource('ds-1', companyId)] },
      dsReqId,
      companyId
    )
  );

  // Seed parameter via pending -> fulfilled
  const paramReqId = `param-req-${userId}-${companyId}`;
  store.dispatch(fetchParameters.pending(paramReqId, [dbId]));
  store.dispatch(
    fetchParameters.fulfilled(
      [makeVirtualParam('p-1', dbId, tableName, 'region')],
      paramReqId,
      [dbId]
    )
  );

  // Seed tableViewer (data + schema)
  const tableParams = { externalDbId: dbId, tableName, page: 1, limit: 20 };
  const tableKey = getTableCacheKey(tableParams);
  store.dispatch(setCurrentTable({ dbId, tableName }));
  store.dispatch(loadTableData.pending('td-req-1', tableParams));
  store.dispatch(
    loadTableData.fulfilled(
      {
        data: [{ id: 'row-1', amount: 100 }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        fromCache: false,
        cacheKey: tableKey,
      },
      'td-req-1',
      tableParams
    )
  );
  store.dispatch(loadTableSchema.pending('ts-req-1', { externalDbId: dbId, tableName }));
  store.dispatch(
    loadTableSchema.fulfilled(
      {
        params: [{ name: 'id', type: 'string', isKey: true }],
        fromCache: false,
        schemaKey: `${dbId}:${tableName}`,
      },
      'ts-req-1',
      { externalDbId: dbId, tableName }
    )
  );

  // Seed scopedCache
  await getScopedCached(`report-result:${companyId}:r1`, async () => ({ rows: [1, 2] }));
  await getScopedCached(`reports-catalog:${companyId}`, async () => [{ id: 'r1' }]);
  await getScopedCached(`authz:${companyId}`, async () => ({ role: 'admin' }));

  // Seed paramSuggestionsCache
  let suggestionFetches = 0;
  tableDataService.fetchParamSuggestions = async () => {
    suggestionFetches += 1;
    return ['Norte', 'Sur'];
  };
  await preloadParamSuggestions(dbId, tableName, 'region', '');
  assert.equal(suggestionFetches, 1);

  // Seed observed report revision baseline
  notifyReportDataRevisionHeader(`${companyId}:1`);

  return {
    tableKey,
    schemaKey: `${dbId}:${tableName}`,
    getSuggestionFetchCount: () => suggestionFetches,
  };
}

afterEach(() => {
  cleanup();
  tableDataService.fetchParamSuggestions = originalFetchParamSuggestions;
  store.dispatch(clearSession());
  clearScopedCache();
  clearParamSuggestionsCache();
  clearReportDataRevisions();
});

test('cross-user isolation: clearSession and setSession(userB) with same selectedCompanyId purge all caches and slices', async () => {
  const sharedCompanyId = 'company-shared';
  const dbId = 'db-1';
  const tableName = 'sales';

  // 1) clearSession() purges everything
  const seededForClear = await seedTenantState({
    companyId: sharedCompanyId,
    userId: 'user-a',
    dbId,
    tableName,
  });

  store.dispatch(clearSession());

  assert.equal(peekScopedCached(`report-result:${sharedCompanyId}:r1`), undefined);
  assert.equal(peekScopedCached(`reports-catalog:${sharedCompanyId}`), undefined);
  assert.equal(peekScopedCached(`authz:${sharedCompanyId}`), undefined);
  assert.equal(getObservedReportRevision(sharedCompanyId), 0);

  let state = store.getState();
  assert.deepEqual(state.dataSources.items, []);
  assert.equal(state.dataSources.loadedAt, null);
  assert.equal(state.dataSources.loadedCompanyId, null);
  assert.deepEqual(state.parameter.items, []);
  assert.equal(state.parameter.loadedAt, null);
  assert.deepEqual(state.parameter.loadedExternalDbIds, []);
  assert.deepEqual(state.parameter.loadedTablesByKey, {});
  assert.deepEqual(state.tableViewer.tableCache, {});
  assert.deepEqual(state.tableViewer.schemaCache, {});
  assert.equal(state.tableViewer.currentDbId, null);
  assert.equal(state.tableViewer.currentTableName, null);
  assert.deepEqual(state.authz.revisionsByOrg, {});
  assert.equal(state.authz.activeOrgId, null);
  assert.equal(state.authz.lastInvalidatedAt, null);

  // paramSuggestionsCache was cleared -> next preload must hit service again
  await preloadParamSuggestions(dbId, tableName, 'region', '');
  assert.equal(seededForClear.getSuggestionFetchCount(), 2);

  // 2) setSession(userB) where User B shares the exact same selectedCompanyId as User A
  const seededForSwitch = await seedTenantState({
    companyId: sharedCompanyId,
    userId: 'user-a',
    dbId,
    tableName,
  });
  assert.equal(store.getState().auth.selectedCompanyId, sharedCompanyId);

  store.dispatch(setSession(makeSession('user-b', [sharedCompanyId])));

  assert.equal(store.getState().auth.session?.user.id, 'user-b');
  assert.equal(store.getState().auth.selectedCompanyId, sharedCompanyId);
  assert.equal(peekScopedCached(`report-result:${sharedCompanyId}:r1`), undefined);
  assert.equal(peekScopedCached(`reports-catalog:${sharedCompanyId}`), undefined);
  assert.equal(peekScopedCached(`authz:${sharedCompanyId}`), undefined);
  assert.equal(getObservedReportRevision(sharedCompanyId), 0);

  state = store.getState();
  assert.deepEqual(state.dataSources.items, []);
  assert.equal(state.dataSources.loadedAt, null);
  assert.deepEqual(state.parameter.items, []);
  assert.equal(state.parameter.loadedAt, null);
  assert.deepEqual(state.tableViewer.tableCache, {});
  assert.deepEqual(state.tableViewer.schemaCache, {});
  assert.deepEqual(state.authz.revisionsByOrg, {});
  assert.equal(state.authz.activeOrgId, null);
  assert.equal(state.authz.lastInvalidatedAt, null);

  await preloadParamSuggestions(dbId, tableName, 'region', '');
  assert.equal(seededForSwitch.getSuggestionFetchCount(), 2);
});

test('parameterSlice ignores stale fetchParameters.fulfilled with an older requestId', () => {
  const olderParam = makeVirtualParam('p-old', 'db-1', 'sales', 'stale_param');
  const newerParam = makeVirtualParam('p-new', 'db-1', 'sales', 'fresh_param');

  store.dispatch(fetchParameters.pending('req-old', ['db-1']));
  store.dispatch(fetchParameters.pending('req-new', ['db-1']));

  // Older request resolves while newer request is still active -> ignored
  store.dispatch(fetchParameters.fulfilled([olderParam], 'req-old', ['db-1']));
  assert.deepEqual(store.getState().parameter.items, []);
  assert.equal(store.getState().parameter.activeRequestId, 'req-new');

  // Newer request fulfills -> applied
  store.dispatch(fetchParameters.fulfilled([newerParam], 'req-new', ['db-1']));
  assert.deepEqual(store.getState().parameter.items, [newerParam]);
  assert.equal(store.getState().parameter.activeRequestId, null);

  // Another late/stale fulfillment after newer completed -> still ignored
  store.dispatch(fetchParameters.fulfilled([olderParam], 'req-old', ['db-1']));
  assert.deepEqual(store.getState().parameter.items, [newerParam]);
});

test('X-Databi-Report-Rev observer invalidates active company caches without UI flash and isolates other companies', async () => {
  const companyA = 'companyA';
  const companyB = 'companyB';
  const dbId = 'db-1';
  const tableName = 'sales';

  const { tableKey, schemaKey, getSuggestionFetchCount } = await seedTenantState({
    companyId: companyA,
    userId: 'user-a',
    dbId,
    tableName,
  });

  // 1) Baseline header companyA:1 was already observed during seedTenantState without invalidating caches
  assert.equal(getObservedReportRevision(companyA), 1);
  assert.ok(peekScopedCached(`report-result:${companyA}:r1`));
  assert.ok(peekScopedCached(`reports-catalog:${companyA}`));
  assert.ok(peekScopedCached(`authz:${companyA}`));
  assert.ok(store.getState().tableViewer.tableCache[tableKey]);
  assert.ok(store.getState().tableViewer.schemaCache[schemaKey]);
  assert.notEqual(store.getState().parameter.loadedAt, null);
  assert.notEqual(store.getState().dataSources.loadedAt, null);

  const initialTableEpoch = store.getState().tableViewer.cacheInvalidationEpoch;
  const initialParamEpoch = store.getState().parameter.invalidationEpoch;

  // 2) Advancing to companyA:2 invalidates report caches, suggestions, and Redux slices (preserving visible items)
  notifyReportDataRevisionHeader(`${companyA}:2`);
  assert.equal(getObservedReportRevision(companyA), 2);

  assert.equal(peekScopedCached(`report-result:${companyA}:r1`), undefined);
  assert.equal(peekScopedCached(`reports-catalog:${companyA}`), undefined);
  // Non-report scopedCache entries stay intact
  assert.ok(peekScopedCached(`authz:${companyA}`));

  const afterBump = store.getState();
  assert.deepEqual(afterBump.tableViewer.tableCache, {});
  assert.deepEqual(afterBump.tableViewer.schemaCache, {});
  assert.equal(afterBump.tableViewer.cacheInvalidationEpoch, initialTableEpoch + 1);

  assert.equal(afterBump.parameter.loadedAt, null);
  assert.equal(afterBump.parameter.invalidationEpoch, initialParamEpoch + 1);
  assert.equal(afterBump.parameter.items.length, 1);
  assert.equal(afterBump.parameter.items[0].id, 'p-1');

  assert.equal(afterBump.dataSources.loadedAt, null);
  assert.equal(afterBump.dataSources.items.length, 1);
  assert.equal(afterBump.dataSources.items[0].id, 'ds-1');

  // paramSuggestionsCache was cleared -> next preload fetches again
  await preloadParamSuggestions(dbId, tableName, 'region', '');
  assert.equal(getSuggestionFetchCount(), 2);

  // 3) Re-populate companyA's Redux slices, then bump a DIFFERENT company (companyB:1 -> companyB:5)
  store.dispatch(fetchDataSources.pending('ds-req-a2', companyA));
  store.dispatch(
    fetchDataSources.fulfilled(
      { companyId: companyA, items: [makeDataSource('ds-1', companyA)] },
      'ds-req-a2',
      companyA
    )
  );
  store.dispatch(fetchParameters.pending('param-req-a2', [dbId]));
  store.dispatch(
    fetchParameters.fulfilled(
      [makeVirtualParam('p-1', dbId, tableName, 'region')],
      'param-req-a2',
      [dbId]
    )
  );
  const tableParams = { externalDbId: dbId, tableName, page: 1, limit: 20 };
  store.dispatch(loadTableData.pending('td-req-a2', tableParams));
  store.dispatch(
    loadTableData.fulfilled(
      {
        data: [{ id: 'row-2', amount: 200 }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        fromCache: false,
        cacheKey: tableKey,
      },
      'td-req-a2',
      tableParams
    )
  );
  store.dispatch(loadTableSchema.pending('ts-req-a2', { externalDbId: dbId, tableName }));
  store.dispatch(
    loadTableSchema.fulfilled(
      {
        params: [{ name: 'id', type: 'string', isKey: true }],
        fromCache: false,
        schemaKey,
      },
      'ts-req-a2',
      { externalDbId: dbId, tableName }
    )
  );

  const tableEpochBeforeB = store.getState().tableViewer.cacheInvalidationEpoch;
  const paramEpochBeforeB = store.getState().parameter.invalidationEpoch;
  const paramLoadedAtBeforeB = store.getState().parameter.loadedAt;
  const dsLoadedAtBeforeB = store.getState().dataSources.loadedAt;
  assert.notEqual(paramLoadedAtBeforeB, null);
  assert.notEqual(dsLoadedAtBeforeB, null);

  notifyReportDataRevisionHeader(`${companyB}:1`);
  notifyReportDataRevisionHeader(`${companyB}:5`);

  const afterCompanyB = store.getState();
  assert.ok(afterCompanyB.tableViewer.tableCache[tableKey]);
  assert.ok(afterCompanyB.tableViewer.schemaCache[schemaKey]);
  assert.equal(afterCompanyB.tableViewer.cacheInvalidationEpoch, tableEpochBeforeB);
  assert.equal(afterCompanyB.parameter.loadedAt, paramLoadedAtBeforeB);
  assert.equal(afterCompanyB.parameter.invalidationEpoch, paramEpochBeforeB);
  assert.equal(afterCompanyB.dataSources.loadedAt, dsLoadedAtBeforeB);

  // paramSuggestionsCache for companyA was also untouched
  await preloadParamSuggestions(dbId, tableName, 'region', '');
  assert.equal(getSuggestionFetchCount(), 2);
});

test('useHasChanges flips back to false on setOriginal/resetOriginal and distinguishes Date from plain object', () => {
  const { result, rerender } = renderHook(({ value }) => useHasChanges(value), {
    initialProps: { value: { name: 'Alpha', createdAt: new Date(1000) } },
  });

  // Before setOriginal, hasChanges is false
  assert.equal(result.current.hasChanges, false);

  act(() => {
    result.current.setOriginal({ name: 'Alpha', createdAt: new Date(1000) });
  });
  assert.equal(result.current.hasChanges, false);

  // Mutating currentState flips hasChanges to true
  rerender({ value: { name: 'Beta', createdAt: new Date(1000) } });
  assert.equal(result.current.hasChanges, true);

  // setOriginal(currentState) flips hasChanges back to false immediately
  act(() => {
    result.current.setOriginal({ name: 'Beta', createdAt: new Date(1000) });
  });
  assert.equal(result.current.hasChanges, false);

  // Date(1000) vs {} is NOT treated as equal
  rerender({ value: { name: 'Beta', createdAt: {} } });
  assert.equal(result.current.hasChanges, true);

  // resetOriginal() flips hasChanges back to false immediately
  act(() => {
    result.current.resetOriginal();
  });
  assert.equal(result.current.hasChanges, false);

  // Direct top-level Date(1000) vs {} comparison
  const dateHook = renderHook(({ value }) => useHasChanges(value), {
    initialProps: { value: new Date(1000) },
  });
  act(() => {
    dateHook.result.current.setOriginal(new Date(1000));
  });
  assert.equal(dateHook.result.current.hasChanges, false);

  dateHook.rerender({ value: {} });
  assert.equal(dateHook.result.current.hasChanges, true);

  dateHook.rerender({ value: new Date(2000) });
  assert.equal(dateHook.result.current.hasChanges, true);

  dateHook.rerender({ value: new Date(1000) });
  assert.equal(dateHook.result.current.hasChanges, false);
});

test('Tabs keyboard navigation skips disabled tabs and preserves visual order across re-renders', () => {
  function TabsHarness({ tick }) {
    const [active, setActive] = React.useState('first');
    return React.createElement(
      Tabs,
      { value: active, onValueChange: setActive, 'data-tick': tick },
      React.createElement(
        TabsList,
        { 'aria-label': 'Secciones' },
        React.createElement(TabsTrigger, { value: 'first' }, 'Primero'),
        React.createElement(TabsTrigger, { value: 'second', disabled: true }, 'Segundo'),
        React.createElement(TabsTrigger, { value: 'third' }, 'Tercero'),
        React.createElement(TabsTrigger, { value: 'fourth' }, 'Cuarto')
      ),
      React.createElement(TabsContent, { value: 'first' }, 'Contenido 1'),
      React.createElement(TabsContent, { value: 'third' }, 'Contenido 3'),
      React.createElement(TabsContent, { value: 'fourth' }, 'Contenido 4')
    );
  }

  const screen = render(React.createElement(TabsHarness, { tick: 0 }));
  const firstTab = screen.getByRole('tab', { name: 'Primero' });
  const secondTab = screen.getByRole('tab', { name: 'Segundo' });
  const thirdTab = screen.getByRole('tab', { name: 'Tercero' });
  const fourthTab = screen.getByRole('tab', { name: 'Cuarto' });

  assert.equal(secondTab.disabled, true);
  assert.equal(firstTab.getAttribute('aria-selected'), 'true');

  // ArrowRight from first skips disabled second -> third
  fireEvent.keyDown(firstTab, { key: 'ArrowRight' });
  assert.equal(thirdTab.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, thirdTab);

  // Force a parent re-render and verify visual order is preserved
  screen.rerender(React.createElement(TabsHarness, { tick: 1 }));
  fireEvent.keyDown(thirdTab, { key: 'ArrowRight' });
  assert.equal(fourthTab.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, fourthTab);

  // ArrowRight wraps from fourth -> first
  fireEvent.keyDown(fourthTab, { key: 'ArrowRight' });
  assert.equal(firstTab.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, firstTab);

  // ArrowLeft from first wraps to fourth, then third, then skips disabled second -> first
  fireEvent.keyDown(firstTab, { key: 'ArrowLeft' });
  assert.equal(fourthTab.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, fourthTab);

  screen.rerender(React.createElement(TabsHarness, { tick: 2 }));
  fireEvent.keyDown(fourthTab, { key: 'ArrowLeft' });
  assert.equal(thirdTab.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, thirdTab);

  fireEvent.keyDown(thirdTab, { key: 'ArrowLeft' });
  assert.equal(firstTab.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, firstTab);
});

test('middleware sets worker-src self blob: CSP on authenticated responses and matcher excludes .mjs files', () => {
  const req = new NextRequest('http://localhost/dashboard', {
    headers: {
      cookie: 'databi_session_marker=active-session',
    },
  });
  const res = middleware(req);
  assert.equal(res.status, 200);

  const csp = res.headers.get('Content-Security-Policy') ?? '';
  assert.match(csp, /(?:^|;\s*)worker-src 'self' blob:(?:;|$)/);

  // Verify config.matcher excludes .mjs files while matching app pages
  assert.ok(Array.isArray(middlewareConfig.matcher) && middlewareConfig.matcher.length > 0);
  const matcherRegex = new RegExp(`^${middlewareConfig.matcher[0]}$`);
  assert.equal(matcherRegex.test('/pdf.worker.min.mjs'), false);
  assert.equal(matcherRegex.test('/assets/chunk.mjs'), false);
  assert.equal(matcherRegex.test('/dashboard'), true);
  assert.equal(matcherRegex.test('/reports/123'), true);
});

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
  url: 'http://localhost/centro-de-ajustes/fuentes-de-datos',
  pretendToBeVisual: true,
});
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
dom.window.PointerEvent = dom.window.MouseEvent;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};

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
  'PointerEvent',
  'KeyboardEvent',
  'DocumentFragment',
  'ShadowRoot',
]) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.self = dom.window;
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const { Provider } = require('react-redux');
const { toast } = require('sonner');
const { render, renderHook, cleanup, act, waitFor, screen } = require('@testing-library/react');

// Stub next/navigation useSearchParams before loading pages that import it
let activeSearchParams = new URLSearchParams();
const nextNavigationPath = require.resolve('next/navigation');
require.cache[nextNavigationPath] = {
  id: nextNavigationPath,
  filename: nextNavigationPath,
  loaded: true,
  exports: {
    useSearchParams: () => activeSearchParams,
    useRouter: () => ({ push() {}, replace() {}, back() {}, refresh() {} }),
    usePathname: () => '/centro-de-ajustes/fuentes-de-datos',
  },
};

// Stub lazy-loaded DataSourceModal so we can inspect open/mode/dataSourceId cleanly
const dataSourceModalPath = require.resolve('../src/components/appModals/DataSourceModal');
require.cache[dataSourceModalPath] = {
  id: dataSourceModalPath,
  filename: dataSourceModalPath,
  loaded: true,
  exports: {
    __esModule: true,
    default: function MockDataSourceModal({ open, mode, dataSourceId }) {
      return React.createElement('div', {
        'data-testid': 'mock-data-source-modal',
        'data-open': String(Boolean(open)),
        'data-mode': String(mode ?? ''),
        'data-id': dataSourceId ?? '',
      });
    },
  },
};

const { store } = require('../src/store/store');
const { setSession, clearSession, setSelectedCompany } = require('../src/store/authSlice');
const { fetchDataSources } = require('../src/store/dataSourceSlice');
const { invalidateParameters } = require('../src/store/parameterSlice');
const { clearScopedCache } = require('../src/api/scopedCache');
const virtualParamService = require('../src/api/virtualParamService');
const authorizationService = require('../src/api/authorizationService');
const { useParameterDataSync } = require('../src/hooks/useParameterDataSync');
const { useDeleteEntity } = require('../src/hooks/useDeleteEntity');
const DataSourcesPage = require('../src/app/(dashboard)/centro-de-ajustes/fuentes-de-datos/page.tsx').default;
const locale = require('../src/i18n').getLocaleTexts();

function makeSession(userId, companyIds) {
  return {
    user: {
      id: userId,
      name: `User ${userId}`,
      email: `${userId}@example.com`,
      companyIds,
      role: 'user',
      isActive: true,
    },
    accessToken: `token-${userId}`,
    expiresAt: `2099-01-01T00:00:00.000Z-${userId}`,
  };
}

function makeDataSource(id, companyId) {
  return {
    id,
    name: `Source ${id}`,
    companyId,
    typeOfOrigin: 1,
    status: 'active',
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

function seedCompanyAndDataSources(companyId, companyIds = [companyId], items = [makeDataSource('ds-1', companyId)]) {
  store.dispatch(setSession(makeSession('user-1', companyIds)));
  store.dispatch(setSelectedCompany(companyId));
  const reqId = `ds-req-${companyId}-${Date.now()}`;
  store.dispatch(fetchDataSources.pending(reqId, companyId));
  store.dispatch(fetchDataSources.fulfilled({ companyId, items }, reqId, companyId));
}

function createStoreWrapper() {
  return function StoreWrapper({ children }) {
    return React.createElement(Provider, { store }, children);
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  cleanup();
  store.dispatch(clearSession());
  clearScopedCache();
  activeSearchParams = new URLSearchParams();
  window.history.replaceState(null, '', '/centro-de-ajustes/fuentes-de-datos');
});

test('1a. useParameterDataSync({ enabled: false }) does not fetch parameters even when company and dataSources are loaded', async (t) => {
  seedCompanyAndDataSources('company-a');

  const fetchMock = t.mock.method(virtualParamService, 'getVirtualParamsByExternalDbs', async () => [
    makeVirtualParam('p-1', 'ds-1', 'sales', 'region'),
  ]);

  renderHook(() => useParameterDataSync({ enabled: false }), {
    wrapper: createStoreWrapper(),
  });

  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });

  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(store.getState().parameter.loadedAt, null);
  assert.equal(store.getState().parameter.items.length, 0);
});

test('1b. useParameterDataSync({ enabled: true }) fetches parameters and revalidates when invalidateParameters() increments invalidationEpoch', async (t) => {
  seedCompanyAndDataSources('company-a');

  let fetchCall = 0;
  const fetchMock = t.mock.method(virtualParamService, 'getVirtualParamsByExternalDbs', async (ids) => {
    fetchCall += 1;
    return [makeVirtualParam(`p-${fetchCall}`, ids[0], 'sales', `region_v${fetchCall}`)];
  });

  renderHook(() => useParameterDataSync({ enabled: true }), {
    wrapper: createStoreWrapper(),
  });

  await waitFor(() => {
    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(store.getState().parameter.items.length, 1);
  });
  assert.deepEqual(fetchMock.mock.calls[0].arguments[0], ['ds-1']);
  assert.equal(store.getState().parameter.items[0].name, 'region_v1');

  const epochBefore = store.getState().parameter.invalidationEpoch;

  await act(async () => {
    store.dispatch(invalidateParameters());
  });

  assert.equal(store.getState().parameter.invalidationEpoch, epochBefore + 1);

  await waitFor(() => {
    assert.equal(fetchMock.mock.callCount(), 2);
    assert.equal(store.getState().parameter.items[0]?.name, 'region_v2');
  });
  assert.deepEqual(fetchMock.mock.calls[1].arguments[0], ['ds-1']);
});

test('2a. DataSourcesPage blocks ?dataSourceId deep-link when user lacks read/update/sync permissions and shows access-denied state', async (t) => {
  seedCompanyAndDataSources('company-a');
  activeSearchParams = new URLSearchParams('dataSourceId=ds-1');

  t.mock.method(authorizationService, 'getCompanyPermissions', async (companyId) => ({
    companyId,
    roleKey: 'restricted',
    permissions: [],
  }));

  render(React.createElement(Provider, { store }, React.createElement(DataSourcesPage)));

  await waitFor(() => {
    assert.ok(screen.getByText(locale.pages.authorizationAdmin.denied));
  });

  const modal = await screen.findByTestId('mock-data-source-modal');
  assert.equal(modal.getAttribute('data-open'), 'false');
  assert.equal(modal.getAttribute('data-id'), '');
});

test('2b. DataSourcesPage closes an open modal cleanly when selectedCompanyId changes', async (t) => {
  seedCompanyAndDataSources('company-a', ['company-a', 'company-b']);
  activeSearchParams = new URLSearchParams('dataSourceId=ds-1');

  t.mock.method(authorizationService, 'getCompanyPermissions', async (companyId) => ({
    companyId,
    roleKey: 'analyst',
    permissions: [{ resource: 'data_source', action: 'read' }],
  }));

  render(React.createElement(Provider, { store }, React.createElement(DataSourcesPage)));

  await waitFor(() => {
    const modal = screen.getByTestId('mock-data-source-modal');
    assert.equal(modal.getAttribute('data-open'), 'true');
    assert.equal(modal.getAttribute('data-id'), 'ds-1');
  });

  await act(async () => {
    store.dispatch(setSelectedCompany('company-b'));
  });

  await waitFor(() => {
    const modal = screen.getByTestId('mock-data-source-modal');
    assert.equal(modal.getAttribute('data-open'), 'false');
    assert.equal(modal.getAttribute('data-id'), '');
  });
});

test('3a. useDeleteEntity does NOT call onRestore if deleteFn rejects after selectedCompanyId changes', async (t) => {
  t.mock.method(toast, 'error', () => {});
  t.mock.method(toast, 'success', () => {});

  store.dispatch(setSession(makeSession('user-1', ['company-a', 'company-b'])));
  store.dispatch(setSelectedCompany('company-a'));

  const pendingDelete = deferred();
  const removedIds = [];
  const restoredItems = [];
  const item = { id: 'item-1', name: 'Company A Item' };

  const { result } = renderHook(
    () =>
      useDeleteEntity({
        items: [item],
        getId: (entry) => entry.id,
        deleteFn: () => pendingDelete.promise,
        onRemove: (id) => removedIds.push(id),
        onRestore: (entry) => restoredItems.push(entry),
        messages: { success: 'Deleted', error: 'Failed' },
      }),
    { wrapper: createStoreWrapper() }
  );

  let removePromise;
  act(() => {
    removePromise = result.current.remove('item-1');
  });

  assert.deepEqual(removedIds, ['item-1']);

  act(() => {
    store.dispatch(setSelectedCompany('company-b'));
  });

  await act(async () => {
    pendingDelete.reject(new Error('Network failure'));
    await removePromise;
  });

  assert.equal(restoredItems.length, 0);
  assert.equal(result.current.status, 'error');
});

test('3b. useDeleteEntity calls onRestore with the removed item if deleteFn rejects while still on the same company', async (t) => {
  t.mock.method(toast, 'error', () => {});
  t.mock.method(toast, 'success', () => {});

  store.dispatch(setSession(makeSession('user-1', ['company-a', 'company-b'])));
  store.dispatch(setSelectedCompany('company-a'));

  const pendingDelete = deferred();
  const removedIds = [];
  const restoredItems = [];
  const item = { id: 'item-1', name: 'Company A Item' };

  const { result } = renderHook(
    () =>
      useDeleteEntity({
        items: [item],
        getId: (entry) => entry.id,
        deleteFn: () => pendingDelete.promise,
        onRemove: (id) => removedIds.push(id),
        onRestore: (entry) => restoredItems.push(entry),
        messages: { success: 'Deleted', error: 'Failed' },
      }),
    { wrapper: createStoreWrapper() }
  );

  let removePromise;
  act(() => {
    removePromise = result.current.remove('item-1');
  });

  assert.deepEqual(removedIds, ['item-1']);

  await act(async () => {
    pendingDelete.reject(new Error('Server error'));
    await removePromise;
  });

  assert.deepEqual(restoredItems, [item]);
  assert.equal(result.current.status, 'error');
});

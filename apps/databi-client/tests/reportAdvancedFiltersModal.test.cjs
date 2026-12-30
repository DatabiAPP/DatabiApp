const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { JSDOM } = require('jsdom');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' },
});
const tsconfig = require('../tsconfig.json');
require('tsconfig-paths').register({
  baseUrl: require('node:path').resolve(__dirname, '..'),
  paths: tsconfig.compilerOptions.paths,
});

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost',
  pretendToBeVisual: true,
});
for (const name of [
  'window',
  'document',
  'HTMLElement',
  'Element',
  'Node',
  'NodeFilter',
  'MutationObserver',
  'CustomEvent',
  'Event',
  'MouseEvent',
  'HTMLInputElement',
  'DocumentFragment',
  'ShadowRoot',
]) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.PointerEvent = dom.window.MouseEvent;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
dom.window.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
});

const React = require('react');
const { render, renderHook, act, fireEvent, cleanup, within, waitFor } = require('@testing-library/react');
const { TooltipProvider } = require('../src/components/ui/tooltip');
const { ExpandableListItem } = require('../src/components/expandableListItem');
const Modal = require('../src/components/reports/ReportAdvancedFiltersModal').default;
const { ReportAdvancedFilters } = require('../src/components/reports/ReportAdvancedFiltersModal');
const ReportResults = require('../src/components/reports/ReportResults').default;
const { buildReportColumns } = require('../src/components/reports/reportColumnUtils');
const {
  applyLocalFilters,
  buildLocalReportRows,
} = require('../src/components/reports/reportViewUtils');
const { getLocaleTexts } = require('../src/i18n');
const texts = getLocaleTexts().pages.clientReports;
const labels = {
  ...texts,
  title: texts.advancedFilters,
  description: texts.advancedFiltersDescription,
  selectionSearchClearLabel: getLocaleTexts().common.ariaLabels.clearSearch,
  timeTitle: texts.timeFiltersTitle,
  timeDescription: texts.timeFiltersDescription,
  operators: texts.filterOperators,
  boolTrue: 'True',
  boolFalse: 'False',
  cancel: getLocaleTexts().common.cancel,
};
const parameters = [
  { key: 'region', name: 'Region', type: 'text', tableName: 'test' },
  { key: 'customer', name: 'Customer', type: 'text', tableName: 'test' },
];
const filterParameters = [
  ...parameters,
  { key: 'amount', name: 'Amount', type: 'number', tableName: 'test' },
];

afterEach(() => { cleanup(); require('../src/api/scopedCache').clearScopedCache(); });

function mockReportViewerCompany(context, getSources, permissionKeys, dataSourcesState = { loading: false }) {
  const authorization = require('../src/api/authorizationService');
  require('../src/api/scopedCache').clearScopedCache();
  const storeHooks = require('../src/hooks/useStore');
  const { selectNormalizedDataSources } = require('../src/store/dataSourceSlice');
  const companyId = 'company-a';
  if (!dataSourcesState.loading && dataSourcesState.loadedCompanyId === undefined) {
    dataSourcesState.loadedCompanyId = companyId;
  }
  const state = {
    auth: { session: { expiresAt: '2026-12-01', user: { id: 'user-a', companyIds: [companyId] } } },
    dataSources: dataSourcesState,
  };
  context.mock.method(storeHooks, 'useAppSelector', (selector) =>
    selector === selectNormalizedDataSources ? getSources() : selector(state));
  context.mock.method(authorization, 'getCompanyPermissions', async (requestedCompanyId) => {
    assert.equal(requestedCompanyId, companyId);
    return {
      companyId,
      permissions: permissionKeys.map((key) => {
        const [resource, action] = key.split(':');
        return { resource, action };
      }),
    };
  });
}

function deferredResult() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

test('shared selects disable empty and unavailable options and re-enable when options arrive', () => {
  const { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } =
    require('../src/components/ui/select');
  function control(options, disabled = false) {
    return React.createElement(Select, { disabled },
      React.createElement(SelectTrigger, { 'aria-label': 'Opciones' },
        React.createElement(SelectValue, { placeholder: 'Seleccione' })),
      React.createElement(SelectContent, null,
        React.createElement(SelectGroup, null,
          React.createElement(SelectLabel, null, 'Grupo'),
          React.createElement(React.Fragment, null,
            options.map(option => React.createElement(SelectItem, {
              key: option.value, value: option.value, disabled: option.disabled,
            }, option.value))))));
  }
  const view = render(control([]));
  assert.equal(view.getByRole('combobox').disabled, true);
  view.rerender(control([{ value: 'a', disabled: true }]));
  assert.equal(view.getByRole('combobox').disabled, true);
  view.rerender(control([{ value: 'a' }]));
  assert.equal(view.getByRole('combobox').disabled, false);
  view.rerender(control([{ value: 'a' }], true));
  assert.equal(view.getByRole('combobox').disabled, true);
  view.rerender(control([]));
  assert.equal(view.getByRole('combobox').disabled, true);
});

test('shared filters disable empty datasets even when they include an all option', () => {
  const { FilterSelect } = require('../src/components/filters/FilterSelect');
  const { StatusFilter } = require('../src/components/dataSources/filters/StatusFilter');
  const { SelectOptions } = require('../src/components/SelectOptions');
  function controls(hasOptions) {
    const props = {
      value: '', options: hasOptions ? ['active'] : [], onChange() {},
      allLabel: 'Todos', label: 'Filtro', placeholder: 'Estado', statusLabels: {},
    };
    return React.createElement(React.Fragment, null,
      React.createElement(FilterSelect, props),
      React.createElement(StatusFilter, props),
      React.createElement(SelectOptions, {
        options: hasOptions ? new Map([[0, 'Activo']]) : new Map(),
        onChange() {}, allLabel: 'Todos', placeholder: 'Origen',
      }));
  }
  const view = render(controls(false));
  assert.ok(view.getAllByRole('combobox').every(control => control.disabled));
  view.rerender(controls(true));
  assert.ok(view.getAllByRole('combobox').every(control => !control.disabled));
});

test('report viewer automatically selects the first source and report and ignores stale catalogs', async context => {
  const services = require('../src/api/reportServices');
  const preferences = require('../src/api/viewPreferenceService');
  const ReportViewer = require('../src/components/reports/ReportViewer').default;
  const { FileText } = require('lucide-react');
  let sources = [];
  const sourceState = { loading: true };
  mockReportViewerCompany(context, () => sources, ['report:read', 'report:run'], sourceState);
  const firstCatalog = deferredResult();
  const secondCatalog = deferredResult();
  const obsoleteCatalog = deferredResult();
  const catalogs = [firstCatalog, secondCatalog, obsoleteCatalog];
  const fetchCatalog = context.mock.method(services, 'fetchReports', () => catalogs.shift().promise);
  context.mock.method(services, 'fetchReportTemplates', async () => []);
  context.mock.method(services, 'fetchReportSnapshots', async () => []);
  context.mock.method(preferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));
  const run = context.mock.fn(async () => ({ data: [] }));
  const locale = getLocaleTexts();
  const element = React.createElement(TooltipProvider, null, React.createElement(ReportViewer, {
    labels: texts, commonLabels: { ...locale.common, ...locale.pages.dataViewer }, icon: FileText,
    reportAliases: {}, allowedReportKeys: ['first', 'second', 'other'],
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: run,
  }));
  const view = render(element);
  assert.equal(view.queryByRole('combobox', { name: texts.selectSource }), null);
  assert.equal(fetchCatalog.mock.callCount(), 0);
  sources = [
    { id: 'source-a', name: 'Fuente A', typeOfOrigin: 0, tables: [] },
    { id: 'source-b', name: 'Fuente B', typeOfOrigin: 0, tables: [] },
  ];
  sourceState.loading = false;
  sourceState.loadedCompanyId = 'company-a';
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  await waitFor(() => assert.equal(fetchCatalog.mock.callCount(), 1));
  assert.equal(fetchCatalog.mock.calls[0].arguments[0], 'source-a');
  assert.equal(view.getByRole('combobox', { name: texts.selectSource }).textContent, 'Fuente A');
  assert.equal(view.queryByRole('combobox', { name: texts.selectReport }), null);
  const report = key => ({
    key, name: key, endpoint: '/run', filters: [], parameters: [],
    columns: [{ key: 'name', label: 'Nombre' }],
  });
  await act(async () => firstCatalog.resolve({
    reports: [report('excluded'), report('first'), report('second')],
  }));
  await waitFor(() => assert.equal(run.mock.callCount(), 1));
  assert.equal(view.getByRole('combobox', { name: texts.selectReport }).textContent, 'first');
  fireEvent.keyDown(view.getByRole('combobox', { name: texts.selectReport }), { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: 'second' }));
  await waitFor(() => assert.equal(run.mock.callCount(), 2));
  sourceState.loading = true;
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(view.getByRole('combobox', { name: texts.selectReport }).textContent, 'second');
  assert.equal(fetchCatalog.mock.callCount(), 1);
  sourceState.loading = false;
  sources = sources.map(source => ({ ...source, lastSync: '2026-12-07' }));
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(fetchCatalog.mock.callCount(), 1);
  assert.equal(run.mock.callCount(), 2);
  sources = sources.map(source => ({ ...source, tables: [{ name: 'Customer', params: [] }] }));
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  await waitFor(() => assert.equal(fetchCatalog.mock.callCount(), 2));
  await act(async () => secondCatalog.resolve({ reports: [report('first'), report('second')] }));
  assert.equal(view.getByRole('combobox', { name: texts.selectReport }).textContent, 'second');
  fireEvent.keyDown(view.getByRole('combobox', { name: texts.selectSource }), { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: 'Fuente B' }));
  await waitFor(() => assert.equal(fetchCatalog.mock.callCount(), 3));
  assert.equal(view.queryByRole('combobox', { name: texts.selectReport }), null);
  sources = [sources[0]];
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  await waitFor(() => assert.equal(fetchCatalog.mock.calls[2].arguments[1].aborted, true));
  assert.equal(fetchCatalog.mock.callCount(), 3);
  assert.equal(view.getByRole('combobox', { name: texts.selectSource }).textContent, 'Fuente A');
  await waitFor(() => assert.equal(view.getByRole('combobox', { name: texts.selectReport }).textContent, 'first'));
  await act(async () => obsoleteCatalog.resolve({ reports: [report('other')] }));
  assert.equal(view.getByRole('combobox', { name: texts.selectReport }).textContent, 'first');
  const emptyCatalog = deferredResult();
  catalogs.push(emptyCatalog);
  sources = sources.map(source => ({ ...source, tables: [{ name: 'Vendor', params: [] }] }));
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  await waitFor(() => assert.equal(fetchCatalog.mock.callCount(), 4));
  assert.equal(view.getByRole('combobox', { name: texts.selectSource }).textContent, 'Fuente A');
  await act(async () => emptyCatalog.resolve({ reports: [] }));
  assert.equal(view.getByRole('combobox', { name: texts.selectReport }).disabled, true);
  sources = [];
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(view.getByRole('combobox', { name: texts.selectSource }).disabled, true);
});

test('sales totals menu displays consolidated CRC without converting native customer rows', async context => {
  const services = require('../src/api/reportServices');
  const preferences = require('../src/api/viewPreferenceService');
  const ReportViewer = require('../src/components/reports/ReportViewer').default;
  const { FileText } = require('lucide-react');
  const sources = [{ id: 'source-a', name: 'Fuente', typeOfOrigin: 0, tables: [] }];
  mockReportViewerCompany(context, () => sources, ['report:read', 'report:run']);
  const report = {
    key: 'sales', name: 'Ventas por cliente', endpoint: '/sales/run', filters: [], parameters: [],
    viewFeatures: { totals: true, pivot: false },
    columns: [
      { key: 'currency', label: 'Moneda' },
      { key: 'customerName', label: 'Cliente' },
      { key: 'netSales', label: 'Monto Venta', type: 'number' },
    ],
  };
  context.mock.method(services, 'fetchReports', async () => ({ reports: [report] }));
  context.mock.method(services, 'fetchReportTemplates', async () => []);
  context.mock.method(services, 'fetchReportSnapshots', async () => []);
  context.mock.method(preferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));
  const run = context.mock.fn(async () => ({
    data: [
      { customerName: 'Cliente CRC', currency: 'CRC', netSales: 105,
        _homeCurrency: { currency: 'CRC', values: { netSales: '105' } } },
      { customerName: 'Cliente USD', currency: 'USD', netSales: 8,
        _homeCurrency: { currency: 'CRC', values: { netSales: '4000' } } },
    ],
    summary: {
      label: 'Total', values: {}, valuesByCurrency: { CRC: { netSales: 105 }, USD: { netSales: 8 } },
      homeCurrency: { currency: 'CRC', values: { netSales: '4105' } },
    },
  }));
  const locale = getLocaleTexts();
  const view = render(React.createElement(TooltipProvider, null, React.createElement(ReportViewer, {
    labels: texts, commonLabels: { ...locale.common, ...locale.pages.dataViewer }, icon: FileText,
    reportAliases: {}, createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: run,
  })));
  await waitFor(() => assert.ok(view.getByText('Cliente USD')));
  assert.equal(run.mock.calls[0].arguments[1].filters.salesCustomerMode, 'customerCurrency');
  const tableRows = () => [...view.container.querySelectorAll('.report-screen-only tbody tr')];
  const initialRows = tableRows().map(row => row.textContent);
  // 3 default summary rows (CRC, USD, consolidated) + 2 native customer rows
  assert.equal(initialRows.length, 5);
  assert.ok(tableRows()[2].textContent.includes(texts.consolidatedHomeCurrency));
  assert.ok(tableRows()[2].textContent.includes(
    new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(4105)
  ));
  const nativeRows = initialRows.slice(3);
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.viewerColumnsRows }), { key: 'ArrowRight' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.totalsMenu }), { key: 'ArrowRight' });
  const consolidatedControl = view.getByRole('menuitemcheckbox', { name: texts.totalOptions.consolidated });
  assert.equal(consolidatedControl.getAttribute('aria-checked'), 'true');
  fireEvent.click(consolidatedControl);
  await waitFor(() => assert.equal(tableRows().length, 4));
  assert.deepEqual(tableRows().slice(2).map(row => row.textContent), nativeRows);
  assert.equal(run.mock.callCount(), 1);
  fireEvent.click(consolidatedControl);
  await waitFor(() => assert.equal(tableRows().length, 5));
  assert.deepEqual(tableRows().slice(3).map(row => row.textContent), nativeRows);
});

test('report preferences accept rapid changes in order and restore the last saved value on failure', async (context) => {
  const preferences = require('../src/api/viewPreferenceService');
  const { toast } = require('sonner');
  const { useColumnVisibilityPreference } = require('../src/hooks/useColumnVisibilityPreference');
  context.mock.method(preferences, 'getViewPreference', async () => ({
    hiddenColumnKeys: [], numberFormat: 'standard', amountScale: 'units',
  }));
  const firstSave = deferredResult();
  const lastSave = deferredResult();
  const save = context.mock.method(preferences, 'saveReportNumberFormat', async (_source, _key, value) => {
    if (value === 'whole') return firstSave.promise;
    if (value === 'standard') return lastSave.promise;
    return {};
  });
  const notify = context.mock.method(toast, 'error', () => {});
  const hook = renderHook(() => useColumnVisibilityPreference({
    viewType: 'report', externalDbId: 'source-a', viewKey: 'report-a',
  }));
  await waitFor(() => assert.equal(hook.result.current.numberFormatUnavailable, false));
  act(() => {
    hook.result.current.saveNumberFormat('whole');
    hook.result.current.saveNumberFormat('whole-accounting');
    hook.result.current.saveNumberFormat('standard');
  });
  assert.equal(hook.result.current.numberFormat, 'standard');
  await waitFor(() => assert.equal(save.mock.calls.length, 1));
  await act(async () => firstSave.resolve({}));
  await waitFor(() => assert.equal(save.mock.calls.length, 3));
  assert.deepEqual(save.mock.calls.map((call) => call.arguments[2]), ['whole', 'whole-accounting', 'standard']);
  await act(async () => lastSave.reject(new Error('save failed')));
  assert.equal(hook.result.current.numberFormat, 'whole-accounting');
  assert.equal(notify.mock.calls.length, 1);
});

test('a failed scale save does not discard a newer queued selection', async (context) => {
  const preferences = require('../src/api/viewPreferenceService');
  const { toast } = require('sonner');
  const { useColumnVisibilityPreference } = require('../src/hooks/useColumnVisibilityPreference');
  context.mock.method(preferences, 'getViewPreference', async () => ({
    hiddenColumnKeys: [], numberFormat: 'standard', amountScale: 'units',
  }));
  const firstSave = deferredResult();
  const save = context.mock.method(preferences, 'saveReportAmountScale', async (_source, _key, value) => {
    if (value === 'thousands') return firstSave.promise;
    return {};
  });
  const notify = context.mock.method(toast, 'error', () => {});
  const hook = renderHook(() => useColumnVisibilityPreference({
    viewType: 'report', externalDbId: 'source-a', viewKey: 'report-a',
  }));
  await waitFor(() => assert.equal(hook.result.current.amountScaleUnavailable, false));
  act(() => {
    hook.result.current.saveAmountScale('thousands');
    hook.result.current.saveAmountScale('millions');
  });
  await waitFor(() => assert.equal(save.mock.calls.length, 1));
  assert.equal(hook.result.current.amountScale, 'millions');
  await act(async () => firstSave.reject(new Error('save failed')));
  await waitFor(() => assert.equal(save.mock.calls.length, 2));
  assert.deepEqual(save.mock.calls.map((call) => call.arguments[2]), ['thousands', 'millions']);
  assert.equal(hook.result.current.amountScale, 'millions');
  assert.equal(notify.mock.calls.length, 1);
});

test('a pending scale save stays isolated across scopes and wins over an overlapping stale load', async (context) => {
  const preferences = require('../src/api/viewPreferenceService');
  const { useColumnVisibilityPreference } = require('../src/hooks/useColumnVisibilityPreference');
  const save = deferredResult();
  const reload = deferredResult();
  let loadsForA = 0;
  const initial = { hiddenColumnKeys: [], numberFormat: 'standard', amountScale: 'units' };
  context.mock.method(preferences, 'getViewPreference', async (_type, source) => {
    if (source === 'source-a' && ++loadsForA === 2) return reload.promise;
    return initial;
  });
  context.mock.method(preferences, 'saveReportAmountScale', async () => save.promise);
  const hook = renderHook(({ source }) => useColumnVisibilityPreference({
    viewType: 'report', externalDbId: source, viewKey: 'report-a',
  }), { initialProps: { source: 'source-a' } });
  await waitFor(() => assert.equal(hook.result.current.amountScaleUnavailable, false));
  act(() => hook.result.current.saveAmountScale('millions'));
  hook.rerender({ source: 'source-b' });
  await waitFor(() => assert.equal(hook.result.current.amountScaleUnavailable, false));
  assert.equal(hook.result.current.amountScale, 'units');
  hook.rerender({ source: 'source-a' });
  await waitFor(() => assert.equal(loadsForA, 2));
  await act(async () => save.resolve({}));
  await act(async () => reload.resolve(initial));
  await waitFor(() => assert.equal(hook.result.current.amountScale, 'millions'));
});

test('source revalidation keeps the report and filter modal stable and local visibility does not refetch', async (context) => {
  const services = require('../src/api/reportServices');
  const preferences = require('../src/api/viewPreferenceService');
  context.mock.method(preferences, 'getViewPreference', async () => ({
    hiddenColumnKeys: [], hasColumnVisibilityPreference: true, numberFormat: 'standard', amountScale: 'units',
  }));
  const scaleSave = deferredResult();
  const formatSave = deferredResult();
  let firstScaleSave = true;
  let firstFormatSave = true;
  const saveScale = context.mock.method(preferences, 'saveReportAmountScale', async () => {
    if (!firstScaleSave) return {};
    firstScaleSave = false;
    return scaleSave.promise;
  });
  const saveFormat = context.mock.method(preferences, 'saveReportNumberFormat', async () => {
    if (!firstFormatSave) return {};
    firstFormatSave = false;
    return formatSave.promise;
  });
  const exportUtils = require('../src/components/reports/reportExportSections');
  const buildExportSections = context.mock.method(exportUtils, 'buildExportSections');
  const ReportViewer = require('../src/components/reports/ReportViewer').default;
  const { FileText } = require('lucide-react');
  const response = deferredResult();
  const template = {
    id: 'template-a', name: 'Guardada', externalDbId: 'source-a', reportKey: 'customer-list',
    filters: {}, updatedAt: '2026-10-14',
  };
  const report = {
    key: 'customer-list', name: 'Clientes', endpoint: '/customer-list/run', filters: [],
    viewFeatures: { totals: false, pivot: false, ranking: false },
    parameters: [{ key: 'route', name: 'Ruta', type: 'text', tableName: 'Customer' }],
    columns: [
      { key: 'name', label: 'Nombre' },
      { key: 'balance', label: 'Saldo', type: 'number' },
      { key: 'quantity', label: 'Cantidad', type: 'number', format: 'number' },
      { key: 'rate', label: 'Tasa', type: 'number', format: 'percent' },
    ],
  };
  let sources = [{ id: 'source-a', name: 'Fuente', typeOfOrigin: 0, tables: [{ name: 'Customer', params: [] }] }];
  let catalogRequests = 0;
  let reportRequests = 0;
  let catalogReports = [report];
  mockReportViewerCompany(context, () => sources, ['report:read', 'report:run', 'report:export', 'report_template:read']);
  const printReport = context.mock.method(services, 'printReport', async () => {});
  context.mock.method(services, 'fetchReportTemplates', async () => [template]);
  context.mock.method(services, 'fetchReportSnapshots', async () => []);
  context.mock.method(services, 'fetchReports', async () => {
    catalogRequests += 1;
    return { reports: catalogReports };
  });
  const locale = getLocaleTexts();
  const element = React.createElement(TooltipProvider, null, React.createElement(ReportViewer, {
    labels: texts, commonLabels: { ...locale.common, ...locale.pages.dataViewer }, icon: FileText,
    reportAliases: {}, createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: async () => {
      reportRequests += 1;
      return response.promise;
    },
  }));
  const view = render(element);
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  assert.equal(view.queryByText(texts.totalsMenu), null);
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.viewerColumnsRows }), { key: 'ArrowRight' });
  assert.ok(view.getByRole('menuitem', { name: texts.totalsMenu }).querySelector('svg'));
  assert.ok(view.getByRole('menuitem', { name: texts.rowVisibilitySummary }).querySelector('svg'));
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.totalsMenu }), { key: 'ArrowRight' });
  const crcTotal = view.getByRole('menuitemcheckbox', { name: texts.totalOptions.CRC });
  const usdTotal = view.getByRole('menuitemcheckbox', { name: texts.totalOptions.USD });
  assert.equal(crcTotal.querySelector('svg.lucide-coins').outerHTML, usdTotal.querySelector('svg.lucide-coins').outerHTML);
  assert.equal(crcTotal.getAttribute('aria-checked'), 'true');
  act(() => crcTotal.focus());
  fireEvent.click(crcTotal);
  assert.equal(crcTotal.getAttribute('aria-checked'), 'false');
  assert.equal(document.activeElement, crcTotal);
  fireEvent.keyDown(crcTotal, { key: 'ArrowLeft' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.totalsMenu }), { key: 'ArrowLeft' });
  const savedTemplates = view.getByRole('menuitem', { name: texts.viewSavedTemplates });
  await waitFor(() => assert.equal(savedTemplates.hasAttribute('data-disabled'), false));
  fireEvent.click(savedTemplates);
  await waitFor(() => assert.ok(view.getByRole('button', { name: `${texts.loadTemplate}: Guardada` })));
  fireEvent.click(view.getByRole('button', { name: `${texts.loadTemplate}: Guardada` }));
  await waitFor(() => assert.equal(view.getByRole('button', { name: texts.confirmLoadTemplate }).disabled, false));
  fireEvent.click(view.getByRole('button', { name: texts.confirmLoadTemplate }));
  assert.equal(view.getByRole('status').textContent, texts.loading);
  assert.equal(view.queryByText(texts.noResults), null);
  await waitFor(() => assert.equal(reportRequests, 2));
  const rows = Array.from({ length: 120 }, (_, index) => ({
    name: index === 0 ? 'Ana' : `Cliente ${index}`,
    balance: index === 0 ? -9000.5 : 10,
    currency: 'CRC',
    quantity: 3,
    rate: 10,
  }));
  await act(async () => response.resolve({ data: rows }));
  await waitFor(() => assert.ok(view.getAllByText('Ana').length));
  assert.equal(view.container.querySelector('.report-print-table'), null);
  assert.equal(view.container.querySelectorAll('.report-screen-only tbody tr').length, 50);
  assert.equal(buildExportSections.mock.calls.length, 0);
  act(() => window.dispatchEvent(new Event('beforeprint')));
  assert.equal(view.container.querySelectorAll('.report-print-table tbody tr').length, 120);
  act(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(view.container.querySelector('.report-print-table'), null);
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.export }), { key: 'ArrowRight' });
  fireEvent.click(view.getByRole('menuitem', { name: texts.printReport }));
  await waitFor(() => assert.equal(printReport.mock.calls.length, 1));
  assert.equal(buildExportSections.mock.calls.length, 1);
  assert.equal(printReport.mock.calls[0].arguments[3][0].rows.length, 120);
  const columnWidths = () => [...view.container.querySelectorAll('.report-screen-only col')].map(column => column.style.width);
  const fittedWidths = columnWidths();
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  assert.ok(view.getByText(locale.common.viewerMenu));
  assert.equal(view.queryByText(texts.totalsMenu), null);
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.viewerColumnsRows }), { key: 'ArrowRight' });
  const sizingItem = view.getByRole('menuitem', { name: locale.common.columnSizing.release });
  act(() => sizingItem.focus());
  fireEvent.click(sizingItem);
  assert.notDeepEqual(columnWidths(), fittedWidths);
  assert.equal(document.activeElement, sizingItem);
  fireEvent.click(view.getByRole('menuitem', { name: locale.common.columnSizing.fit }));
  assert.deepEqual(columnWidths(), fittedWidths);
  fireEvent.keyDown(view.getByRole('menuitem', { name: locale.common.columnSizing.release }), { key: 'ArrowLeft' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.viewerFormatting }), { key: 'ArrowRight' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.numberFormat }), { key: 'ArrowRight' });
  const standardFormat = view.getByRole('menuitemradio', { name: texts.numberFormats.standard });
  assert.equal(standardFormat.getAttribute('aria-checked'), 'true');
  assert.ok(standardFormat.firstElementChild.classList.contains('right-2'));
  assert.ok(standardFormat.firstElementChild.querySelector('svg'));
  const wholeFormat = view.getByRole('menuitemradio', { name: texts.numberFormats.whole });
  act(() => wholeFormat.focus());
  fireEvent.click(wholeFormat);
  await waitFor(() => assert.equal(saveFormat.mock.calls.at(-1).arguments[2], 'whole'));
  assert.equal(document.activeElement, wholeFormat);
  assert.equal(wholeFormat.getAttribute('aria-disabled'), null);
  assert.equal(wholeFormat.getAttribute('aria-checked'), 'true');
  const parentheses = view.getByRole('menuitemcheckbox', { name: texts.numberFormats.accounting });
  act(() => parentheses.focus());
  fireEvent.click(parentheses);
  assert.equal(parentheses.getAttribute('aria-checked'), 'true');
  assert.equal(saveFormat.mock.calls.length, 1);
  assert.equal(document.activeElement, parentheses);
  await act(async () => formatSave.resolve({}));
  await waitFor(() => assert.equal(saveFormat.mock.calls.at(-1).arguments[2], 'whole-accounting'));
  await waitFor(() => assert.equal(parentheses.getAttribute('aria-checked'), 'true'));
  assert.equal(document.activeElement, parentheses);
  await waitFor(() => assert.match(view.container.querySelector('.report-screen-only tbody').textContent, /\(₡9\u00a0001\)/));
  fireEvent.click(view.getByRole('menuitemradio', { name: texts.numberFormats.standard }));
  await waitFor(() => assert.equal(saveFormat.mock.calls.at(-1).arguments[2], 'accounting'));
  assert.equal(parentheses.getAttribute('aria-checked'), 'true');
  fireEvent.click(parentheses);
  await waitFor(() => assert.equal(saveFormat.mock.calls.at(-1).arguments[2], 'standard'));
  fireEvent.keyDown(parentheses, { key: 'ArrowLeft' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.amountScale }), { key: 'ArrowRight' });
  for (const [scale, symbol] of [['units', 'U'], ['thousands', 'K'], ['millions', 'M']]) {
    const option = view.getByRole('menuitemradio', { name: texts.amountScales[scale] });
    assert.equal(option.children[1].textContent, symbol);
    assert.equal(option.children[1].getAttribute('aria-hidden'), 'true');
    assert.ok(option.firstElementChild.classList.contains('right-2'));
  }
  const unitsOption = view.getByRole('menuitemradio', { name: texts.amountScales.units });
  assert.equal(unitsOption.getAttribute('aria-checked'), 'true');
  assert.ok(unitsOption.firstElementChild.querySelector('svg'));
  const millionsOption = view.getByRole('menuitemradio', { name: texts.amountScales.millions });
  act(() => millionsOption.focus());
  fireEvent.click(millionsOption);
  await waitFor(() => assert.equal(saveScale.mock.calls.length, 1));
  assert.deepEqual(saveScale.mock.calls[0].arguments, ['source-a', 'customer-list', 'millions']);
  assert.equal(document.activeElement, millionsOption);
  assert.equal(millionsOption.getAttribute('aria-disabled'), null);
  assert.equal(millionsOption.getAttribute('aria-checked'), 'true');
  await act(async () => scaleSave.resolve({}));
  await waitFor(() => assert.equal(millionsOption.getAttribute('aria-checked'), 'true'));
  const scaledHeader = await waitFor(() => view.getByRole('button', { name: /^Saldo \[M\]:/, hidden: true }));
  const headerParts = scaledHeader.firstElementChild.children;
  assert.equal(headerParts[0].textContent, 'Saldo');
  assert.equal(headerParts[1].textContent, '[M]');
  assert.ok(headerParts[2].querySelector('svg'));
  assert.equal(view.queryByRole('button', { name: texts.amountScaleLegend.millions }), null);
  for (const label of ['Nombre', 'Cantidad', 'Tasa']) {
    const header = [...view.container.querySelectorAll('.report-screen-only th')].find((item) => item.textContent.includes(label));
    assert.ok(header);
    assert.equal(header.textContent.includes('[M]'), false);
  }
  assert.ok(view.getAllByText('₡0,00').length);
  assert.ok(view.container.querySelector('.report-print-meta').textContent.includes(texts.amountScaleLegend.millions));
  fireEvent.keyDown(view.getByRole('menuitemradio', { name: texts.amountScales.millions }), { key: 'ArrowLeft' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.amountScale }), { key: 'ArrowLeft' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.export }), { key: 'ArrowRight' });
  fireEvent.click(view.getByRole('menuitem', { name: texts.printReport }));
  await waitFor(() => assert.equal(printReport.mock.calls.length, 2));
  assert.equal(printReport.mock.calls[1].arguments[5], 'millions');
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.viewerFormatting }), { key: 'ArrowRight' });
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.amountScale }), { key: 'ArrowRight' });
  for (const [scale, symbol] of [['thousands', 'K'], ['units', null]]) {
    fireEvent.click(view.getByRole('menuitemradio', { name: texts.amountScales[scale] }));
    await waitFor(() => assert.equal(saveScale.mock.calls.at(-1).arguments[2], scale));
    if (symbol) {
      await waitFor(() => assert.ok(view.getByRole('button', { name: new RegExp(`^Saldo \\[${symbol}\\]:`), hidden: true })));
    } else {
      assert.equal(view.queryByRole('button', { name: /^Saldo \[[KM]\]:/, hidden: true }), null);
    }
  }
  fireEvent.keyDown(view.getByRole('menuitemradio', { name: texts.amountScales.units }), { key: 'Escape' });
  const hideControls = view.getByRole('button', { name: texts.hideControls });
  const controls = document.getElementById(hideControls.getAttribute('aria-controls'));
  fireEvent.click(hideControls);
  assert.equal(controls.getAttribute('data-state'), 'closed');
  assert.equal(controls.hasAttribute('inert'), true);
  fireEvent.click(view.getByRole('button', { name: texts.showControls }));
  assert.equal(controls.getAttribute('data-state'), 'open');
  assert.equal(reportRequests, 2);
  fireEvent.click(view.getByRole('button', { name: texts.advancedFilters }));
  const beforeRefresh = catalogRequests;
  sources = sources.map((source) => ({ ...source, tables: source.tables.map((table) => ({ ...table, lastSync: '2026-10-14' })) }));
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.ok(view.getByRole('dialog'));
  assert.ok(view.getByText(texts.groupingTitle));
  assert.equal(view.queryByText(texts.rankingTitle), null);
  assert.equal(view.queryByRole('button', { name: texts.pivotBy }), null);
  assert.equal(catalogRequests, beforeRefresh);
  assert.equal(reportRequests, 2);
  expandSection(view, texts.columnVisibility);
  fireEvent.click(view.getByRole('checkbox', { name: 'Nombre' }));
  fireEvent.click(view.getByRole('button', { name: texts.applyFilters }));
  await act(async () => {});
  assert.equal(reportRequests, 2);
  catalogReports = [];
  sources = sources.map((source) => ({ ...source, tables: [] }));
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  await waitFor(() => assert.equal(catalogRequests, beforeRefresh + 1));
  await waitFor(() => assert.equal(view.queryByText(texts.loading), null));
});

test('item listing keeps search first and hides unsupported report controls', async (context) => {
  const services = require('../src/api/reportServices');
  const preferences = require('../src/api/viewPreferenceService');
  context.mock.method(preferences, 'getViewPreference', async () => ({
    hiddenColumnKeys: ['family'], hasColumnVisibilityPreference: true,
  }));
  const saveLayout = context.mock.method(preferences, 'saveViewPreference', async (_type, _source, _key, hiddenColumnKeys, columnOrder) => ({
    hiddenColumnKeys, columnOrder, hasColumnVisibilityPreference: true,
  }));
  const ReportViewer = require('../src/components/reports/ReportViewer').default;
  const { FileText } = require('lucide-react');
  const template = {
    id: 'item-template', name: 'Artículos', externalDbId: 'source-a', reportKey: 'item-list',
    filters: {}, updatedAt: '2026-10-14',
  };
  const report = {
    key: 'item-list', name: 'Artículos', endpoint: '/item-list/run', filters: [],
    viewFeatures: { totals: false, pivot: false, ranking: false },
    parameters: [{ key: 'family', name: 'Familia', type: 'text', tableName: 'Items' }],
    columns: [{ key: 'Id', label: 'Id Articulo', defaultVisible: true }, { key: 'family', label: 'Familia' }],
  };
  mockReportViewerCompany(context, () => [
    { id: 'source-a', name: 'Fuente', typeOfOrigin: 0, tables: [{ name: 'Items', params: [] }] },
  ], ['report:read', 'report:run', 'report_template:read']);
  context.mock.method(services, 'fetchReportTemplates', async () => [template]);
  context.mock.method(services, 'fetchReportSnapshots', async () => []);
  context.mock.method(services, 'fetchReports', async () => ({ reports: [report] }));
  const locale = getLocaleTexts();
  const view = render(React.createElement(TooltipProvider, null, React.createElement(ReportViewer, {
    labels: texts, commonLabels: { ...locale.common, ...locale.pages.dataViewer }, icon: FileText,
    reportAliases: {}, createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: async () => ({ data: [{ Id: 'i1', family: 'Herramientas' }] }),
  })));
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  const saved = view.getByRole('menuitem', { name: texts.viewSavedTemplates });
  await waitFor(() => assert.equal(saved.hasAttribute('data-disabled'), false));
  fireEvent.click(saved);
  await waitFor(() => fireEvent.click(view.getByRole('button', { name: `${texts.loadTemplate}: Artículos` })));
  await waitFor(() => assert.equal(view.getByRole('button', { name: texts.confirmLoadTemplate }).disabled, false));
  fireEvent.click(view.getByRole('button', { name: texts.confirmLoadTemplate }));
  await waitFor(() => assert.ok(view.getAllByText('i1').length));
  const searchSection = view.container.querySelector('search');
  assert.equal(searchSection.getAttribute('aria-label'), texts.selectFilters);
  const controls = [...searchSection.querySelectorAll('input,button')];
  assert.equal(controls[0].getAttribute('aria-label'), locale.common.search);
  assert.ok(controls.some(control => control.getAttribute('aria-label') === texts.clearFilters));
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  assert.equal(view.queryByText(texts.totalsMenu), null);
  fireEvent.keyDown(view.getByRole('menuitem', { name: texts.viewerColumnsRows }), { key: 'ArrowRight' });
  fireEvent.click(view.getByRole('menuitem', { name: locale.common.columnVisibility.layoutTitle }));
  const picker = within(view.getByRole('dialog', { name: locale.common.columnVisibility.layoutTitle }));
  fireEvent.click(picker.getByRole('checkbox', { name: 'Familia' }));
  fireEvent.click(picker.getByRole('button', { name: 'Subir Familia' }));
  fireEvent.click(picker.getByRole('button', { name: locale.common.columnVisibility.apply }));
  await waitFor(() => {
    const headers = view.getAllByRole('columnheader');
    assert.match(headers[0].textContent, /Familia/);
    assert.match(headers[1].textContent, /Id articulo/i);
    assert.deepEqual(saveLayout.mock.calls[0]?.arguments, ['report', 'source-a', 'item-list', [], ['family', 'Id']]);
  });
  fireEvent.click(view.getByRole('button', { name: texts.advancedFilters }));
  assert.ok(view.getByText(texts.groupingTitle));
  assert.equal(view.queryByText(texts.rankingTitle), null);
  assert.equal(view.queryByRole('button', { name: texts.pivotBy }), null);
  expandSection(view, texts.columnVisibility);
  assert.ok(view.getByRole('checkbox', { name: 'Familia' }));
  fireEvent.click(view.getByRole('button', { name: labels.cancel }));
  const search = within(searchSection).getByRole('textbox', { name: locale.common.search });
  fireEvent.change(search, { target: { value: 'Herram' } });
  assert.equal(view.queryByRole('button', { name: texts.appliedReportContext }), null);
  const contextToggle = await view.findByRole('button', { name: texts.appliedReportContext });
  const contextPanel = document.getElementById(contextToggle.getAttribute('aria-controls'));
  assert.equal(contextToggle.getAttribute('aria-expanded'), 'false');
  fireEvent.click(contextToggle);
  assert.ok(within(contextPanel).getByText('Herram'));
  fireEvent.click(contextToggle);
  assert.equal(contextToggle.getAttribute('aria-expanded'), 'false');
  assert.equal(contextPanel.hasAttribute('inert'), true);
  assert.ok(view.getByRole('cell', { name: 'Herramientas' }));
  fireEvent.click(view.getByRole('button', { name: texts.hideControls }));
  fireEvent.click(contextToggle);
  assert.ok(within(contextPanel).getByText('Herram'));
  fireEvent.click(view.getByRole('button', { name: texts.showControls }));
  fireEvent.click(within(searchSection).getByRole('button', { name: texts.clearFilters }));
  await waitFor(() => assert.equal(view.queryByRole('button', { name: texts.appliedReportContext }), null));
});

test('template queries wait for the session and company and ignore responses from a previous scope', async (context) => {
  const services = require('../src/api/reportServices');
  const { useReportTemplates } = require('../src/hooks/useReportTemplates');
  const first = deferredResult();
  const second = deferredResult();
  const fetchTemplates = context.mock.method(services, 'fetchReportTemplates', (companyId) =>
    companyId === 'company-a' ? first.promise : second.promise);
  const hook = renderHook(({ scope, companyId }) => useReportTemplates(scope, false, companyId), {
    initialProps: { scope: null, companyId: null },
  });
  hook.rerender({ scope: 'user-a', companyId: null });
  assert.equal(fetchTemplates.mock.calls.length, 0);
  hook.rerender({ scope: 'user-a:company-a', companyId: 'company-a' });
  hook.rerender({ scope: 'user-a:company-b', companyId: 'company-b' });
  assert.deepEqual(fetchTemplates.mock.calls.map(({ arguments: [companyId] }) => companyId), ['company-a', 'company-b']);
  await act(async () => {
    second.resolve([{ id: 'new', updatedAt: '2026-10-14' }]);
    first.resolve([{ id: 'old', updatedAt: '2026-10-13' }]);
  });
  assert.deepEqual(hook.result.current.templates.map((item) => item.id), ['new']);
});

test('a slow template list preserves creations, updates and deletions committed during the request', async (context) => {
  const services = require('../src/api/reportServices');
  const { useReportTemplates } = require('../src/hooks/useReportTemplates');
  const pending = deferredResult();
  context.mock.method(services, 'fetchReportTemplates', () => pending.promise);
  const hook = renderHook(() => useReportTemplates('user-a:company-a', false, 'company-a'));
  act(() => {
    hook.result.current.upsert({ id: 'created', name: 'Nueva', updatedAt: '2026-10-14' });
    hook.result.current.upsert({ id: 'updated', name: 'Actualizada', updatedAt: '2026-10-14' });
    hook.result.current.remove('deleted');
  });
  await act(async () => pending.resolve([
    { id: 'existing', name: 'Existente', updatedAt: '2026-10-13' },
    { id: 'updated', name: 'Anterior', updatedAt: '2026-10-12' },
    { id: 'deleted', name: 'Eliminada', updatedAt: '2026-10-12' },
  ]));
  assert.deepEqual(new Set(hook.result.current.templates.map((item) => item.id)), new Set(['created', 'updated', 'existing']));
  assert.equal(hook.result.current.templates.find((item) => item.id === 'updated').name, 'Actualizada');
});

test('opening templates retries a failed first load and a refresh failure preserves the list', async (context) => {
  const services = require('../src/api/reportServices');
  const { useReportTemplates } = require('../src/hooks/useReportTemplates');
  let calls = 0;
  context.mock.method(services, 'fetchReportTemplates', async () => {
    calls += 1;
    if (calls !== 2) throw new Error('offline');
    return [{ id: 'existing', updatedAt: '2026-10-14' }];
  });
  const hook = renderHook(({ open }) => useReportTemplates('user-a:company-a', open, 'company-a'), { initialProps: { open: false } });
  await waitFor(() => assert.equal(hook.result.current.error, texts.templateListError));
  hook.rerender({ open: true });
  await waitFor(() => assert.equal(hook.result.current.templates.length, 1));
  await act(async () => hook.result.current.refresh());
  assert.equal(hook.result.current.error, texts.templateListError);
  assert.equal(hook.result.current.templates[0].id, 'existing');
});

test('template modal uses shared centered states and distinguishes an error from an empty list', () => {
  const List = require('../src/components/reports/ReportTemplatesList').default;
  const props = {
    open: true, onOpenChange() {}, templates: [], loading: false, labels: texts,
    idPrefix: 'test', clearSearchLabel: labels.selectionSearchClearLabel,
    getReportName: () => '', renderSummary: () => null, onLoad() {}, onDelete() {},
  };
  const view = render(React.createElement(TooltipProvider, null, React.createElement(List, props)));
  assert.ok(view.getByText(texts.noTemplates).closest('.flex-1'));
  const dialog = view.getByRole('dialog');
  assert.ok(dialog.classList.contains('h-[90vh]'));
  view.rerender(React.createElement(TooltipProvider, null, React.createElement(List, {
    ...props, error: texts.templateListError, onRetry() {},
  })));
  assert.equal(view.queryByText(texts.noTemplates), null);
  assert.ok(view.getByRole('alert'));
  assert.ok(view.getByRole('button', { name: texts.templateRetry }));
});

test('column visibility search uses the shared no-results component without changing selections', () => {
  const view = mount({ columns: [{ key: 'amount', label: 'Importe' }], hiddenColumnKeys: [] });
  expandSection(view, texts.columnVisibility);
  fireEvent.change(view.getByPlaceholderText(texts.columnVisibilitySearchPlaceholder), { target: { value: 'inexistente' } });
  const state = view.getByText(texts.selectionSearchNoResults);
  assert.ok(state.closest('[role="status"]').querySelector('svg'));
  assert.deepEqual(view.state().hiddenColumnKeys, []);
});

test('loading takes precedence over empty results and obsolete errors and keeps pagination', () => {
  const props = {
    error: 'Error anterior', selected: true, hasDateError: false, rowCount: 0,
    filteredRowCount: 0, columns: [], rows: [], summary: null, loading: true,
    emptyText: texts.noResults, initialStateText: texts.initialState, loadingText: texts.loading,
    boolLabels: { true: 'Sí', false: 'No' }, sortLabels: {}, sortStates: [], persistentSortKeys: [],
    onSortColumnChange() {}, currentPage: 1, totalPages: 3, onPageChange() {}, pagination: {},
  };
  const view = render(React.createElement(ReportResults, props));
  assert.equal(view.getByRole('status').textContent, texts.loading);
  assert.equal(view.queryByText(texts.noResults), null);
  assert.equal(view.queryByText('Error anterior'), null);
  assert.ok(view.getByRole('navigation'));
});

test('report selectors retain accessible names after selecting source and report', () => {
  const ReportSelector = require('../src/components/reports/ReportSelector').default;
  const props = {
    dataSources: [{ id: 'source-1', name: 'Fuente de prueba' }],
    reports: [{ key: 'invoices', name: 'Facturas' }],
    selectedSourceId: '', selectedReportKey: '', labels: texts,
    onSourceChange() {}, onReportChange() {},
  };
  const view = render(React.createElement(ReportSelector, props));
  assert.ok(view.getByRole('combobox', { name: texts.selectSource }));
  assert.ok(view.getByRole('combobox', { name: texts.selectReport }));
  view.rerender(React.createElement(ReportSelector, {
    ...props, selectedSourceId: 'source-1', selectedReportKey: 'invoices',
  }));
  assert.equal(view.getByRole('combobox', { name: texts.selectSource }).textContent, 'Fuente de prueba');
  assert.equal(view.getByRole('combobox', { name: texts.selectReport }).textContent, 'Facturas');
});

test('currency selectors associate labels with unique controls', () => {
  const CurrencySelector = require('../src/components/CurrencySelector').default;
  const props = { options: ['CRC', 'USD'], value: 'ALL', allLabel: texts.allCurrencies, onChange() {} };
  const view = render(React.createElement(React.Fragment, null,
    React.createElement(CurrencySelector, { ...props, label: 'Moneda principal' }),
    React.createElement(CurrencySelector, { ...props, label: 'Moneda de comparación' })
  ));
  const primary = view.getByRole('combobox', { name: 'Moneda principal' });
  const comparison = view.getByRole('combobox', { name: 'Moneda de comparación' });
  assert.notEqual(primary.id, comparison.id);
  assert.equal(view.getByLabelText('Moneda principal'), primary);
});

test('report refresh keeps the table structure without exposing obsolete data', () => {
  const props = {
    error: null, selected: true, hasDateError: false, rowCount: 1, filteredRowCount: 1,
    columns: [{ key: 'customer', label: 'Cliente', type: 'string' }, { key: 'amount', label: 'Monto', type: 'number' }],
    rows: [{ customer: 'Dato anterior', amount: 123 }], summary: null, loading: false,
    emptyText: texts.noResults, initialStateText: texts.initialState, loadingText: texts.loading,
    resultsCountText: texts.resultsCount,
    boolLabels: { true: 'Sí', false: 'No' },
    sortLabels: { ascending: 'Ascendente', descending: 'Descendente', unsorted: 'Sin orden' },
    sortStates: [{ key: 'amount', direction: 'asc' }], persistentSortKeys: [],
    onSortColumnChange() {}, currentPage: 1, totalPages: 0, pageSize: 50, onPageChange() {}, pagination: {},
  };
  const view = render(React.createElement(ReportResults, props));
  const table = view.getByRole('table');
  assert.equal(view.getByRole('status').textContent, texts.resultsCount(1));
  assert.equal(table.closest('[aria-live]'), null);
  Object.defineProperty(table.parentElement.parentElement, 'clientHeight', { value: 480 });
  fireEvent(window, new Event('resize'));
  assert.equal(view.getByRole('columnheader', { name: /Monto/ }).getAttribute('aria-sort'), 'ascending');
  assert.ok(view.getByRole('cell', { name: '123' }).classList.contains('tabular-nums'));

  view.rerender(React.createElement(ReportResults, { ...props, loading: true, error: 'Error anterior' }));
  assert.equal(view.getByRole('table'), table);
  assert.equal(view.queryByText('Dato anterior'), null);
  assert.equal(view.queryByText('Error anterior'), null);
  assert.equal(view.getByRole('status').textContent, texts.loading);
  assert.ok(table.querySelectorAll('[data-slot="skeleton"]').length > 0);
  assert.ok(view.getByRole('navigation'));

  view.rerender(React.createElement(ReportResults, { ...props, rows: [{ customer: 'Dato actualizado', amount: 456 }] }));
  assert.ok(view.getByRole('cell', { name: 'Dato actualizado' }));
  assert.equal(view.queryByText('Dato anterior'), null);
});

test('sidebar tablet breakpoint does not change floating action button breakpoint', (context) => {
  const { useIsMobile } = require('../src/hooks/use-mobile');
  const subscriptions = [];
  let viewportWidth = 900;
  context.mock.method(dom.window, 'matchMedia', (query) => {
    const limit = Number(query.match(/\d+/)[0]);
    const media = {
      matches: viewportWidth <= limit,
      addEventListener(_event, listener) { subscriptions.push({ media, limit, listener }); },
      removeEventListener() {},
    };
    return media;
  });
  const view = renderHook(() => ({ sidebar: useIsMobile(1024), action: useIsMobile() }));
  assert.deepEqual(view.result.current, { sidebar: true, action: false });
  act(() => {
    viewportWidth = 390;
    subscriptions.forEach(({ media, limit, listener }) => {
      media.matches = viewportWidth <= limit;
      listener();
    });
  });
  assert.deepEqual(view.result.current, { sidebar: true, action: true });
});

test('shared dialogs localize close actions and contain list scrolling', () => {
  const { Dialog } = require('../src/components/ui/dialog');
  const SearchableListModalContent = require('../src/components/appModals/SearchableListModalContent').default;
  const { FileText } = require('lucide-react');
  const view = render(React.createElement(Dialog, { open: true },
    React.createElement(SearchableListModalContent, { title: 'Modal de prueba', icon: FileText },
      React.createElement('p', null, 'Contenido de prueba')
    )
  ));
  const dialog = view.getByRole('dialog', { name: 'Modal de prueba' });
  assert.ok(within(dialog).getByRole('button', { name: getLocaleTexts().common.close }));
  assert.ok(view.getByText('Contenido de prueba').parentElement.classList.contains('overscroll-contain'));
});

test('advanced period selector is associated with its visible label', () => {
  const view = mount({ dateFilters: [{ key: 'createdAt', name: 'Created', type: 'date' }] });
  const period = view.getByRole('combobox', { name: 'Period' });
  assert.equal(view.getByLabelText('Period'), period);
});

test('binary download timeout covers reading the body, not just receiving headers', async (context) => {
  const { apiFetchBlob } = require('../src/api/apiClient');
  context.mock.method(globalThis, 'fetch', async (_url, options) => ({
    ok: true,
    blob: () => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }),
  }));
  await assert.rejects(apiFetchBlob('/report-templates/snapshots/test/download', { timeoutMs: 10 }), {
    status: 408, message: getLocaleTexts().common.errors.requestTimeout,
  });
});

test('snapshot polling never overlaps slow requests and is cancelled on unmount', async (context) => {
  const services = require('../src/api/reportServices');
  const ReportViewer = require('../src/components/reports/ReportViewer').default;
  const { FileText } = require('lucide-react');
  const timers = new Map();
  let nextTimer = 100000;
  const originalSetTimeout = window.setTimeout.bind(window);
  const originalClearTimeout = window.clearTimeout.bind(window);
  context.mock.method(window, 'setTimeout', (callback, delay, ...args) => {
    if (delay !== 5000) return originalSetTimeout(callback, delay, ...args);
    timers.set(++nextTimer, callback);
    return nextTimer;
  });
  context.mock.method(window, 'clearTimeout', (timer) => {
    if (timers.delete(timer)) return;
    originalClearTimeout(timer);
  });
  mockReportViewerCompany(context, () => [], ['report_snapshot:read']);
  context.mock.method(services, 'fetchReportTemplates', async () => []);
  const pending = deferredResult();
  const snapshot = { id: 'pending', status: 'pending', createdAt: '2026-10-14', format: 'pdf' };
  let calls = 0;
  let signal;
  context.mock.method(services, 'fetchReportSnapshots', async (companyId, requestSignal) => {
    assert.equal(companyId, 'company-a');
    signal = requestSignal;
    return ++calls === 1 ? [snapshot] : pending.promise;
  });
  const locale = getLocaleTexts();
  const view = render(React.createElement(TooltipProvider, null, React.createElement(ReportViewer, {
    labels: texts, commonLabels: { ...locale.common, ...locale.pages.dataViewer }, icon: FileText,
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: async () => ({ data: [] }), reportAliases: {},
  })));
  fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
  const reportFilesItem = view.getByRole('menuitem', { name: texts.viewGeneratedReports });
  await waitFor(() => assert.equal(reportFilesItem.hasAttribute('data-disabled'), false));
  fireEvent.click(reportFilesItem);
  await waitFor(() => assert.equal(timers.size, 1));
  const [timer, callback] = [...timers][0];
  timers.delete(timer);
  act(() => { void callback(); });
  assert.equal(calls, 2);
  assert.equal(timers.size, 0);
  view.unmount();
  assert.equal(signal.aborted, true);
  await act(async () => pending.resolve([snapshot]));
  assert.equal(timers.size, 0);
});

test('preview opens the downloaded PDF and XLSX and aborts a preview closed during download', async (context) => {
  const services = require('../src/api/reportServices');
  const Preview = require('../src/components/reports/ReportFilePreviewDialog').default;
  const XLSX = require('xlsx');
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Cliente', 'Saldo'], ['Ana', 125]]), 'Clientes');
  const excel = new Blob([XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })]);
  const pdf = new Blob(['%PDF-test'], { type: 'application/pdf' });
  const pending = deferredResult();
  let signal;
  const downloadModes = [];
  context.mock.method(services, 'downloadReportSnapshot', async (id, requestSignal, mode) => {
    signal = requestSignal;
    downloadModes.push({ id, mode });
    if (id === 'pending') return pending.promise;
    return id === 'pdf' ? pdf : excel;
  });
  const previewLabels = {
    title: texts.reportFilePreviewTitle, loading: texts.reportFilePreviewLoading,
    error: texts.reportFilePreviewError, empty: texts.reportFilePreviewEmpty,
    truncated: texts.reportFilePreviewTruncated, download: texts.reportFileDownload, close: texts.reportFilePreviewClose,
  };
  const element = (snapshot) => React.createElement(TooltipProvider, null, React.createElement(Preview, {
    snapshot, labels: previewLabels, onDownload() {}, onClose() {},
  }));
  const view = render(element({ id: 'pdf', format: 'pdf', reportName: 'PDF' }));
  assert.ok(view.getByRole('dialog', { name: 'PDF' }));
  await waitFor(() => assert.equal(downloadModes.length, 1));
  assert.deepEqual(downloadModes[0], { id: 'pdf', mode: 'preview' });
  view.rerender(element({ id: 'xlsx', format: 'xlsx', reportName: 'Excel' }));
  await waitFor(() => assert.ok(view.getByText('Ana')));
  assert.ok(view.getByText('125'));
  view.rerender(element({ id: 'pending', format: 'pdf', reportName: 'Pendiente' }));
  view.rerender(element(null));
  assert.equal(signal.aborted, true);
  await act(async () => pending.resolve(pdf));
  assert.deepEqual(downloadModes, [
    { id: 'pdf', mode: 'preview' },
    { id: 'xlsx', mode: 'preview' },
    { id: 'pending', mode: 'preview' },
  ]);
  assert.equal(view.queryByRole('dialog'), null);
});

function mount(initial = {}) {
  let current;
  let applied = false;
  function Harness() {
    const [groups, setGroups] = React.useState(initial.groups ?? []);
    const [filters, setFilters] = React.useState(initial.filters ?? []);
    const [ranking, setRanking] = React.useState(
      initial.ranking ?? { mode: 'none', key: '', count: 10 }
    );
    const [hiddenColumnKeys, setHiddenColumnKeys] = React.useState(initial.hiddenColumnKeys ?? []);
    const [comparisonYears, setComparisonYears] = React.useState(initial.comparisonYears ?? []);
    const [pivot, setPivot] = React.useState(
      initial.pivot ?? { key: '', aggregation: 'sum', rowMode: 'detail' }
    );
    current = { groups, filters, ranking, hiddenColumnKeys, comparisonYears, pivot };
    return React.createElement(
      TooltipProvider,
      null,
      React.createElement(Modal, {
        open: initial.open ?? true,
        onOpenChange() {},
        onApply() {
          applied = true;
        },
        dateFilters: initial.dateFilters ?? [],
        parameters,
        getFilterParameters: () => initial.filterParameters ?? filterParameters,
        getFilterValues: initial.getFilterValues,
        ranking,
        showRanking: initial.showRanking,
        onRankingChange: initial.withoutRankingChange ? undefined : setRanking,
        columns: initial.columns ?? [],
        hiddenColumnKeys,
        onHiddenColumnKeysChange: setHiddenColumnKeys,
        startDateInput: initial.startDateInput ?? '',
        endDateInput: initial.endDateInput ?? '',
        datePreset: '',
        datePresetOptions: [],
        dateLabels: { start: 'Start', end: 'End', period: 'Period' },
        canComparePreviousYear: initial.canComparePreviousYear ?? false,
        availableComparisonYears: initial.availableComparisonYears ?? [],
        comparisonYearsLoading: initial.comparisonYearsLoading ?? false,
        comparisonYears,
        groupBy: groups,
        filters,
        pivot,
        pivotOptions: initial.pivotOptions ?? [],
        showPivot: initial.showPivot,
        onPivotChange: setPivot,
        labels,
        onDatePresetChange() {},
        onStartDateChange() {},
        onEndDateChange() {},
        onGroupByChange: setGroups,
        onFiltersChange: setFilters,
        onComparisonYearsChange: setComparisonYears,
      })
    );
  }
  const view = render(React.createElement(Harness));
  return {
    ...view,
    state: () => current,
    applied: () => applied,
    updateProps: (patch) => {
      initial = { ...initial, ...patch };
      view.rerender(React.createElement(Harness));
    },
  };
}

function select(view, name, option) {
  const sectionTitle =
    name === labels.groupBy
      ? labels.groupingTitle
      : name === texts.rankingMode || name === texts.rankingBy
        ? texts.rankingTitle
        : name === labels.pivotBy
          ? labels.pivotBy
          : labels.filtersTitle;
  expandSection(view, sectionTitle);
  const controlName =
    name === labels.filterOperatorLabel ? new RegExp(`^${labels.filterOperatorLabel}:`) : name;
  const control = view.getAllByRole('combobox', { name: controlName })[0];
  fireEvent.click(control);
  fireEvent.keyDown(control, { key: 'ArrowDown' });
  fireEvent.click(view.getByRole('option', { name: option }));
}

function expandSection(view, title) {
  const trigger = view
    .getAllByRole('button')
    .find((button) => button.hasAttribute('aria-controls') && button.textContent.includes(title));
  assert.ok(trigger, `expected expandable section "${title}"`);
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  return trigger.closest('.expandable-list-item');
}

test('ExpandableListItem shares background, status, description and divider styles', () => {
  const view = render(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(
        ExpandableListItem,
        {
          id: 'background-on',
          title: 'Background on',
          description: 'Section description',
          iconStatus: 'error',
          icon: React.createElement('span', null, '!'),
        },
        React.createElement('div', null, 'Section content')
      ),
      React.createElement(ExpandableListItem, {
        id: 'background-off',
        title: 'Background off',
        withBackground: false,
        iconStatus: 'active',
        icon: React.createElement('span', null, '+'),
      })
    )
  );
  const items = view.container.querySelectorAll('.expandable-list-item');
  assert.ok(items[0].classList.contains('bg-card'));
  assert.ok(items[1].classList.contains('bg-transparent'));
  assert.ok(items[0].querySelector('.rounded-full').classList.contains('bg-[var(--color-error)]'));
  assert.ok(items[1].querySelector('.rounded-full').classList.contains('bg-[var(--color-info)]'));
  assert.ok(view.getByText('Section description').classList.contains('text-detail'));
  const closedContent = items[0].querySelector('[data-slot="collapsible-content"]');
  assert.equal(closedContent.getAttribute('aria-hidden'), 'true');
  assert.ok(closedContent.hasAttribute('inert'));
  const animation = closedContent.querySelector('.expandable-list-content');
  assert.equal(animation.dataset.state, 'closed');
  assert.ok(animation.firstElementChild.classList.contains('min-h-0'));
  assert.ok(animation.firstElementChild.classList.contains('overflow-hidden'));
  assert.ok(animation.firstElementChild.firstElementChild.classList.contains('border-t'));
  assert.ok(items[0].querySelector('.rounded-full').classList.contains('transition-colors'));
  assert.equal(view.queryByText('Section content'), null);
});

test('adding a condition opens its editor, validates it and preserves repeated fields', () => {
  const view = mount();
  const dialog = view.getByRole('dialog');
  assert.equal(
    document.getElementById(dialog.getAttribute('aria-describedby')).textContent,
    labels.description
  );
  const fieldSearch = view.getAllByRole('combobox', { name: labels.filterBy })[0];
  const filterSection = expandSection(view, labels.filtersTitle);
  const sectionCircle = () => filterSection.querySelector('button .rounded-full');
  const filterCircle = () =>
    filterSection.querySelector('[aria-controls$="-filter-0"] .rounded-full');
  assert.ok(sectionCircle().classList.contains('bg-[var(--color-inactive)]'));
  const addButton = within(filterSection).getByRole('button', { name: labels.addFilter });
  assert.ok(addButton.querySelector('svg'));
  assert.equal(addButton.disabled, true);
  assert.equal(fieldSearch.getAttribute('aria-expanded'), 'false');
  assert.equal(view.queryByRole('option', { name: 'Amount' }), null);
  fireEvent.change(fieldSearch, { target: { value: 'Amount' } });
  fireEvent.click(view.getByRole('option', { name: 'Amount' }));
  const operatorControl = view.getByRole('combobox', {
    name: `${labels.filterOperatorLabel}: ${labels.operators.equals}`,
  });
  assert.equal(operatorControl.textContent, '');
  assert.ok(operatorControl.className.includes('left-1/2'));
  const apply = view.getByRole('button', { name: labels.applyFilters });
  assert.equal(apply.disabled, true);
  assert.ok(sectionCircle().classList.contains('bg-[var(--color-error)]'));
  assert.ok(filterCircle().classList.contains('bg-[var(--color-error)]'));
  fireEvent.change(
    view.getByRole('spinbutton', { name: `${labels.filterValuePlaceholder} Amount` }),
    { target: { value: '10' } }
  );
  assert.equal(apply.disabled, false);
  assert.ok(sectionCircle().classList.contains('bg-[var(--color-info)]'));
  assert.ok(filterCircle().classList.contains('bg-[var(--color-info)]'));
  assert.equal(view.state().filters[0].value, '10');
  const conditionTrigger = filterSection.querySelector('[aria-controls$="-filter-0"]');
  const valueInput = view.getByRole('spinbutton', {
    name: `${labels.filterValuePlaceholder} Amount`,
  });
  fireEvent.click(conditionTrigger);
  assert.equal(valueInput.isConnected, true);
  assert.equal(
    valueInput.closest('[data-slot="collapsible-content"]').getAttribute('aria-hidden'),
    'true'
  );
  fireEvent.click(conditionTrigger);
  assert.equal(valueInput.value, '10');
  select(view, labels.filterOperatorLabel, labels.operators.equals);
  const nextFieldSearch = view.getAllByRole('combobox', { name: labels.filterBy })[0];
  fireEvent.change(nextFieldSearch, { target: { value: 'Amount' } });
  fireEvent.click(view.getByRole('option', { name: 'Amount' }));
  assert.equal(view.state().filters.length, 2);
  assert.ok(sectionCircle().classList.contains('bg-[var(--color-error)]'));
  assert.ok(filterCircle().classList.contains('bg-[var(--color-info)]'));
  assert.ok(
    filterSection
      .querySelector('[aria-controls$="-filter-1"] .rounded-full')
      .classList.contains('bg-[var(--color-error)]')
  );
  fireEvent.change(
    view.getByRole('spinbutton', { name: `${labels.filterValuePlaceholder} Amount` }),
    { target: { value: '20' } }
  );
  fireEvent.click(view.getAllByRole('button', { name: `${labels.remove} Amount` })[0]);
  assert.deepEqual(
    view.state().filters.map((filter) => filter.value),
    ['20']
  );
  assert.equal(
    view.getByRole('spinbutton', { name: `${labels.filterValuePlaceholder} Amount` }).value,
    '20'
  );
  fireEvent.click(apply);
  assert.equal(view.applied(), true);
});

test('typing a field without selecting an option keeps Add disabled and Enter adds nothing', () => {
  const view = mount();
  const fieldSearch = view.getAllByRole('combobox', { name: labels.filterBy })[0];
  const filterSection = expandSection(view, labels.filtersTitle);
  const addButton = within(filterSection).getByRole('button', { name: labels.addFilter });
  assert.equal(addButton.disabled, true);
  assert.equal(fieldSearch.getAttribute('aria-expanded'), 'false');
  assert.equal(view.queryByRole('option'), null);
  fireEvent.change(fieldSearch, { target: { value: 'Amount' } });
  assert.equal(
    within(filterSection).getByRole('button', { name: labels.addFilter }).disabled,
    true
  );
  assert.ok(view.getAllByRole('option').every((option) => !option.hasAttribute('disabled')));
  fireEvent.keyDown(fieldSearch, { key: 'Enter' });
  assert.equal(view.state().filters.length, 0);
});

test('groups remain static, retain priority and can move or be removed', () => {
  const view = mount();
  select(view, labels.groupBy, 'Region');
  assert.ok(view.getByRole('button', { name: `${labels.moveGroupingDown} Region` }).disabled);
  select(view, labels.groupBy, 'Customer');
  fireEvent.click(view.getByRole('button', { name: `${labels.moveGroupingUp} Customer` }));
  assert.deepEqual(
    view.state().groups.map((group) => group.key),
    ['customer', 'region']
  );
  fireEvent.click(view.getByRole('button', { name: `${labels.remove} Region` }));
  assert.deepEqual(
    view.state().groups.map((group) => group.key),
    ['customer']
  );
});

test('Enter adds the grouping highlighted with arrow keys', () => {
  const view = mount();
  expandSection(view, labels.groupingTitle);
  const groupSearch = view.getByRole('combobox', { name: labels.groupBy });
  fireEvent.click(groupSearch);
  const listbox = view.getByRole('listbox', { name: labels.groupBy });
  assert.equal(listbox.style.overflowY, 'auto');
  assert.equal(listbox.style.overscrollBehaviorY, 'contain');
  let scrolledToCustomer = false;
  view.getByRole('option', { name: 'Customer' }).scrollIntoView = (options) => {
    scrolledToCustomer = options.block === 'nearest';
  };
  fireEvent.keyDown(groupSearch, { key: 'ArrowDown' });
  fireEvent.keyDown(groupSearch, { key: 'ArrowDown' });
  assert.equal(scrolledToCustomer, true);
  fireEvent.keyDown(groupSearch, { key: 'Enter' });
  assert.deepEqual(view.state().groups, [{ key: 'customer', direction: 'asc' }]);
});

test('portalled field lists allow wheel and touch scrolling while the modal keeps the background locked', async () => {
  const view = mount();
  for (const [section, label] of [
    [labels.filtersTitle, labels.filterBy],
    [labels.groupingTitle, labels.groupBy],
  ]) {
    expandSection(view, section);
    const input = view.getAllByRole('combobox', { name: label })[0];
    fireEvent.click(input);
    const listbox = view.getByRole('listbox', { name: label });
    const option = within(listbox).getAllByRole('option')[0];
    Object.defineProperties(listbox, {
      clientHeight: { configurable: true, value: 100 },
      scrollHeight: { configurable: true, value: 500 },
    });
    listbox.scrollTop = 100;
    await act(async () => {});
    const wheel = new dom.window.WheelEvent('wheel', {
      bubbles: true, cancelable: true, deltaY: 80,
    });
    fireEvent(option, wheel);
    assert.equal(wheel.defaultPrevented, false, `${label}: wheel must reach native scrolling`);
    fireEvent.touchStart(option, {
      touches: [{ clientX: 0, clientY: 100 }],
      changedTouches: [{ clientX: 0, clientY: 100 }],
    });
    const touch = new dom.window.Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperties(touch, {
      touches: { value: [{ clientX: 0, clientY: 20 }] },
      changedTouches: { value: [{ clientX: 0, clientY: 20 }] },
    });
    fireEvent(option, touch);
    assert.equal(touch.defaultPrevented, false, `${label}: touch must reach native scrolling`);
    const backgroundWheel = new dom.window.WheelEvent('wheel', {
      bubbles: true, cancelable: true, deltaY: 80,
    });
    fireEvent(document.body, backgroundWheel);
    assert.equal(backgroundWheel.defaultPrevented, true, 'the page remains locked behind the modal');
    assert.equal(input.getAttribute('aria-expanded'), 'true');
    fireEvent.keyDown(input, { key: 'Escape' });
  }
});

test('pointer interaction on the listbox scrollbar does not dismiss the popover', () => {
  const view = mount();
  expandSection(view, labels.groupingTitle);
  const groupSearch = view.getByRole('combobox', { name: labels.groupBy });
  fireEvent.click(groupSearch);
  const listbox = view.getByRole('listbox', { name: labels.groupBy });
  listbox.getBoundingClientRect = () => ({
    left: 20,
    top: 30,
    right: 220,
    bottom: 100,
    width: 200,
    height: 70,
    x: 20,
    y: 30,
    toJSON() {},
  });

  fireEvent.pointerDown(document.body, { clientX: 215, clientY: 90 });

  assert.equal(groupSearch.getAttribute('aria-expanded'), 'true');
});

test('category values are selectable and empty operators need no value', () => {
  const view = mount({
    filterParameters: [{ key: 'country', name: 'Country', type: 'category', tableName: 'test' }],
    getFilterValues: () => ['CR', 'US'],
  });
  select(view, labels.filterBy, 'Country');
  assert.ok(view.getByText(texts.filterValidation.valueRequired));
  assert.ok(view.getByText(texts.filterValueUndefined));
  assert.equal(
    view.baseElement.querySelector('[id$="-value-error-transition"]').dataset.state,
    'open'
  );
  const apply = view.getByRole('button', { name: labels.applyFilters });
  assert.equal(apply.disabled, true);
  fireEvent.click(view.getByRole('checkbox', { name: 'CR' }));
  assert.equal(
    view.baseElement.querySelector('[id$="-value-error-transition"]').dataset.state,
    'closed'
  );
  assert.equal(view.baseElement.querySelector('[id$="-value-error"][role="alert"]'), null);
  assert.equal(apply.disabled, false);
  fireEvent.click(view.getByRole('checkbox', { name: 'US' }));
  assert.deepEqual(view.state().filters[0].values, ['CR', 'US']);
  select(view, labels.filterOperatorLabel, labels.operators.notEquals);
  const rows = [{ country: 'CR' }, { country: 'US' }, { country: 'CA' }];
  assert.deepEqual(applyLocalFilters(rows, { filters: view.state().filters, search: '' }), [rows[2]]);
  select(view, labels.filterOperatorLabel, labels.operators.isEmpty);
  const valueControl = view.getByRole('combobox', {
    name: `${labels.filterValuePlaceholder} Country`,
  });
  assert.equal(valueControl.disabled, true);
  assert.equal(apply.disabled, false);
  assert.equal(view.state().filters[0].operator, 'isEmpty');
  assert.equal(view.state().filters[0].values, undefined);
});

test('between filters show each validation message only under its triggering value', () => {
  const view = mount({
    getFilterValues: () => assert.fail('Numeric filters must not enumerate category options'),
  });
  const fieldSearch = view.getAllByRole('combobox', { name: labels.filterBy })[0];
  fireEvent.change(fieldSearch, { target: { value: 'Amount' } });
  fireEvent.click(fieldSearch);
  fireEvent.click(view.getByRole('option', { name: 'Amount' }));

  assert.equal(view.queryByRole('spinbutton', { name: texts.filterValueEndLabel }), null);
  select(view, labels.filterOperatorLabel, labels.operators.between);

  const startInput = view.getByRole('spinbutton', { name: texts.filterValueStartLabel });
  const endInput = view.getByRole('spinbutton', { name: texts.filterValueEndLabel });
  const pairedValues = startInput.closest('div.grid');
  assert.ok(pairedValues.classList.contains('grid-cols-1'));
  assert.ok(pairedValues.classList.contains('sm:grid-cols-2'));

  const startError = view.baseElement.querySelector('[id$="-value-error-transition"]');
  const endError = view.baseElement.querySelector('[id$="-upper-error-transition"]');
  assert.equal(startError.textContent, texts.filterValidation.valueRequired);
  assert.equal(startError.dataset.state, 'open');
  assert.equal(endError.dataset.state, 'closed');

  fireEvent.change(startInput, { target: { value: '10' } });
  assert.equal(startError.dataset.state, 'closed');
  assert.equal(endError.textContent, texts.filterValidation.numberInvalid);
  assert.equal(endError.dataset.state, 'open');

  fireEvent.change(endInput, { target: { value: '20' } });
  assert.equal(startError.dataset.state, 'closed');
  assert.equal(endError.dataset.state, 'closed');

  fireEvent.change(endInput, { target: { value: '1' } });
  assert.equal(startError.dataset.state, 'closed');
  assert.equal(endError.textContent, texts.filterValidation.rangeInvalid);
  assert.equal(endError.dataset.state, 'open');

  fireEvent.change(endInput, { target: { value: '20' } });
  assert.equal(endError.dataset.state, 'closed');

  select(view, labels.filterOperatorLabel, labels.operators.equals);
  assert.equal(view.queryByRole('spinbutton', { name: texts.filterValueEndLabel }), null);
  assert.ok(
    view.getByRole('spinbutton', {
      name: `${labels.filterValuePlaceholder} Amount`,
    })
  );
});

test('a filter whose parameter disappears remains visible with disabled controls', () => {
  const view = mount({
    filters: [{ key: 'retired', operator: 'equals', value: 'old value' }],
    filterParameters: [],
  });
  const filterSection = expandSection(view, labels.filtersTitle);
  assert.ok(within(filterSection).getByText('retired'));
  fireEvent.click(within(filterSection).getByRole('button', { name: /Texto retired/ }));
  const fieldControls = within(filterSection).getAllByRole('combobox', { name: labels.filterBy });
  assert.equal(fieldControls.at(-1).disabled, true);
  assert.equal(
    within(filterSection).getByRole('combobox', {
      name: `${labels.filterOperatorLabel}: ${labels.operators.equals}`,
    }).disabled,
    true
  );
  assert.equal(
    within(filterSection).getByRole('textbox', { name: `${labels.filterValuePlaceholder} retired` })
      .disabled,
    true
  );
});

test('ranking validates its measure and count and columns only change visibility', () => {
  const view = mount({
    columns: [
      { key: 'region', label: 'Region' },
      { key: 'amount', label: 'Amount' },
    ],
  });
  const rankingSection = expandSection(view, texts.rankingTitle);
  assert.ok(within(rankingSection).getByText(texts.rankingDescription));
  assert.ok(within(rankingSection).getByText(texts.rankingMode));
  const measureControl = view.getByRole('combobox', { name: texts.rankingBy });
  const countControl = view.getByRole('spinbutton', { name: texts.rankingCount });
  assert.equal(measureControl.disabled, true);
  assert.equal(countControl.disabled, true);
  select(view, texts.rankingMode, texts.rankingTop);
  assert.ok(
    rankingSection
      .querySelector('button .rounded-full')
      .classList.contains('bg-[var(--color-error)]')
  );
  assert.ok(view.getByText(texts.filterValidation.fieldRequired));
  assert.equal(
    view.baseElement.querySelector('[id$="-ranking-key-error-transition"]').dataset.state,
    'open'
  );
  fireEvent.click(measureControl);
  const measureOptions = view.getAllByRole('option');
  assert.deepEqual(
    measureOptions.map((option) => option.textContent.trim()),
    ['Amount']
  );
  assert.ok(measureOptions[0].querySelector('svg') === null);
  fireEvent.click(measureOptions[0]);
  assert.equal(
    view.baseElement.querySelector('[id$="-ranking-key-error-transition"]').dataset.state,
    'closed'
  );
  fireEvent.change(view.getByRole('spinbutton', { name: texts.rankingCount }), {
    target: { value: '0' },
  });
  assert.ok(view.getByText(texts.filterValidation.countInvalid));
  assert.equal(
    view.baseElement.querySelector('[id$="-ranking-count-error-transition"]').dataset.state,
    'open'
  );
  assert.equal(view.getByRole('button', { name: labels.applyFilters }).disabled, true);
  select(view, texts.rankingMode, texts.rankingNone);
  assert.equal(view.getByRole('combobox', { name: texts.rankingBy }).disabled, true);
  assert.equal(view.getByRole('spinbutton', { name: texts.rankingCount }).disabled, true);
  assert.ok(view.getByText(texts.rankingBy));
  assert.ok(view.getByText(texts.rankingCount));
  assert.ok(view.getByText(texts.rankingMode));
  assert.equal(view.getByRole('button', { name: labels.applyFilters }).disabled, false);
  select(view, texts.rankingMode, texts.rankingTop);
  fireEvent.change(view.getByRole('spinbutton', { name: texts.rankingCount }), {
    target: { value: '2' },
  });
  assert.equal(
    view.baseElement.querySelector('[id$="-ranking-count-error-transition"]').dataset.state,
    'closed'
  );
  select(view, texts.rankingMode, texts.rankingBottom);
  expandSection(view, texts.columnVisibility);
  fireEvent.click(view.getByRole('checkbox', { name: 'Region' }));
  assert.deepEqual(view.state().ranking, { mode: 'bottom', key: 'amount', count: 2 });
  assert.deepEqual(view.state().hiddenColumnKeys, ['region']);
  assert.equal(view.getByRole('checkbox', { name: 'Amount' }).disabled, true);
  assert.equal(view.getByRole('button', { name: labels.applyFilters }).disabled, false);
});

test('ranking remains visible without numeric fields or an edit callback', () => {
  const noNumericParameters = mount({
    filterParameters: parameters,
    ranking: { mode: 'top', key: '', count: 10 },
  });
  const section = expandSection(noNumericParameters, texts.rankingTitle);
  assert.ok(within(section).getByText(texts.rankingDescription));
  assert.equal(noNumericParameters.getByRole('combobox', { name: texts.rankingBy }).disabled, true);
  assert.equal(
    noNumericParameters.getByRole('spinbutton', { name: texts.rankingCount }).disabled,
    false
  );

  cleanup();
  const readOnly = mount({ withoutRankingChange: true });
  const readOnlySection = expandSection(readOnly, texts.rankingTitle);
  assert.ok(within(readOnlySection).getByText(texts.rankingDescription));
  assert.equal(readOnly.getByRole('combobox', { name: texts.rankingMode }).disabled, true);
  assert.equal(readOnly.getByRole('combobox', { name: texts.rankingBy }).disabled, true);
  assert.equal(readOnly.getByRole('spinbutton', { name: texts.rankingCount }).disabled, true);
});

test('ranking mode options use the shared select and show directional icons', () => {
  const view = mount();
  expandSection(view, texts.rankingTitle);
  const modeControl = view.getByRole('combobox', { name: texts.rankingMode });
  fireEvent.click(modeControl);
  const topOption = view.getByRole('option', { name: texts.rankingTop });
  const bottomOption = view.getByRole('option', { name: texts.rankingBottom });
  assert.ok(topOption.querySelector('svg.lucide-arrow-up'));
  assert.ok(bottomOption.querySelector('svg.lucide-arrow-down'));
  assert.ok(view.getByRole('option', { name: texts.rankingNone }));
  fireEvent.click(topOption);
  assert.ok(modeControl.querySelector('svg.lucide-arrow-up'));
});

test('year and column visibility share a checklist with right-aligned actions and loading skeleton', () => {
  const longColumnLabel = 'Nombre de columna de reporte que debe truncarse cuando no cabe';
  const currentYear = new Date().getFullYear();
  const view = mount({
    dateFilters: [{ key: 'createdAt', name: 'Created', type: 'date' }],
    canComparePreviousYear: true,
    availableComparisonYears: [currentYear - 1, currentYear - 2],
    comparisonYears: [currentYear - 1],
    startDateInput: `01/01/${currentYear}`,
    endDateInput: `31/12/${currentYear}`,
    columns: [
      { key: 'long', label: longColumnLabel },
      { key: 'amount', label: 'Amount' },
    ],
    hiddenColumnKeys: ['amount'],
  });

  expandSection(view, texts.timeFiltersTitle);
  assert.ok(view.getByText(texts.timeFiltersDescription));
  assert.ok(view.getByText('Start').classList.contains('font-light'));
  assert.ok(view.getByLabelText('Start').classList.contains('font-light'));
  assert.equal(view.queryByText('Comparativa'), null);

  const selectAllButtons = view.getAllByRole('button', {
    name: texts.comparisonYearsSelectAll,
  });
  const clearButtons = view.getAllByRole('button', { name: texts.comparisonYearsClear });
  assert.equal(selectAllButtons.length, 1);
  assert.equal(clearButtons.length, 1);
  assert.ok(selectAllButtons.every((button) => button.querySelector('svg')));
  assert.ok(clearButtons.every((button) => button.querySelector('svg')));
  assert.ok(selectAllButtons[0].className.includes('text-[var(--databi-primary)]'));
  assert.ok(clearButtons[0].className.includes('text-[var(--color-error)]'));
  const yearChecklist = view
    .getAllByRole('group', { name: texts.comparisonYearsSelect })
    .find((group) => group.className.includes('xl:grid-cols-5'));
  assert.ok(
    yearChecklist.className.includes('xl:grid-cols-5'),
    'comparison years checklist should allow up to five columns at xl'
  );
  const yearSearch = view.getByRole('textbox', {
    name: texts.comparisonYearsSelect,
  });
  assert.equal(yearSearch.placeholder, 'Buscar año');
  const yearControlsRow = yearSearch.parentElement.parentElement.parentElement;
  assert.ok(yearControlsRow.className.includes('items-end'));
  assert.ok(yearControlsRow.contains(selectAllButtons[0]));
  assert.ok(yearControlsRow.contains(clearButtons[0]));
  fireEvent.change(yearSearch, { target: { value: String(currentYear - 2) } });
  assert.ok(view.getByText(String(currentYear - 2)));
  assert.equal(view.queryByText(String(currentYear - 1)), null);
  assert.deepEqual(view.state().comparisonYears, [currentYear - 1]);
  fireEvent.click(
    view.getByRole('button', { name: getLocaleTexts().common.ariaLabels.clearSearch })
  );
  assert.ok(view.getByText(String(currentYear - 1)));

  fireEvent.click(selectAllButtons[0]);
  assert.deepEqual(view.state().comparisonYears, [currentYear - 1, currentYear - 2]);
  fireEvent.click(clearButtons[0]);
  assert.deepEqual(view.state().comparisonYears, []);

  const columnSection = expandSection(view, texts.columnVisibility);
  const columnSelectAll = view.getByRole('button', {
    name: texts.comparisonYearsSelectAll,
  });
  const columnClear = view.getByRole('button', { name: texts.comparisonYearsClear });
  const columnCircle = () => columnSection.querySelector('button .rounded-full');
  assert.ok(columnCircle().classList.contains('bg-[var(--color-info)]'));
  const columnChecklist = view
    .getAllByRole('group', { name: texts.columnVisibility })
    .find((group) => group.className.includes('lg:grid-cols-3'));
  assert.ok(columnChecklist.className.includes('lg:grid-cols-3'));
  const columnSearch = view.getByRole('textbox', { name: texts.selectionSearchLabel });
  assert.equal(columnSearch.placeholder, 'Buscar columna');
  const columnControlsRow = columnSearch.parentElement.parentElement.parentElement;
  assert.ok(columnControlsRow.contains(columnSelectAll));
  assert.ok(columnControlsRow.contains(columnClear));
  fireEvent.change(columnSearch, { target: { value: 'AMOUNT' } });
  assert.ok(view.getByText('Amount'));
  assert.equal(view.queryByText(longColumnLabel), null);
  fireEvent.change(columnSearch, { target: { value: 'sin-coincidencias' } });
  assert.ok(view.getByText(texts.selectionSearchNoResults));
  fireEvent.click(
    view.getByRole('button', { name: getLocaleTexts().common.ariaLabels.clearSearch })
  );
  assert.ok(view.getByText(longColumnLabel));

  fireEvent.click(columnSelectAll);
  assert.deepEqual(view.state().hiddenColumnKeys, []);
  assert.ok(view.getByText(longColumnLabel).classList.contains('truncate'));
  fireEvent.click(columnClear);
  assert.deepEqual(view.state().hiddenColumnKeys, ['long', 'amount']);
  assert.ok(columnCircle().classList.contains('bg-[var(--color-error)]'));
  assert.ok(view.getByText(texts.filterValidation.columnsRequired));
  fireEvent.click(view.getByRole('checkbox', { name: longColumnLabel }));
  assert.ok(columnCircle().classList.contains('bg-[var(--color-info)]'));

  cleanup();
  const loadingView = mount({
    dateFilters: [{ key: 'createdAt', name: 'Created', type: 'date' }],
    canComparePreviousYear: true,
    comparisonYearsLoading: true,
    startDateInput: `01/01/${currentYear}`,
    endDateInput: `31/12/${currentYear}`,
  });
  const loadingStatus = loadingView.getByRole('status', {
    name: texts.comparisonYearsLoading,
  });
  assert.ok(loadingStatus.querySelectorAll('[data-slot="skeleton"]').length > 8);
  const loadingActions = [
    loadingView.getByRole('button', { name: texts.comparisonYearsSelectAll }),
    loadingView.getByRole('button', { name: texts.comparisonYearsClear }),
  ];
  assert.ok(loadingActions.every((button) => button.disabled));
  assert.ok(loadingActions.every((button) => button.querySelector('svg')));
});

test('sections follow filtering, grouping, ranking, pivoting and visibility order', () => {
  const view = mount({
    pivotOptions: [{ key: 'region', name: 'Region', type: 'category', tableName: 'test' }],
    columns: [{ key: 'amount', label: 'Amount' }],
  });
  const sections = [
    labels.filtersTitle,
    labels.groupingTitle,
    texts.rankingTitle,
    labels.pivotBy,
    texts.columnVisibility,
  ];
  const triggers = [...view.baseElement.querySelectorAll('[data-slot="collapsible-trigger"]')];
  const sectionTriggers = triggers.filter((trigger) =>
    sections.some((section) => trigger.textContent.includes(section))
  );
  assert.equal(sectionTriggers[0].getAttribute('aria-expanded'), 'true');
  assert.ok(
    sectionTriggers.slice(1).every((trigger) => trigger.getAttribute('aria-expanded') === 'false')
  );
  const headerTexts = sectionTriggers.map((trigger) => trigger.textContent);
  const positions = sections.map((section) =>
    headerTexts.findIndex((text) => text.includes(section))
  );
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(
    positions,
    [...positions].sort((left, right) => left - right)
  );
  assert.ok(view.getByText(texts.columnVisibilityDescription));
  const expandedContent = view.baseElement.querySelector('.expandable-list-content .border-t');
  assert.ok(expandedContent.classList.contains('pb-4'));
  assert.ok(expandedContent.classList.contains('pt-3'));
  for (const trigger of sectionTriggers) {
    assert.ok(trigger.querySelector('.rounded-full'));
    assert.ok(trigger.getAttribute('aria-controls'));
  }
  const pivotSection = expandSection(view, labels.pivotBy);
  const operation = view.getByRole('combobox', { name: labels.pivotAggregation });
  const rows = view.getByRole('combobox', { name: labels.pivotRowMode });
  assert.equal(operation.disabled, true);
  assert.equal(rows.disabled, true);
  assert.ok(
    pivotSection.querySelector('.rounded-full').classList.contains('bg-[var(--color-inactive)]')
  );
  select(view, labels.pivotBy, 'Region');
  assert.equal(operation.disabled, false);
  assert.equal(rows.disabled, false);
  assert.equal(view.state().pivot.key, 'region');
  assert.ok(
    pivotSection.querySelector('.rounded-full').classList.contains('bg-[var(--color-info)]')
  );
  cleanup();
  const groupingOnlyView = mount({ filterParameters: [] });
  assert.equal(
    groupingOnlyView
      .getByRole('button', {
        name: `${labels.groupingTitle} ${labels.groupingDescription}`,
      })
      .getAttribute('aria-expanded'),
    'true'
  );
  groupingOnlyView.updateProps({
    open: false,
    dateFilters: [{ key: 'createdAt', type: 'date', required: true }],
  });
  groupingOnlyView.updateProps({ open: true });
  assert.equal(
    groupingOnlyView
      .getByRole('button', {
        name: `${labels.timeTitle} ${labels.timeDescription}`,
      })
      .getAttribute('aria-expanded'),
    'true'
  );
});

test('cancel discards ranking and column visibility drafts', () => {
  let applied = null;
  const value = {
    startDateInput: '',
    endDateInput: '',
    datePreset: '',
    customPeriodActive: false,
    groupBy: [],
    filters: [],
    comparisonYears: [],
    pivot: { key: '', aggregation: 'sum', rowMode: 'detail' },
    ranking: { mode: 'none', key: '', count: 10 },
    hiddenColumnKeys: [],
  };
  const view = render(
    React.createElement(
      TooltipProvider,
      null,
      React.createElement(ReportAdvancedFilters, {
        value,
        onApply: (next) => {
          applied = next;
        },
        triggerLabel: labels.title,
        dateFilters: [],
        parameters,
        getFilterParameters: () => filterParameters,
        columns: [
          { key: 'region', label: 'Region' },
          { key: 'amount', label: 'Amount' },
        ],
        datePresetOptions: [],
        dateLabels: { start: 'Start', end: 'End', period: 'Period' },
        canComparePreviousYear: false,
        availableComparisonYears: [],
        pivotOptions: [],
        defaultRange: { start: '', end: '' },
        labels,
      })
    )
  );
  fireEvent.click(view.getByRole('button', { name: labels.title }));
  select(view, texts.rankingMode, texts.rankingTop);
  select(view, texts.rankingBy, 'Amount');
  expandSection(view, texts.columnVisibility);
  fireEvent.click(view.getByRole('checkbox', { name: 'Region' }));
  fireEvent.click(view.getByRole('button', { name: labels.cancel }));
  assert.equal(applied, null);
  fireEvent.click(view.getByRole('button', { name: labels.title }));
  assert.equal(
    view
      .getByRole('button', { name: `${labels.filtersTitle} ${labels.filtersDescription}` })
      .getAttribute('aria-expanded'),
    'true'
  );
  expandSection(view, texts.rankingTitle);
  assert.ok(view.getByText(texts.rankingNone));
  expandSection(view, texts.columnVisibility);
  assert.equal(view.getByRole('checkbox', { name: 'Region' }).checked, true);
});

test('column totals explains disabled grouping instead of offering incompatible edits', () => {
  const view = mount({
    groups: [{ key: 'region', direction: 'asc' }],
    pivot: { key: 'category', aggregation: 'sum', rowMode: 'columnTotals' },
  });
  const groupingSection = expandSection(view, labels.groupingTitle);
  assert.ok(within(groupingSection).getByText(labels.groupingDisabledByPivot));
  assert.equal(
    within(groupingSection).getByRole('button', { name: `${labels.remove} Region` }).disabled,
    true
  );
  assert.equal(
    within(groupingSection).getByRole('button', { name: labels.addGrouping }).disabled,
    true
  );
  cleanup();
  let applied;
  const value = {
    startDateInput: '',
    endDateInput: '',
    datePreset: '',
    customPeriodActive: false,
    groupBy: [{ key: 'region', direction: 'desc' }],
    filters: [],
    comparisonYears: [],
    pivot: { key: 'customer', aggregation: 'sum', rowMode: 'columnTotals' },
    ranking: { mode: 'none', key: '', count: 10 },
    hiddenColumnKeys: [],
  };
  const wrapper = render(
    React.createElement(
      TooltipProvider,
      null,
      React.createElement(ReportAdvancedFilters, {
        value,
        onApply: (next) => {
          applied = next;
        },
        triggerLabel: labels.title,
        dateFilters: [],
        parameters,
        pivotOptions: [parameters[1]],
        columns: [{ key: 'amount', label: 'Amount' }],
        datePresetOptions: [],
        dateLabels: { start: 'Start', end: 'End', period: 'Period' },
        canComparePreviousYear: false,
        availableComparisonYears: [],
        defaultRange: { start: '', end: '' },
        labels,
      })
    )
  );
  fireEvent.click(wrapper.getByRole('button', { name: labels.title }));
  fireEvent.click(wrapper.getByRole('button', { name: labels.applyFilters }));
  assert.deepEqual(applied.groupBy, value.groupBy);
  assert.deepEqual(applied.pivot, value.pivot);
});

test('template preview localizes generated fields, omits unsupported dates and loads without an action confirmation', async (context) => {
  const services = require('../src/api/reportServices');
  const { FileText } = require('lucide-react');
  const ReportViewer = require('../src/components/reports/ReportViewer').default;
  const originalServices = {
    fetchReportTemplates: services.fetchReportTemplates,
    fetchReportSnapshots: services.fetchReportSnapshots,
    fetchReports: services.fetchReports,
  };
  const sources = [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 'quickbooks_desktop' }];
  const template = {
    id: 'template-a',
    name: 'Reporte ABC',
    externalDbId: 'source-a',
    reportKey: 'customer-list',
    filters: {
      startDate: '12-04-2026',
      endDate: '12-10-2026',
      currency: 'ALL',
      groupBy: [{ key: 'route', direction: 'asc' }],
    },
  };
  const report = {
    key: 'customer-list',
    name: 'Customer list',
    endpoint: '',
    filters: [],
    parameters: [{ key: 'route', name: 'Route', type: 'text', tableName: 'Customer' }],
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'balance', label: 'Balance', type: 'number' },
    ],
  };
  const requests = [];
  mockReportViewerCompany(context, () => sources, ['report:read', 'report:run', 'report_template:read']);
  services.fetchReportTemplates = async () => [template];
  services.fetchReportSnapshots = async () => [];
  services.fetchReports = async () => ({ reports: [report] });
  try {
    const locale = getLocaleTexts();
    const view = render(
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(ReportViewer, {
          labels: texts,
          commonLabels: { ...locale.common, ...locale.pages.dataViewer },
          icon: FileText,
          reportAliases: {
            'customer-list': {
              name: 'Listado de clientes',
              parameters: { route: 'Ruta' },
              columns: { name: 'Nombre', balance: 'Saldo' },
            },
          },
          createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
          runReport: async (_report, request) => {
            requests.push(request);
            return {
              report: 'customer-list',
              filters: {},
              data: [{ name: 'Ana', balance: 10, currency: 'CRC', route: 'R1' }],
            };
          },
        })
      )
    );
    fireEvent.click(view.getByRole('button', { name: texts.actionsMenu }));
    const savedTemplates = view.getByRole('menuitem', { name: texts.viewSavedTemplates });
    await waitFor(() => assert.equal(savedTemplates.hasAttribute('data-disabled'), false));
    fireEvent.click(savedTemplates);
    await waitFor(() =>
      assert.ok(view.getByRole('button', { name: `${texts.loadTemplate}: ${template.name}` }))
    );
    expandSection(view, template.name);
    const preview = view.getByRole('dialog');
    await waitFor(() => assert.ok(within(preview).getByText('1. Ruta (\u2191)')));
    assert.equal(within(preview).queryByText(texts.savedDateRange), null);
    assert.equal(view.queryByText(locale.common.confirmModal.actionTitle), null);
    fireEvent.click(within(preview).getByRole('button', { name: texts.confirmLoadTemplate }));
    await waitFor(() => assert.ok(requests.length));
    assert.deepEqual(requests[0].filters, {});
    assert.equal(view.queryByText(locale.common.confirmModal.actionTitle), null);
  } finally {
    cleanup();
    Object.assign(services, originalServices);
  }
});

test('customer list groups by province in the viewer and retains grouping when filtering', () => {
  const customerParameters = [
    { key: 'location.provincia', name: 'Provincia', type: 'text', tableName: 'Customer' },
    { key: 'location.canton', name: 'Canton', type: 'text', tableName: 'Customer' },
  ];
  const report = {
    key: 'customer-list',
    name: 'customer-list',
    endpoint: '/reports/customer-list/run',
    filters: [],
    parameters: customerParameters,
    columns: [
      { key: 'groupValue', label: 'Grupo' },
      { key: 'name', label: 'Cliente' },
      { key: 'balance', label: 'Saldo', type: 'number' },
    ],
  };
  const sourceRows = [
    {
      name: 'Ana',
      balance: 100,
      currency: 'CRC',
      location: {
        provinceId: 2,
        cantonId: 201,
        districtId: 20101,
        provincia: 'Alajuela',
        canton: 'Alajuela',
        distrito: 'Alajuela',
      },
    },
    {
      name: 'Beto',
      balance: 20,
      currency: 'CRC',
      location: {
        provinceId: 4,
        cantonId: 401,
        districtId: 40101,
        provincia: 'Heredia',
        canton: 'Heredia',
        distrito: 'Heredia',
      },
    },
  ];
  function ViewerHarness() {
    const [value, setValue] = React.useState({
      startDateInput: '',
      endDateInput: '',
      datePreset: '',
      customPeriodActive: false,
      groupBy: [],
      filters: [],
      comparisonYears: [],
      pivot: { key: '', aggregation: 'sum', rowMode: 'detail' },
    });
    const columns = buildReportColumns(report, value.groupBy, new Intl.NumberFormat('en-US'), true);
    const filteredRows = applyLocalFilters(sourceRows, { filters: value.filters, search: '' });
    const rows = buildLocalReportRows(
      filteredRows,
      {
        groupBy: value.groupBy,
        sortState: null,
        groupTotalLabel: 'Total',
        emptyGroupLabel: '-',
      },
      columns
    );
    return React.createElement(
      TooltipProvider,
      null,
      React.createElement(ReportAdvancedFilters, {
        value,
        onApply: setValue,
        triggerLabel: labels.title,
        dateFilters: [],
        parameters: customerParameters,
        getFilterParameters: () => customerParameters,
        datePresetOptions: [],
        dateLabels: { start: 'Start', end: 'End', period: 'Period' },
        canComparePreviousYear: false,
        availableComparisonYears: [],
        pivotOptions: [],
        defaultRange: { start: '', end: '' },
        labels,
      }),
      React.createElement(ReportResults, {
        error: null,
        selected: true,
        hasDateError: false,
        rowCount: sourceRows.length,
        filteredRowCount: rows.length,
        columns,
        rows,
        summary: null,
        loading: false,
        emptyText: 'Empty',
        initialStateText: 'Select',
        loadingText: 'Loading',
        resultsCountText: texts.resultsCount,
        boolLabels: { true: 'True', false: 'False' },
        sortLabels: { ascending: 'Ascending', descending: 'Descending', unsorted: 'Unsorted' },
        sortStates: [],
        persistentSortKeys: [],
        onSortColumnChange() {},
        currentPage: 1,
        totalPages: 0,
        onPageChange() {},
        pagination: {},
      })
    );
  }
  const view = render(React.createElement(ViewerHarness));
  fireEvent.click(view.getByRole('button', { name: labels.title }));
  select(view, labels.groupBy, 'Provincia');
  fireEvent.click(view.getByRole('button', { name: labels.applyFilters }));
  assert.ok(view.getByRole('columnheader', { name: /Provincia/ }));
  assert.ok(view.getByRole('cell', { name: 'Alajuela' }));
  assert.ok(view.getByRole('cell', { name: /^Total Alajuela/ }));
  assert.ok(view.getByRole('cell', { name: /^Total Heredia/ }));
  fireEvent.click(view.getByRole('button', { name: labels.title }));
  select(view, labels.groupBy, 'Canton');
  fireEvent.click(view.getByRole('button', { name: labels.cancel }));
  fireEvent.click(view.getByRole('button', { name: labels.title }));
  select(view, labels.filterBy, 'Provincia');
  fireEvent.change(
    view.getByRole('textbox', { name: `${labels.filterValuePlaceholder} Provincia` }),
    {
      target: { value: 'Alajuela' },
    }
  );
  fireEvent.click(view.getByRole('button', { name: labels.applyFilters }));
  assert.ok(view.getByRole('columnheader', { name: /Provincia/ }));
  assert.equal(view.queryByRole('columnheader', { name: /Canton/ }), null);
  assert.ok(view.getByRole('cell', { name: /^Total Alajuela/ }));
  assert.equal(view.queryByRole('cell', { name: 'Heredia' }), null);
  assert.equal(view.queryByRole('cell', { name: /^Total Heredia/ }), null);
});

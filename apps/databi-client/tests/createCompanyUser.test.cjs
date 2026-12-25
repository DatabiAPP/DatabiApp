const assert = require('node:assert/strict');
const { after, afterEach, test } = require('node:test');
const { JSDOM } = require('jsdom');

require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' },
});
require('tsconfig-paths').register({
  baseUrl: require('node:path').resolve(__dirname, '..'),
  paths: require('../tsconfig.json').compilerOptions.paths,
});

const dom = new JSDOM('<!doctype html><body></body>', {
  url: 'http://localhost',
  pretendToBeVisual: true,
});
for (const name of [
  'window', 'document', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver',
  'CustomEvent', 'Event', 'MouseEvent', 'HTMLInputElement', 'DocumentFragment', 'ShadowRoot',
]) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.self = dom.window;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
dom.window.PointerEvent = dom.window.MouseEvent;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};

const React = require('react');
const { toast } = require('sonner');
const { render, screen, within, fireEvent, cleanup, waitFor, act } = require('@testing-library/react');
const state = {
  countries: { items: [], loading: false, loaded: true, error: null },
  auth: {
    selectedCompanyId: null,
    session: {
      user: { id: 'operator', companyIds: [] },
      expiresAt: 'session-default',
      provider: 'local',
    },
  },
  geo: {
    provincias: [{ idProvincia: 1, nombre: 'San José' }],
    cantones: [{ idCanton: 101, idProvincia: 1, nombre: 'Central' }],
    distritos: [{ idDistrito: 10101, idCanton: 101, nombre: 'Carmen' }],
    loadingCantones: false,
    loadingDistritos: false,
    error: null,
    errorPointer: null,
    selectedProvincia: null,
    selectedCanton: null,
    cantonsByProvincia: { 1: [{ idCanton: 101, idProvincia: 1, nombre: 'Central' }] },
    distritosByCanton: { 101: [{ idDistrito: 10101, idCanton: 101, nombre: 'Carmen' }] },
    distritoAncestry: {},
    loadingAncestryFor: {},
  },
};
const storeHooks = require('../src/hooks/useStore');
storeHooks.useAppSelector = select => select({ ...state });
storeHooks.useAppDispatch = () => action => action;
const authorization = require('../src/api/authorizationService');
const companies = require('../src/api/companyService');
const authService = require('../src/api/authService');
const Page = require('../src/app/(dashboard)/centro-de-ajustes/gestion-de-usuarios/page.tsx').default;
const AccountPage = require('../src/app/(dashboard)/cuenta/page.tsx').default;
const CompanyManagementPage = require('../src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx').default;
const CompanyRequiredParametersTab = require('../src/components/companies/CompanyRequiredParametersTab').default;
const { CompanySwitcher } = require('../src/components/CompanySwitcher');
const { setSelectedCompany } = require('../src/store/authSlice');
const CreateCompanyDialog = require('../src/components/companies/CreateCompanyDialog').default;
const {
  toCompanyBusinessProfileInput,
} = require('../src/components/companies/CompanyBusinessProfileFields');
const RolesPage = require('../src/app/(dashboard)/centro-de-ajustes/roles-de-usuario/page.tsx').default;
const DataViewerPage = require('../src/app/(dashboard)/inicio/page.tsx').default;
const ConfigurationCenterPage = require('../src/app/(dashboard)/centro-de-ajustes/page.tsx').default;
const MatrixPage = require('../src/app/(dashboard)/centro-de-ajustes/matriz-de-permisos/page.tsx').default;
const ReportTemplatesList = require('../src/components/reports/ReportTemplatesList').default;
const ReportFilesList = require('../src/components/reports/ReportFilesList').default;
const ReportViewer = require('../src/components/reports/ReportViewer').default;
const reportServices = require('../src/api/reportServices');
const viewPreferences = require('../src/api/viewPreferenceService');
const { Users } = require('lucide-react');
const text = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
const accountText = require('../src/i18n').getLocaleTexts().pages.account;
const reportText = require('../src/i18n').getLocaleTexts().pages.clientReports;
const locale = require('../src/i18n').getLocaleTexts();
const passwordText = locale.pages.register.step3;
const companyText = locale.pages.companyManagement;

afterEach(() => {
  cleanup();
  state.auth = {
    selectedCompanyId: null,
    session: {
      user: { id: 'operator', companyIds: [] },
      expiresAt: 'session-default',
      provider: 'local',
    },
  };
  delete state.dataSources;
});
after(() => dom.window.close());

test('viewer waits for session restore and checks only the saved active company on reload', async t => {
  const { configureStore } = require('@reduxjs/toolkit');
  const { Provider, useSelector, useDispatch } = require('react-redux');
  const { AppRouterContext } = require('next/dist/shared/lib/app-router-context.shared-runtime');
  const { useInitialSessionSync } = require('../src/hooks/useInitialSessionSync');
  const { default: authReducer, selectCurrentCompanyId } = require('../src/store/authSlice');
  const { default: dataSources } = require('../src/store/dataSourceSlice');
  const { default: tableViewer } = require('../src/store/tableViewerSlice');
  const { saveCurrentCompanyId, clearStoredCurrentCompanyId } = require('../src/lib/utils');
  const store = configureStore({
    reducer: { auth: authReducer, dataSources, tableViewer },
    preloadedState: {
      dataSources: {
        items: [],
        loading: false,
        activeRequestId: null,
        loadedCompanyId: 'company-allowed',
        error: null,
      },
    },
  });
  t.mock.method(storeHooks, 'useAppSelector', useSelector);
  t.mock.method(storeHooks, 'useAppDispatch', useDispatch);
  saveCurrentCompanyId('company-allowed');
  t.after(clearStoredCurrentCompanyId);

  let resolveSession;
  t.mock.method(authService, 'getSession', () => new Promise(resolve => { resolveSession = resolve; }));
  const permissions = t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: companyId === 'company-allowed' ? [{ resource: 'data_viewer', action: 'read' }] : [],
  }));
  const companiesObserved = [];
  t.after(store.subscribe(() => {
    if (store.getState().auth.session) companiesObserved.push(selectCurrentCompanyId(store.getState()));
  }));
  function Startup() {
    useInitialSessionSync();
    return React.createElement(DataViewerPage);
  }
  render(React.createElement(Provider, { store },
    React.createElement(AppRouterContext.Provider, { value: { replace() {} } }, React.createElement(Startup))
  ));
  const labels = locale.pages.dataViewer;
  assert.ok(screen.getByRole('heading', { name: labels.title }));
  assert.ok(screen.getByRole('status').textContent.includes(labels.loadingText));
  assert.equal(permissions.mock.callCount(), 0);

  await act(async () => resolveSession({
    session: {
      user: { id: 'operator', companyIds: ['company-denied', 'company-allowed'] },
      expiresAt: 'session-default',
      provider: 'local',
    },
  }));
  assert.deepEqual([...new Set(companiesObserved)], ['company-allowed']);
  assert.deepEqual(permissions.mock.calls.map(call => call.arguments[0]), ['company-allowed']);
  await waitFor(() => assert.equal(screen.queryByText(labels.loadingText), null));
  assert.ok(screen.getByRole('heading', { name: labels.title }));
});

test('report-only company permissions do not open the data viewer', async context => {
  state.auth.selectedCompanyId = 'company-a';
  let resolvePermissions;
  context.mock.method(authorization, 'getCompanyPermissions', companyId => new Promise(resolve => {
    resolvePermissions = () => resolve({
      companyId,
      permissions: [{ resource: 'report', action: 'read' }],
    });
  }));
  const dataViewerText = locale.pages.dataViewer;

  render(React.createElement(DataViewerPage));

  assert.ok(screen.getByRole('status').textContent.includes(dataViewerText.loadingText));
  await act(async () => resolvePermissions());
  assert.ok(!screen.queryByRole('status'));
  assert.ok(screen.getByRole('heading', { name: dataViewerText.title }));
  assert.equal(screen.queryByText(dataViewerText.accessDenied), null);
  assert.equal(screen.queryByText(dataViewerText.noSelection), null);
  assert.equal(screen.getAllByRole('combobox').every(input => input.disabled), true);
});

test('viewer displays permission loading errors inside its empty viewer', async context => {
  state.auth.selectedCompanyId = 'company-a';
  context.mock.method(authorization, 'getCompanyPermissions', async () => {
    throw new Error('Permission request failed');
  });

  render(React.createElement(DataViewerPage));

  assert.equal((await screen.findByRole('alert')).textContent, text.loadError);
  assert.ok(screen.getByRole('heading', { name: locale.pages.dataViewer.title }));
  assert.equal(screen.getAllByRole('combobox').every(input => input.disabled), true);
});

test('configuration center shows skeletons until permissions and capabilities resolve', async context => {
  state.auth.selectedCompanyId = 'company-a';
  let resolveCapabilities;
  let resolvePermissions;
  context.mock.method(authorization, 'getPlatformCapabilities', () => new Promise(resolve => {
    resolveCapabilities = resolve;
  }));
  context.mock.method(authorization, 'getCompanyPermissions', () => new Promise(resolve => {
    resolvePermissions = resolve;
  }));

  const view = render(React.createElement(ConfigurationCenterPage));
  assert.ok(screen.getByRole('status'));
  assert.ok(view.container.querySelector('[data-slot="skeleton"]'));
  assert.equal(screen.queryByRole('link'), null);

  await act(async () => resolveCapabilities({ capabilities: ['users:manage'] }));
  assert.ok(screen.getByRole('status'));
  await act(async () => resolvePermissions({ companyId: 'company-a', permissions: [] }));
  assert.equal(screen.queryByRole('status'), null);
  assert.ok(screen.getByRole('link', { name: /gestión de usuarios/i }));
});

test('configuration center replaces its skeletons with an error on failure', async context => {
  state.auth.selectedCompanyId = 'company-a';
  context.mock.method(authorization, 'getPlatformCapabilities', async () => {
    throw new Error('Capability request failed');
  });
  context.mock.method(authorization, 'getCompanyPermissions', () => new Promise(() => {}));

  const view = render(React.createElement(ConfigurationCenterPage));
  assert.ok(screen.getByRole('status'));
  assert.equal((await screen.findByRole('alert')).textContent, text.loadError);
  assert.equal(screen.queryByRole('status'), null);
  assert.equal(view.container.querySelectorAll('[data-slot="skeleton"]').length, 0);
});

test('required parameters show only eligible tables, with independent bulk selection and saves', async t => {
  t.mock.method(companies, 'getCompanyRequiredParameters', async () => [
    { tableName: 'Items', parameterNames: ['brand'] },
  ]);
  const save = t.mock.method(companies, 'saveCompanyRequiredParameters', async (
    companyId, tableName, parameterNames
  ) => ({ companyId, tableName, parameterNames }));
  const labels = companyText.requiredParameters;
  const checkedCount = section => section.getAllByRole('checkbox').filter(input => input.checked).length;

  render(React.createElement(CompanyRequiredParametersTab, { companyId: 'company-a' }));
  const customer = within(await screen.findByRole('region', { name: 'Cliente' }));
  const items = within(screen.getByRole('region', { name: 'Artículos' }));
  assert.equal(screen.getAllByRole('region').length, 2);
  assert.equal(screen.queryByRole('combobox'), null);
  fireEvent.click(customer.getByRole('button', { name: /Cliente/i }));
  assert.equal(customer.getAllByRole('checkbox').length, 21);
  fireEvent.click(customer.getByRole('button', { name: labels.selectAll }));
  assert.equal(checkedCount(customer), 21);

  fireEvent.click(items.getByRole('button', { name: /Artículos/i }));
  assert.equal(customer.queryAllByRole('checkbox').length, 0);
  assert.equal(items.getAllByRole('checkbox').length, 9);
  assert.equal(checkedCount(items), 1);
  fireEvent.click(items.getByRole('button', { name: labels.deselectAll }));
  const saveButton = screen.getByRole('button', { name: companyText.advancedSettings.save });
  fireEvent.click(saveButton);
  await waitFor(() => assert.equal(saveButton.disabled, true));

  assert.equal(save.mock.calls.length, 2);
  assert.deepEqual(save.mock.calls[0].arguments[0], 'company-a');
  assert.deepEqual(save.mock.calls[0].arguments[1], 'Customer');
  assert.equal(save.mock.calls[0].arguments[2].length, 21);
  assert.deepEqual(save.mock.calls[1].arguments, ['company-a', 'Items', []]);
  fireEvent.click(customer.getByRole('button', { name: /Cliente/i }));
  assert.equal(checkedCount(customer), 21);
  assert.equal(saveButton.disabled, true);
});

test('platform owner configures required parameters only for the active dashboard company', async t => {
  state.auth.session.user.companyIds = ['company-a', 'company-b'];
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['company_required_parameters:manage'],
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [],
  }));
  t.mock.method(companies, 'getCompanies', async ids =>
    ids.map(id => ({ id, name: id === 'company-a' ? 'Empresa A' : 'Empresa B' }))
  );
  const dispatch = action => {
    if (setSelectedCompany.match(action)) state.auth.selectedCompanyId = action.payload;
    return action;
  };
  t.mock.method(storeHooks, 'useAppDispatch', () => dispatch);
  const load = t.mock.method(companies, 'getCompanyRequiredParameters', async companyId =>
    companyId === 'company-b' ? [{ tableName: 'Items', parameterNames: ['brand'] }] : []
  );
  let finishSave;
  const save = t.mock.method(companies, 'saveCompanyRequiredParameters', (
    companyId, tableName, parameterNames
  ) => new Promise(resolve => {
    finishSave = () => resolve({ companyId, tableName, parameterNames });
  }));
  const success = t.mock.method(toast, 'success', () => undefined);
  const labels = companyText.requiredParameters;
  const dashboard = () => React.createElement(React.Fragment, null,
    React.createElement(CompanySwitcher),
    React.createElement(CompanyManagementPage),
  );
  const page = render(dashboard());
  const items = within(await screen.findByRole('region', { name: 'Artículos' }));
  const switcherText = locale.pages.companySwitcher;
  assert.ok(await screen.findByText('Empresa A', { selector: 'span' }));
  fireEvent.click(items.getByRole('button', { name: /Artículos/i }));
  fireEvent.click(items.getByRole('button', { name: labels.selectAll }));
  fireEvent.click(screen.getByRole('button', { name: companyText.advancedSettings.save }));
  assert.equal(save.mock.calls[0].arguments[0], 'company-a');

  fireEvent.click(screen.getByRole('button', { name: switcherText.chooseCompany }));
  await act(async () => {
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Empresa B' }));
    page.rerender(dashboard());
  });
  const nextItems = within(await screen.findByRole('region', { name: 'Artículos' }));
  await act(async () => finishSave());
  assert.ok(await screen.findByText('Empresa B', { selector: 'span' }));
  fireEvent.click(nextItems.getByRole('button', { name: /Artículos/i }));
  assert.equal(nextItems.getAllByRole('checkbox', { checked: true }).length, 1);
  assert.equal(screen.getByRole('button', { name: companyText.advancedSettings.save }).disabled, true);
  assert.equal(success.mock.callCount(), 0);
  assert.deepEqual(load.mock.calls.map(call => call.arguments[0]), ['company-a', 'company-b']);
});

test('company picker paginates only assigned companies even for the platform owner', async t => {
  const assignedCompanies = [
    { id: 'company-a', name: 'Empresa A' },
    ...Array.from({ length: 10 }, (_, index) => ({ id: `company-${index}`, name: `Sede ${index}` })),
    { id: 'company-b', name: 'Empresa B' },
  ];
  state.auth.session.user.companyIds = assignedCompanies.map(company => company.id);
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['memberships:manage:any_company'],
  }));
  const getAssigned = t.mock.method(companies, 'getCompanies', async ids =>
    [...assignedCompanies, { id: 'other-company', name: 'Empresa sin asignar' }].filter(company => ids.includes(company.id))
  );
  const labels = locale.pages.companySwitcher;
  render(React.createElement(CompanySwitcher));
  fireEvent.click(await screen.findByRole('button', { name: labels.chooseCompany }));
  assert.deepEqual(getAssigned.mock.calls[0].arguments[0], state.auth.session.user.companyIds);
  const dialog = within(screen.getByRole('dialog'));
  const pagination = within(await dialog.findByRole('navigation', { name: labels.pagination }));
  assert.equal(dialog.getAllByRole('listitem').filter(item => item.querySelector('button')).length, 10);
  assert.equal(dialog.getByRole('button', { name: 'Empresa A' }).getAttribute('aria-current'), 'true');
  fireEvent.click(pagination.getByRole('link', { name: locale.common.next }));
  assert.equal(dialog.getAllByRole('listitem').filter(item => item.querySelector('button')).length, 2);
  assert.equal(dialog.getByRole('button', { name: 'Empresa B' }).disabled, false);
  fireEvent.change(dialog.getByRole('textbox', { name: labels.searchCompany }), { target: { value: 'sede' } });
  assert.equal(dialog.getAllByRole('listitem').filter(item => item.querySelector('button')).length, 10);
  assert.equal(dialog.queryByRole('navigation', { name: labels.pagination }), null);
  fireEvent.change(dialog.getByRole('textbox', { name: labels.searchCompany }), { target: { value: 'empresa b' } });
  assert.equal(dialog.queryByRole('button', { name: 'Empresa A' }), null);
  assert.ok(dialog.getByRole('button', { name: 'Empresa B' }));
  fireEvent.change(dialog.getByRole('textbox', { name: labels.searchCompany }), { target: { value: 'sin asignar' } });
  assert.ok(dialog.getByText(labels.noMatchingCompanies));
});

test('platform parameter capability does not enable configuration without an active company', async t => {
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['company_required_parameters:manage'],
  }));
  const load = t.mock.method(companies, 'getCompanyRequiredParameters', async () => []);
  render(React.createElement(CompanyManagementPage));
  assert.ok(await screen.findByText(companyText.companyRequired));
  assert.equal(screen.queryByRole('combobox'), null);
  assert.equal(load.mock.callCount(), 0);
});

test('general listings select the first loaded source and table and retain valid manual choices', async t => {
  const { TooltipProvider } = require('../src/components/ui/tooltip');
  const viewerHook = require('../src/hooks/useTableViewer');
  const labels = locale.pages.dataViewer;
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(storeHooks, 'useAppSelector', selector => selector({ ...state }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId, permissions: [{ resource: 'data_viewer', action: 'read' }],
  }));
  state.dataSources = {
    items: [], loadedCompanyId: null, activeRequestId: 'loading', error: null,
  };
  t.mock.method(require('../src/api/virtualParamService'), 'getVirtualParamsByTable', async () => []);
  t.mock.method(viewPreferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));
  const result = {
    columns: [], data: [], page: 1, totalPages: 1, totalItems: 0,
    searchQuery: '', loading: false, search() {}, goToPage() {}, refresh() {},
  };
  const requests = [];
  t.mock.method(viewerHook, 'useTableViewer', options => {
    requests.push(options);
    return result;
  });
  const element = React.createElement(TooltipProvider, null, React.createElement(DataViewerPage));
  const view = render(element);
  await waitFor(() => assert.equal(requests.at(-1).externalDbId, ''));
  assert.equal(view.queryAllByRole('combobox').length, 0);
  const sources = [
    { id: 'source-a', name: 'Fuente A', typeOfOrigin: -1, tables: [
      { name: 'First', alias: 'Primera' }, { name: 'Second', alias: 'Segunda' },
    ] },
    { id: 'source-b', name: 'Fuente B', typeOfOrigin: -1, tables: [{ name: 'Other', alias: 'Otra' }] },
  ];
  state.dataSources = {
    items: sources, loadedCompanyId: 'company-a', activeRequestId: null, error: null,
  };
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  await waitFor(() => assert.equal(requests.at(-1).tableName, 'First'));
  assert.equal(requests.at(-1).externalDbId, 'source-a');
  assert.equal(view.getAllByRole('combobox')[0].textContent, 'Fuente A');
  assert.equal(view.getAllByRole('combobox')[1].textContent, 'Primera');
  fireEvent.keyDown(view.getAllByRole('combobox')[1], { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: 'Segunda' }));
  assert.equal(requests.at(-1).tableName, 'Second');
  state.dataSources.items = sources.map(source => ({ ...source }));
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(requests.at(-1).tableName, 'Second');
  state.dataSources.activeRequestId = 'refresh';
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(requests.at(-1).tableName, 'Second');
  assert.equal(view.getAllByRole('combobox').length, 2);
  state.dataSources.activeRequestId = null;
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(requests.at(-1).tableName, 'Second');
  fireEvent.keyDown(view.getAllByRole('combobox')[0], { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: 'Fuente B' }));
  assert.equal(requests.at(-1).externalDbId, 'source-b');
  assert.equal(requests.at(-1).tableName, 'Other');
  state.dataSources.items = [{ ...sources[0], tables: [sources[0].tables[0]] }];
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(requests.at(-1).externalDbId, 'source-a');
  assert.equal(requests.at(-1).tableName, 'First');
  state.dataSources.items = [{ ...sources[0], tables: [] }];
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(view.getAllByRole('combobox')[1].disabled, true);
  assert.equal(requests.at(-1).tableName, '');
  state.dataSources.items = [{ ...sources[0], typeOfOrigin: 0, tables: [] }];
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.equal(requests.at(-1).tableName, 'Account');
  assert.equal(view.getAllByRole('combobox')[1].disabled, false);
  state.dataSources.items = [];
  view.rerender(React.cloneElement(element, {}, React.cloneElement(element.props.children)));
  assert.ok(view.getAllByRole('combobox').every(control => control.disabled));
  assert.equal(requests.at(-1).externalDbId, '');
  assert.ok(view.getByText(labels.noSelection));
  await act(async () => {});
});

test('Viewer starts unfiltered and keeps its incomplete notice until a fresh count reaches zero', async t => {
  const { TypeOfOriginEnum } = require('@ikxvxn/databi-sharedtypes');
  const viewerHook = require('../src/hooks/useTableViewer');
  const tableSelector = require('../src/components/tableViewer/TableSelector');
  const labels = locale.pages.dataViewer;
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [{ resource: 'data_viewer', action: 'read' }],
  }));
  state.dataSources = {
    items: [{
      id: 'source-1',
      name: 'QuickBooks',
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      tables: [{ name: 'Customer', initiallySynced: true }],
    }],
    loadedCompanyId: 'company-a',
    activeRequestId: null,
    error: null,
  };
  t.mock.method(tableSelector.default, 'type', ({ onDbChange }) =>
    React.createElement('button', { onClick: () => onDbChange('source-1') }, 'QuickBooks')
  );
  t.mock.method(require('../src/api/virtualParamService'), 'getVirtualParamsByTable', async () => []);
  t.mock.method(viewPreferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));
  const warn = t.mock.method(toast, 'warning', () => {});
  const result = {
    columns: [],
    data: [],
    page: 1,
    totalPages: 1,
    totalItems: 0,
    searchQuery: '',
    loading: false,
    search: () => {},
    goToPage: () => {},
    refresh: () => {},
    requiredParameterStatus: { requiredParameterNames: ['contact'], incompleteRowCount: 3 },
  };
  const requests = [];
  t.mock.method(viewerHook, 'useTableViewer', options => {
    requests.push(options);
    return result;
  });
  const { container, rerender } = render(React.createElement(DataViewerPage));
  await screen.findByRole('button', { name: 'QuickBooks' });
  const notice = labels.incompleteRowsNotice(3, 'Cliente');
  assert.ok(await screen.findByText(notice));
  assert.equal(requests.at(-1).incompleteOnly, false);

  fireEvent.click(screen.getByRole('button', { name: labels.reviewIncompleteRows }));
  assert.equal(requests.at(-1).incompleteOnly, true);
  assert.equal(requests.at(-1).importDate, undefined);
  result.loading = true;
  result.requiredParameterStatus = undefined;
  rerender(React.createElement(DataViewerPage));
  assert.ok(screen.getByText(notice));
  assert.equal(warn.mock.callCount(), 0);

  result.loading = false;
  result.requiredParameterStatus = { requiredParameterNames: ['contact'], incompleteRowCount: 0 };
  rerender(React.createElement(DataViewerPage));
  assert.equal(screen.queryByText(notice), null);
});

test('viewer waits for column visibility configuration before showing columns on cached data', async t => {
  const { TypeOfOriginEnum } = require('@ikxvxn/databi-sharedtypes');
  const viewerHook = require('../src/hooks/useTableViewer');
  const tableSelector = require('../src/components/tableViewer/TableSelector');
  const labels = locale.pages.dataViewer;

  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [{ resource: 'data_viewer', action: 'read' }],
  }));
  state.dataSources = {
    items: [{
      id: 'source-1',
      name: 'QuickBooks',
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      tables: [{ name: 'Customer', initiallySynced: true }],
    }],
    loadedCompanyId: 'company-a',
    activeRequestId: null,
    error: null,
  };
  t.mock.method(tableSelector.default, 'type', () => React.createElement('div', null, 'Selector'));
  t.mock.method(require('../src/api/virtualParamService'), 'getVirtualParamsByTable', async () => []);

  let resolvePref;
  t.mock.method(viewPreferences, 'getViewPreference', () => new Promise(resolve => { resolvePref = resolve; }));
  t.mock.method(viewerHook, 'useTableViewer', () => ({
    columns: [
      { key: 'Name', label: 'Nombre', type: 'string' },
      { key: 'SecretCol', label: 'Columna Oculta', type: 'string' },
    ],
    data: [{ Name: 'Caja', SecretCol: 'Oculto' }],
    page: 1, totalPages: 1, totalItems: 1, searchQuery: '', loading: false,
    search: () => {}, goToPage: () => {}, refresh: () => {},
  }));

  render(React.createElement(DataViewerPage));
  await screen.findByText(labels.loadingText);
  assert.equal(screen.queryByRole('columnheader', { name: 'Columna Oculta' }), null);

  await act(async () => {
    resolvePref({ hiddenColumnKeys: ['SecretCol'], hasColumnVisibilityPreference: true });
  });
  await screen.findByRole('columnheader', { name: 'Nombre' });
  assert.equal(screen.queryByRole('columnheader', { name: 'Columna Oculta' }), null);
});

test('row details list pending parameters and direct editors to edit the record, not upload a template', () => {
  const { RowDetailModal } = require('../src/components/appModals/RowDetailModal');
  const labels = locale.pages.dataViewer;
  render(React.createElement(RowDetailModal, {
    open: true,
    onOpenChange: () => {},
    row: { missingRequiredParameters: ['personalIdType'] },
    rowKey: 'customer-1',
    columns: [],
    virtualParams: [],
    externalDbId: 'source-1',
    sourceKey: 'quickbooks_desktop',
    tableName: 'Customer',
    canEditRows: true,
  }));
  const dialog = within(screen.getByRole('dialog'));
  assert.ok(dialog.getByText('Tipo de Identificación del Cliente', { selector: 'li' }));
  assert.ok(dialog.getByText(labels.incompleteRequiredParametersHint));
  assert.ok(dialog.getByRole('button', { name: labels.editButton }));
  assert.equal(dialog.queryByText(/plantilla/i), null);
});

test('row details with country and client type parameters open without a render loop', async () => {
  const { RowDetailModal } = require('../src/components/appModals/RowDetailModal');
  render(React.createElement(RowDetailModal, {
    open: true,
    onOpenChange: () => {},
    row: {
      Id: 'customer-1',
      virtualParams: { country: 'CR', clientType: undefined },
    },
    rowKey: 'customer-1',
    columns: [],
    virtualParams: [
      { id: 'vp-country', name: 'country', parameterType: 'category', categories: ['CR'], populationMethod: 'excel' },
      { id: 'vp-client-type', name: 'clientType', parameterType: 'category', categories: ['Nacional', 'Exportación'], populationMethod: 'excel' },
    ],
    externalDbId: 'source-1',
    sourceKey: 'quickbooks_desktop',
    tableName: 'Customer',
    canEditRows: true,
  }));
  await screen.findByRole('dialog');
  assert.ok(screen.getByText('Nacional'));
});

test('row details with a resolved geolocation parameter open without a render loop', async () => {
  const { RowDetailModal } = require('../src/components/appModals/RowDetailModal');
  render(React.createElement(RowDetailModal, {
    open: true,
    onOpenChange: () => {},
    row: {
      Id: 'customer-1',
      virtualParams: {
        location: {
          provincia: { idProvincia: 1, nombre: 'San José' },
          canton: { idCanton: 101, idProvincia: 1, nombre: 'Central' },
          distrito: { idDistrito: 10101, idCanton: 101, nombre: 'Carmen' },
        },
      },
    },
    rowKey: 'customer-1',
    columns: [],
    virtualParams: [
      { id: 'vp-location', name: 'location', parameterType: 'geolocation', populationMethod: 'excel' },
    ],
    externalDbId: 'source-1',
    sourceKey: 'quickbooks_desktop',
    tableName: 'Customer',
    canEditRows: true,
  }));
  await screen.findByRole('dialog');
  assert.ok(screen.getByText('San José'));
});

test('row details place the contact email under location and contact and validate it before saving', async t => {
  const { RowDetailModal } = require('../src/components/appModals/RowDetailModal');
  const tableData = require('../src/api/tableDataService');
  const labels = locale.pages.dataViewer;
  const update = t.mock.method(tableData, 'updateRowParams', async (_db, _table, _key, values) => ({
    updated: Object.keys(values), errors: [], values,
  }));
  render(React.createElement(RowDetailModal, {
    open: true,
    onOpenChange: () => {},
    row: { Id: 'customer-1', Email: 'fe@example.com', virtualParams: { contactEmail: 'old@example.com' } },
    rowKey: 'customer-1',
    columns: [],
    virtualParams: [{ id: 'vp-email', name: 'contactEmail', parameterType: 'text', populationMethod: 'excel' }],
    externalDbId: 'source-1',
    sourceKey: 'quickbooks_desktop',
    tableName: 'Customer',
    canEditRows: true,
  }));
  const dialog = within(screen.getByRole('dialog'));
  const contactSection = dialog.getByText(labels.customerInfoSections.contact).closest('section');
  assert.ok(within(contactSection).getByText('Correo Electrónico'));
  assert.ok(within(contactSection).getByText('Correo Facturación'));

  fireEvent.click(dialog.getByRole('button', { name: labels.editButton }));
  const input = dialog.getByDisplayValue('old@example.com');
  fireEvent.change(input, { target: { value: 'correo-invalido' } });
  fireEvent.click(dialog.getByRole('button', { name: labels.editParams.saveButton }));
  assert.ok(await dialog.findByText(labels.editParams.emailInvalid));
  assert.equal(update.mock.callCount(), 0);

  fireEvent.change(input, { target: { value: 'reportes@example.com' } });
  fireEvent.click(dialog.getByRole('button', { name: labels.editParams.saveButton }));
  await waitFor(() => assert.equal(update.mock.callCount(), 1));
  assert.deepEqual(update.mock.calls[0].arguments[3], { contactEmail: 'reportes@example.com' });
});

test('Create user displays and submits the selected company as the destination', async t => {
  const create = t.mock.method(authorization, 'createCompanyUser', async payload => ({
    id: 'new', name: payload.name, email: payload.email, emailVerified: false,
  }));
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: ['users:manage'] }));
  t.mock.method(authorization, 'getManagedUsersPage', async () => ({
    data: [], pagination: { page: 1, totalItems: 0, totalPages: 1 },
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ]);
  t.mock.method(companies, 'getCompanies', async ids =>
    ids.map(id => ({ id, name: id === 'company-b' ? 'Company B' : 'Company A' }))
  );

  const page = render(React.createElement(Page));
  assert.equal((await screen.findByRole('button', { name: text.createUser })).disabled, true);

  state.auth.selectedCompanyId = 'company-b';
  page.rerender(React.createElement(Page));
  fireEvent.click(screen.getByRole('button', { name: text.createUser }));
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok(await dialog.findByText('Company B'));
  const initialRole = dialog.getByLabelText(text.initialRole);
  assert.equal(initialRole.value, 'analyst');
  assert.equal(Array.from(initialRole.options).some(option => option.value === 'admin'), false);
  fireEvent.change(initialRole, { target: { value: 'employee' } });

  state.auth.selectedCompanyId = 'company-a';
  page.rerender(React.createElement(Page));
  fireEvent.change(dialog.getByLabelText(text.name), { target: { value: 'New User' } });
  fireEvent.change(dialog.getByLabelText(text.email), { target: { value: 'new@example.com' } });
  fireEvent.click(dialog.getByRole('button', { name: text.createUser }));
  await waitFor(() => assert.deepEqual(create.mock.calls.map(call => call.arguments[0]), [{
    companyId: 'company-b', name: 'New User', email: 'new@example.com',
    roleKey: 'employee',
  }]));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null));

  fireEvent.click(screen.getByRole('button', { name: text.createUser }));
  assert.ok(await within(await screen.findByRole('dialog')).findByText('Company A'));
});

test('the user table refreshes after linking and unlinking companies from the same modal', async t => {
  const user = { id: 'target', name: 'Target User', email: 'target@example.com', emailVerified: true };
  const employeeRole = { key: 'employee', name: 'Empleado', hierarchyLevel: 2 };
  const readonly = { companyId: 'company-a', companyName: 'Company A', roleKey: 'employee',
    assignableRoles: [employeeRole], canAdd: false, canUpdate: false, canRemove: false, protectedLastAdmin: false };
  const editable = {
    companyId: 'company-b',
    companyName: 'Company B',
    assignableRoles: [employeeRole],
    canAdd: false,
    canUpdate: false,
    canRemove: false,
    protectedLastAdmin: false,
  };
  let linked = false;
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: ['users:manage'] }));
  t.mock.method(authorization, 'getManagedUsersPage', async () => ({
    data: [{ ...user, memberships: linked ? [readonly, editable] : [readonly] }],
    pagination: { page: 1, totalItems: 1, totalPages: 1 },
  }));
  t.mock.method(authorization, 'getUserMembershipOptions', async () => [
    readonly, { ...editable, roleKey: linked ? 'employee' : null, canAdd: !linked, canRemove: linked },
  ]);
  const add = t.mock.method(authorization, 'assignCompanyUsers', async () => { linked = true; });
  const remove = t.mock.method(authorization, 'removeCompanyAssignment', async () => { linked = false; });
  const successToast = t.mock.method(toast, 'success', () => undefined);
  const page = render(React.createElement(Page));
  assert.ok(await within(page.container).findByText('Company A'));
  const manageButton = screen.getByRole('button', { name: `${text.manageUserCompanies}: ${user.name}` });
  assert.ok(within(manageButton).getByText(text.manageUserCompanies));
  fireEvent.click(manageButton);
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok(await dialog.findByText(text.membershipReadOnly));
  fireEvent.click(dialog.getByRole('button', { name: text.addCompanyAccess }));
  await waitFor(() => assert.ok(successToast.mock.calls.some(
    call => call.arguments[0] === text.companyAccessAdded('Company B')
  )));
  assert.deepEqual(add.mock.calls[0].arguments[0], {
    companyId: 'company-b', userIds: ['target'], roleKey: 'employee',
  });
  assert.ok(await within(page.container).findByText('Company B'));

  fireEvent.click(await dialog.findByRole('button', { name: text.removeCompanyAccess }));
  assert.equal(remove.mock.callCount(), 0);
  const confirm = dialog.getAllByRole('button', { name: text.removeCompanyAccess })
    .find(button => !button.disabled);
  fireEvent.click(confirm);
  await waitFor(() => assert.ok(successToast.mock.calls.some(
    call => call.arguments[0] === text.companyAccessRemoved('Company B')
  )));
  assert.deepEqual(remove.mock.calls[0].arguments, ['company-b', 'target']);
  await waitFor(() => assert.equal(within(page.container).queryByText('Company B'), null));
  assert.ok(within(page.container).getByText('Company A'));
});

test('the current account has a marker but no company-management action', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: {
      id: 'current-user',
      name: 'Current User',
      email: 'current@example.com',
      companyIds: ['company-a'],
      provider: 'local',
    },
    expiresAt: 'current-user-session',
    provider: 'local',
  };
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['users:manage'],
  }));
  t.mock.method(authorization, 'getManagedUsersPage', async () => ({
    data: [{
      id: 'current-user',
      name: 'Current User',
      email: 'current@example.com',
      emailVerified: true,
      memberships: [],
    }],
    pagination: { page: 1, totalItems: 1, totalPages: 1 },
  }));

  render(React.createElement(Page));
  const row = within(await screen.findByRole('row', { name: /Current User/ }));

  assert.ok(row.getByText(text.currentUser));
  assert.equal(row.queryByRole('button', {
    name: `${text.manageUserCompanies}: Current User`,
  }), null);
  assert.equal(row.queryByRole('button', { name: `${text.deleteUser}: Current User` }), null);
});

test('platform owner can add a company to their own account without changing the active company', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const user = {
    id: 'target-admin',
    name: 'Company Admin Candidate',
    email: 'candidate@example.com',
    emailVerified: true,
    memberships: [],
  };
  state.auth.session.user = { ...state.auth.session.user, id: user.id, companyIds: ['company-a'] };
  const { default: authReducer } = require('../src/store/authSlice');
  t.mock.method(storeHooks, 'useAppDispatch', () => action => {
    state.auth = authReducer(state.auth, action);
    return action;
  });
  const roles = [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  ];
  let assignedRole = null;
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['users:manage', 'memberships:manage:any_company'],
  }));
  t.mock.method(authorization, 'getManagedUsersPage', async () => ({
    data: [{
      ...user,
      memberships: assignedRole ? [{
        companyId: 'company-b',
        companyName: 'Company B',
        roleKey: assignedRole,
      }] : [],
    }],
    pagination: { page: 1, totalItems: 1, totalPages: 1 },
  }));
  t.mock.method(authorization, 'getUserMembershipOptions', async () => [{
    companyId: 'company-b',
    companyName: 'Company B',
    roleKey: assignedRole,
    assignableRoles: roles,
    canAdd: assignedRole === null,
    canUpdate: false,
    canRemove: false,
    protectedLastAdmin: false,
  }]);
  const assign = t.mock.method(authorization, 'assignCompanyUsers', async payload => {
    assignedRole = payload.roleKey;
  });
  const successToast = t.mock.method(toast, 'success', () => undefined);

  render(React.createElement(Page));
  const row = within(await screen.findByRole('row', { name: /Company Admin Candidate/ }));
  assert.ok(row.getByText(text.currentUser));
  assert.equal(row.queryByRole('button', { name: `${text.deleteUser}: ${user.name}` }), null);
  fireEvent.click(await screen.findByRole('button', {
    name: `${text.manageUserCompanies}: ${user.name}`,
  }));
  const dialog = within(await screen.findByRole('dialog'));
  const roleSelect = await dialog.findByLabelText(`${text.selectRole}: Company B`);
  fireEvent.change(roleSelect, { target: { value: 'admin' } });
  fireEvent.click(dialog.getByRole('button', { name: text.addCompanyAccess }));
  await waitFor(() => assert.ok(successToast.mock.calls.some(
    call => call.arguments[0] === text.companyAccessAdded('Company B')
  )));
  assert.deepEqual(assign.mock.calls[0].arguments[0], {
    companyId: 'company-b',
    userIds: ['target-admin'],
    roleKey: 'admin',
  });
  assert.deepEqual(state.auth.session.user.companyIds, ['company-a', 'company-b']);
  assert.equal(state.auth.selectedCompanyId, 'company-a');
  await waitFor(() => assert.equal(dialog.queryByRole('button', { name: text.addCompanyAccess }), null));
  assert.equal(dialog.queryByRole('button', { name: text.changeRole }), null);
  assert.equal(dialog.queryByRole('button', { name: text.removeCompanyAccess }), null);
});

test('company assignment modal searches and paginates both lists independently', async t => {
  const Modal = require('../src/components/appModals/ManageUserCompaniesModal').default;
  const roles = [{ key: 'employee', name: 'Empleado', hierarchyLevel: 2 }];
  const options = ['Actual', 'Disponible'].flatMap(group => Array.from({ length: 6 }, (_, index) => ({
    companyId: `${group}-${index}`,
    companyName: `${group} ${index + 1}`,
    roleKey: group === 'Actual' ? 'employee' : null,
    canAdd: group === 'Disponible',
    assignableRoles: roles,
  })));
  t.mock.method(authorization, 'getUserMembershipOptions', async () => options.map(option => ({ ...option })));
  t.mock.method(authorization, 'assignCompanyUsers', async ({ companyId, roleKey }) => {
    const option = options.find(item => item.companyId === companyId);
    Object.assign(option, { roleKey, canAdd: false });
  });
  t.mock.method(toast, 'success', () => undefined);
  render(React.createElement(Modal, { user: { id: 'owner', name: 'Owner' }, onClose() {}, onChanged() {} }));

  const dialog = within(screen.getByRole('dialog'));
  const currentNav = within(await dialog.findByRole('navigation', { name: text.currentUserCompaniesPagination }));
  const availableNav = within(dialog.getByRole('navigation', { name: text.availableUserCompaniesPagination }));
  assert.equal(dialog.getAllByText(/^Actual \d$/).length, 5);
  assert.equal(dialog.getAllByRole('button', { name: text.addCompanyAccess }).length, 5);
  fireEvent.click(currentNav.getByRole('link', { name: locale.common.next }));
  assert.ok(dialog.getByText('Actual 6'));
  assert.equal(dialog.queryByText('Actual 1'), null);
  assert.ok(dialog.getByText('Disponible 1'));
  fireEvent.click(availableNav.getByRole('link', { name: locale.common.next }));
  assert.ok(dialog.getByText('Actual 6'));
  assert.ok(dialog.getByText('Disponible 6'));
  fireEvent.click(dialog.getByRole('button', { name: text.addCompanyAccess }));
  assert.ok(await dialog.findByText('Disponible 1'));
  assert.equal(dialog.queryByRole('navigation', { name: text.availableUserCompaniesPagination }), null);
  assert.ok(dialog.getByText('Actual 6'));

  const search = dialog.getByRole('searchbox', { name: locale.pages.companySwitcher.searchCompany });
  fireEvent.change(search, { target: { value: '  5  ' } });
  assert.ok(dialog.getByText('Actual 5'));
  assert.ok(dialog.getByText('Disponible 5'));
  assert.equal(dialog.queryByText('Actual 6'), null);
  assert.equal(dialog.queryByRole('navigation'), null);
  fireEvent.change(search, { target: { value: 'DISPONIBLE 2' } });
  assert.ok(dialog.getByText('Disponible 2'));
  assert.ok(dialog.getByText(locale.pages.companySwitcher.noMatchingCompanies));
  fireEvent.change(search, { target: { value: '' } });
  assert.ok(dialog.getByText('Actual 1'));
  assert.ok(dialog.getByText('Disponible 1'));
});

test('account page shows account details and each company role separately', async t => {
  state.auth.selectedCompanyId = 'company-b';
  state.auth.session = {
    user: {
      id: 'account-user',
      name: 'Account User',
      email: 'account@example.com',
      companyIds: ['company-a', 'company-b'],
      provider: 'google',
    },
    expiresAt: 'account-session',
    provider: 'google',
  };
  t.mock.method(authService, 'getAccountOverview', async () => ({
    user: {
      id: 'account-user',
      name: 'Account User',
      email: 'account@example.com',
      provider: 'google',
      emailVerified: true,
      hasPassword: false,
    },
    memberships: [
      { companyId: 'company-a', companyName: 'Company A', roleKey: 'employee', roleName: 'Empleado' },
      { companyId: 'company-b', companyName: 'Company B', roleKey: 'analyst', roleName: 'Analista' },
    ],
    platformCapabilities: ['memberships:manage:any_company'],
  }));

  render(React.createElement(AccountPage));
  assert.ok(await screen.findByRole('heading', { name: accountText.title }));
  assert.ok(await screen.findByText('account@example.com'));
  assert.ok(await screen.findByText('Empleado'));
  assert.ok(await screen.findByText('Analista'));
  assert.ok(await screen.findByText(accountText.activeCompany));
  assert.ok(await screen.findByText(accountText.platformOwner));
  assert.equal(screen.queryByLabelText(accountText.currentPassword), null);
  fireEvent.click(screen.getByRole('button', { name: accountText.security }));
  assert.ok(await screen.findByText(accountText.passwordNotConfigured));
});

test('account page rejects mismatched password confirmation before submitting', async t => {
  t.mock.method(authService, 'getAccountOverview', async () => ({
    user: {
      id: 'account-user',
      name: 'Account User',
      email: 'account@example.com',
      provider: 'local',
      emailVerified: true,
      hasPassword: true,
    },
    memberships: [],
    platformCapabilities: [],
  }));
  const changePassword = t.mock.method(authService, 'changePassword', async () => ({ ok: true }));
  render(React.createElement(AccountPage));

  fireEvent.click(await screen.findByRole('button', { name: accountText.security }));
  assert.ok(await screen.findByText(passwordText.passwordHint));
  const currentPassword = await screen.findByLabelText(accountText.currentPassword);
  const newPassword = screen.getByLabelText(accountText.newPassword);
  const confirmPassword = screen.getByLabelText(accountText.confirmPassword);
  fireEvent.change(currentPassword, { target: { value: 'current-password' } });
  fireEvent.change(newPassword, { target: { value: 'Q7!river-Lamp-84' } });
  fireEvent.change(confirmPassword, { target: { value: 'Q7!river-Lamp-85' } });

  assert.ok(await screen.findByText(accountText.passwordMismatch));
  assert.equal(changePassword.mock.callCount(), 0);
  assert.equal(screen.getByRole('button', { name: accountText.updatePassword }).disabled, true);
});

test('account page shows localized strength rules and blocks a weak password without native validation', async t => {
  t.mock.method(authService, 'getAccountOverview', async () => ({
    user: {
      id: 'account-user',
      name: 'Account User',
      email: 'account@example.com',
      provider: 'local',
      emailVerified: true,
      hasPassword: true,
    },
    memberships: [],
    platformCapabilities: [],
  }));
  const changePassword = t.mock.method(authService, 'changePassword', async () => ({ ok: true }));
  render(React.createElement(AccountPage));

  fireEvent.click(await screen.findByRole('button', { name: accountText.security }));
  const newPassword = screen.getByLabelText(accountText.newPassword);
  const form = screen.getByRole('button', { name: accountText.updatePassword }).closest('form');
  fireEvent.change(newPassword, { target: { value: '123' } });

  assert.ok(await screen.findByText(passwordText.passwordRules.min_length));
  assert.equal(form.noValidate, true);
  assert.equal(screen.getByRole('button', { name: accountText.updatePassword }).disabled, true);
  assert.equal(changePassword.mock.callCount(), 0);
});

test('account page saves the display name and refreshes the session-facing profile', async t => {
  const overview = {
    user: {
      id: 'account-user',
      name: 'Old Name',
      email: 'account@example.com',
      provider: 'local',
      emailVerified: true,
      hasPassword: true,
    },
    memberships: [],
    platformCapabilities: [],
  };
  t.mock.method(authService, 'getAccountOverview', async () => overview);
  const update = t.mock.method(authService, 'updateAccountName', async name => ({
    ...overview,
    user: { ...overview.user, name },
  }));
  const successToast = t.mock.method(toast, 'success', () => undefined);
  render(React.createElement(AccountPage));

  const nameInput = await screen.findByLabelText(accountText.name);
  fireEvent.change(nameInput, { target: { value: 'New Name' } });
  fireEvent.click(screen.getByRole('button', { name: accountText.saveName }));

  await waitFor(() => assert.ok(
    successToast.mock.calls.some(call => call.arguments[0] === accountText.nameUpdated)
  ));
  assert.equal(update.mock.calls[0].arguments[0], 'New Name');
  assert.equal(screen.getByLabelText(accountText.name).value, 'New Name');
});

test('company profile input serializes the legacy business fields and validates fixed-width numbers', () => {
  const profile = toCompanyBusinessProfileInput({
    name: '  Negocio Central  ',
    companyType: 'juridica',
    phone: '22223333',
    idNumber: '31011234',
    economicActivity: '  Comercio  ',
    provinceId: '1',
    cantonId: '101',
    districtId: '10101',
  });
  assert.deepEqual(profile, {
    name: 'Negocio Central',
    companyType: 'juridica',
    phone: '22223333',
    idNumber: '31011234',
    economicActivity: 'Comercio',
    geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
  });
  assert.equal(toCompanyBusinessProfileInput({
    name: 'Negocio Central',
    companyType: 'juridica',
    phone: '123',
    idNumber: '31011234',
    economicActivity: 'Comercio',
    provinceId: '1',
    cantonId: '101',
    districtId: '10101',
  }), null);
});

test('company creation uses one name for the company and its profile', async t => {
  const create = t.mock.method(companies, 'addCompany', async payload => ({
    id: 'created-company',
    name: payload.name,
    businesses: [],
    externalDbs: [],
  }));
  const onCreated = t.mock.fn();
  render(React.createElement(CreateCompanyDialog, {
    open: true,
    onOpenChange: () => {},
    onCreated,
  }));
  assert.ok((await screen.findByRole('dialog')).classList.contains('general-modal-container'));

  fireEvent.change(screen.getByLabelText(companyText.businessName), {
    target: { value: 'Acme Comercial' },
  });
  const chooseOption = async (label, optionName) => {
    const trigger = screen.getByRole('combobox', { name: label });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: optionName }));
  };
  await chooseOption(companyText.companyType, companyText.legalPerson);
  fireEvent.change(screen.getByLabelText(companyText.phone), { target: { value: '22223333' } });
  fireEvent.change(screen.getByLabelText(companyText.idNumber), { target: { value: '31011234' } });
  fireEvent.change(screen.getByLabelText(companyText.economicActivity), {
    target: { value: 'Comercio' },
  });
  await chooseOption(companyText.province, 'San José');
  await chooseOption(companyText.canton, 'Central');
  await chooseOption(companyText.district, 'Carmen');
  fireEvent.click(screen.getByRole('button', { name: companyText.createAction }));

  await waitFor(() => assert.deepEqual(create.mock.calls[0].arguments[0], {
    name: 'Acme Comercial',
    business: {
      name: 'Acme Comercial',
      companyType: 'juridica',
      phone: '22223333',
      idNumber: '31011234',
      economicActivity: 'Comercio',
      geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
    },
  }));
  assert.equal(onCreated.mock.calls.length, 1);
});

test('company creation reports an invalid phone next to its field', async t => {
  const create = t.mock.method(companies, 'addCompany', async () => {
    throw new Error('company should not be created');
  });
  render(React.createElement(CreateCompanyDialog, {
    open: true,
    onOpenChange: () => {},
    onCreated: () => {},
  }));

  const phone = screen.getByLabelText(companyText.phone);
  fireEvent.change(phone, { target: { value: '2222333' } });
  fireEvent.click(screen.getByRole('button', { name: companyText.createAction }));

  assert.ok(await screen.findByText(companyText.phoneInvalid));
  assert.equal(phone.getAttribute('aria-invalid'), 'true');
  assert.equal(create.mock.callCount(), 0);
});

test('employee can read company profile fields but cannot edit them', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: {
      id: 'employee',
      name: 'Employee',
      email: 'employee@example.com',
      companyIds: ['company-a'],
      provider: 'local',
    },
    expiresAt: 'employee-session',
    provider: 'local',
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [{ resource: 'company_settings', action: 'read' }],
  }));
  t.mock.method(companies, 'getCompanyById', async id => ({
    id,
    name: 'Grupo Central',
    businesses: [{
      _id: 'business-a',
      name: 'Negocio Central',
      companyType: 'juridica',
      phone: '22223333',
      idNumber: '31011234',
      economicActivity: 'Comercio',
      geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
      roles: [],
      accessibleTables: [],
      recipes: [],
      createdAt: new Date(),
    }],
    externalDbs: [],
  }));

  render(React.createElement(CompanyManagementPage));
  assert.ok(await screen.findByText('Grupo Central'));
  assert.equal(screen.getByLabelText(companyText.businessName).value, 'Negocio Central');
  assert.equal(screen.getByLabelText(companyText.businessName).disabled, true);
  assert.equal(screen.queryByRole('button', { name: companyText.save }), null);
  assert.ok(await screen.findByText(companyText.readOnly));
});

test('company Admin updates the company name through its business profile', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const company = {
    id: 'company-a',
    name: 'Grupo original',
    businesses: [{
      _id: 'business-a',
      name: 'Negocio original',
      companyType: 'juridica',
      phone: '22223333',
      idNumber: '31011234',
      economicActivity: 'Comercio',
      geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
      roles: [],
      accessibleTables: [],
      recipes: [],
      createdAt: new Date(),
    }],
    externalDbs: [],
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'company_settings', action: 'read' },
      { resource: 'company_settings', action: 'update' },
    ],
  }));
  t.mock.method(companies, 'getCompanyById', async () => company);
  const update = t.mock.method(companies, 'updateCompanyProfile', async (_companyId, payload) => ({
    ...company,
    name: payload.name,
    businesses: [{ ...company.businesses[0], ...payload.business }],
  }));
  const successToast = t.mock.method(toast, 'success', () => undefined);

  render(React.createElement(CompanyManagementPage));
  const businessName = await screen.findByLabelText(companyText.businessName);
  fireEvent.change(businessName, { target: { value: 'Empresa actualizada' } });
  fireEvent.click(screen.getByRole('button', { name: companyText.save }));

  await waitFor(() => assert.ok(
    successToast.mock.calls.some(call => call.arguments[0] === companyText.saved)
  ));
  assert.equal(update.mock.calls[0].arguments[0], 'company-a');
  assert.deepEqual(update.mock.calls[0].arguments[1], {
    name: 'Empresa actualizada',
    business: {
      name: 'Empresa actualizada',
      companyType: 'juridica',
      phone: '22223333',
      idNumber: '31011234',
      economicActivity: 'Comercio',
      geo: { provinceId: 1, cantonId: 101, districtId: 10101 },
    },
  });
});

test('analyst cannot load company profile details', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: {
      id: 'analyst',
      name: 'Analyst',
      email: 'analyst@example.com',
      companyIds: ['company-a'],
      provider: 'local',
    },
    expiresAt: 'analyst-session',
    provider: 'local',
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [],
  }));
  const loadCompany = t.mock.method(companies, 'getCompanyById', async () => {
    throw new Error('company details must remain unread');
  });

  render(React.createElement(CompanyManagementPage));
  assert.ok(await screen.findByText(companyText.accessDenied));
  assert.equal(loadCompany.mock.callCount(), 0);
});

test('platform company creator can open company creation in settings without an active company', async t => {
  state.auth.selectedCompanyId = null;
  state.auth.session = {
    user: {
      id: 'platform-owner',
      name: 'Platform Owner',
      email: 'owner@example.com',
      companyIds: [],
      provider: 'local',
    },
    expiresAt: 'platform-owner-session',
    provider: 'local',
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [],
  }));
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['companies:create'],
  }));

  render(React.createElement(CompanyManagementPage));
  fireEvent.click(await screen.findByRole('button', { name: companyText.createCompany }));
  assert.ok(await screen.findByRole('dialog'));
  assert.ok(screen.getByLabelText(companyText.businessName));
});

test('the roles heading and members follow the active company', async t => {
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: [] }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [{ resource: 'company_membership', action: 'read' }],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [{ key: 'employee', name: text.employeeRole }]);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [{
    userId: 'member', companyId, roleKey: 'employee', name: `Member of ${companyId}`,
  }]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{
    id, name: id === 'company-a' ? 'Company A' : 'Company B',
  }]);

  const page = render(React.createElement(RolesPage));
  assert.ok(await screen.findByRole('heading', { name: text.rolesCompanyTitle('Company A') }));
  assert.ok(screen.getByText('Member of company-a'));
  state.auth.selectedCompanyId = 'company-b';
  page.rerender(React.createElement(RolesPage));
  assert.ok(await screen.findByRole('heading', { name: text.rolesCompanyTitle('Company B') }));
  assert.ok(screen.getByText('Member of company-b'));
  assert.equal(screen.queryByText('Member of company-a'), null);
});

test('an entrepreneur can only choose strictly lower roles in the change-role form', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const memberText = name => `Member ${name}`;
  const roleOptions = [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: [] }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => roleOptions);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'client', name: memberText('self') },
    { userId: 'peer', companyId, roleKey: 'client', name: memberText('peer') },
    { userId: 'employee', companyId, roleKey: 'employee', name: memberText('employee') },
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);

  render(React.createElement(RolesPage));
  assert.ok(await screen.findByText(memberText('peer')));
  const peerRow = screen.getByText(memberText('peer')).closest('tr');
  const employeeRow = screen.getByText(memberText('employee')).closest('tr');
  assert.ok(peerRow);
  assert.ok(employeeRow);
  assert.equal(screen.queryByRole('button', { name: text.createCompanyRole }), null);
  assert.equal(within(peerRow).queryByRole('button', { name: new RegExp(text.changeRole) }), null);
  fireEvent.click(within(employeeRow).getByRole('button', { name: new RegExp(text.changeRole) }));
  const dialog = within(await screen.findByRole('dialog'));
  const select = dialog.getByLabelText(text.selectRole);
  assert.deepEqual(Array.from(select.options).map(option => option.value), ['', 'analyst']);
});

test('change-role select is disabled when no alternative role can be assigned', async t => {
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: [] }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId, permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'client', name: 'Operador' },
    { userId: 'employee', companyId, roleKey: 'employee', name: 'Empleado' },
  ]);
  t.mock.method(companies, 'getCompanies', async id => [{ id: id[0], name: 'Company A' }]);
  render(React.createElement(RolesPage));
  fireEvent.click(await screen.findByRole('button', { name: `${text.changeRole}: Empleado` }));
  const select = within(screen.getByRole('dialog')).getByLabelText(text.selectRole);
  assert.equal(select.disabled, true);
  assert.deepEqual(Array.from(select.options).map(option => option.value), ['']);
});

test('role management leaves account creation and company linking to user management', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const roleText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  const roleOptions = [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: ['users:manage'] }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'create' },
      { resource: 'company_membership', action: 'assign' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => roleOptions);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'admin', name: 'Admin User' },
    { userId: 'member', companyId, roleKey: 'employee', name: 'Existing Member' },
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);

  render(React.createElement(RolesPage));
  assert.ok(await screen.findByText('Existing Member'));
  assert.equal(screen.queryByRole('button', { name: /Agregar empleado/ }), null);
  assert.equal(screen.queryByRole('button', { name: /Vincular cuentas existentes/ }), null);
  assert.ok(screen.getByRole('button', { name: new RegExp(roleText.changeRole) }));
  assert.match(roleText.rolesDescription, /Gestión de usuarios/);
});

function mockCompanyRoleAdmin(t, members) {
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'admin', name: 'Admin User' },
    ...members.map(member => ({ ...member, companyId })),
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
}

test('company Admin manages custom roles in their tab and cannot delete an assigned role', async t => {
  const member = { userId: 'member', roleKey: 'employee', name: 'Existing Member' };
  mockCompanyRoleAdmin(t, [member]);
  const list = t.mock.method(authorization, 'getDelegableCompanyPermissions', async () => [
    { resourceKey: 'report', actionKey: 'read' },
    { resourceKey: 'report', actionKey: 'run' },
  ]);
  const create = t.mock.method(authorization, 'createCompanyRole', async () => ({
    key: 'company-custom-role', name: 'Revisión', hierarchyLevel: 1,
    permissions: [{ resourceKey: 'report', actionKey: 'read' }],
  }));
  const update = t.mock.method(authorization, 'updateCompanyRole', async () => undefined);
  const remove = t.mock.method(authorization, 'deleteCompanyRole', async () => undefined);
  const assign = t.mock.method(authorization, 'setCompanyAssignment', async payload => {
    member.roleKey = payload.roleKey;
  });

  render(React.createElement(RolesPage));
  fireEvent.click(await screen.findByRole('tab', { name: text.customCompanyRoles }));
  assert.ok(screen.getByText(text.noCustomCompanyRoles));
  fireEvent.click(screen.getByRole('button', { name: text.createCompanyRole }));
  const dialog = within(screen.getByRole('dialog'));
  const [read, run] = await dialog.findAllByRole('checkbox');
  assert.equal(list.mock.calls[0].arguments[0], 'company-a');
  assert.equal(read.checked, false);
  assert.equal(run.checked, false);
  const submit = dialog.getByRole('button', { name: text.createCompanyRole });
  fireEvent.change(dialog.getByLabelText(text.companyRoleName), { target: { value: ' Revisión ' } });
  assert.equal(submit.disabled, true);
  fireEvent.click(read);
  fireEvent.click(submit);
  await screen.findByRole('heading', { name: 'Revisión' });
  assert.deepEqual(create.mock.calls[0].arguments, [{
    companyId: 'company-a', name: 'Revisión', permissions: [{ resourceKey: 'report', actionKey: 'read' }],
  }]);

  fireEvent.click(screen.getByRole('button', { name: `${text.editCompanyRole}: Revisión` }));
  const editor = within(screen.getByRole('dialog'));
  const [editRead, editRun] = await editor.findAllByRole('checkbox');
  assert.equal(editor.getByLabelText(text.companyRoleName).value, 'Revisión');
  assert.equal(editRead.checked, true);
  fireEvent.click(editRun);
  fireEvent.change(editor.getByLabelText(text.companyRoleName), { target: { value: 'Control de ventas' } });
  fireEvent.click(editor.getByRole('button', { name: locale.common.save }));
  await screen.findByRole('heading', { name: 'Control de ventas' });
  assert.deepEqual(update.mock.calls[0].arguments, ['company-custom-role', {
    companyId: 'company-a', name: 'Control de ventas',
    permissions: [{ resourceKey: 'report', actionKey: 'read' }, { resourceKey: 'report', actionKey: 'run' }],
  }]);

  fireEvent.click(screen.getByRole('tab', { name: text.assignedUsers }));
  fireEvent.click(screen.getByRole('button', { name: `${text.changeRole}: Existing Member` }));
  const edit = within(screen.getByRole('dialog'));
  assert.equal(edit.getByRole('option', { name: 'Control de ventas' }).value, 'company-custom-role');
  fireEvent.change(edit.getByLabelText(text.selectRole), { target: { value: 'company-custom-role' } });
  fireEvent.click(edit.getByRole('button', { name: text.changeRole }));
  assert.ok(await screen.findByText('Control de ventas'));
  assert.deepEqual(assign.mock.calls[0].arguments, [{
    companyId: 'company-a', userId: 'member', roleKey: 'company-custom-role',
  }]);
  fireEvent.click(screen.getByRole('tab', { name: text.customCompanyRoles }));
  const deleteLabel = `${text.deleteCompanyRole}: Control de ventas`;
  assert.equal(screen.getByRole('button', { name: deleteLabel }).disabled, true);
  fireEvent.click(screen.getByRole('tab', { name: text.assignedUsers }));
  fireEvent.click(screen.getByRole('button', { name: `${text.changeRole}: Existing Member` }));
  const reassign = within(screen.getByRole('dialog'));
  fireEvent.change(reassign.getByLabelText(text.selectRole), { target: { value: 'employee' } });
  fireEvent.click(reassign.getByRole('button', { name: text.changeRole }));
  await screen.findByText('Empleado');
  fireEvent.click(screen.getByRole('tab', { name: text.customCompanyRoles }));
  fireEvent.click(screen.getByRole('button', { name: deleteLabel }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: text.deleteCompanyRole }));
  assert.ok(await screen.findByText(text.noCustomCompanyRoles));
  assert.deepEqual(remove.mock.calls[0].arguments, ['company-a', 'company-custom-role']);
});

test('company authorization adapters send the company and custom authorization payloads to their endpoints', async t => {
  const api = require('../src/api/apiClient');
  const fetch = t.mock.method(api, 'apiFetch', async () => undefined);
  const companyId = 'company-a';
  const signal = new AbortController().signal;
  const role = { companyId, name: 'Revisión', permissions: [{ resourceKey: 'report', actionKey: 'read' }] };
  await authorization.getDelegableCompanyPermissions(companyId, signal);
  await authorization.createCompanyRole(role);
  await authorization.updateCompanyRole('company-role', role);
  await authorization.deleteCompanyRole(companyId, 'company-role');
  assert.deepEqual(fetch.mock.calls.map(call => call.arguments), [
    ['/authorization/roles/delegable?companyId=company-a', { signal }],
    ['/authorization/roles', { method: 'POST', body: JSON.stringify(role) }],
    ['/authorization/roles/company-role', { method: 'PUT', body: JSON.stringify(role) }],
    ['/authorization/roles/company-role?companyId=company-a', { method: 'DELETE' }],
  ]);
});

test('removing a company role asks for confirmation before revoking only that membership', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const roleText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  const roleOptions = [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  let membershipRemoved = false;
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'delete' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => roleOptions);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'admin', name: 'Admin User', email: 'admin@example.com' },
    ...(!membershipRemoved
      ? [{ userId: 'member', companyId, roleKey: 'employee', name: 'Existing Member', email: 'member@example.com' }]
      : []),
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
  const remove = t.mock.method(authorization, 'removeCompanyAssignment', async () => {
    membershipRemoved = true;
  });
  const successToast = t.mock.method(toast, 'success', () => undefined);

  render(React.createElement(RolesPage));
  assert.ok(await screen.findByText('Existing Member'));
  fireEvent.click(screen.getByRole('button', {
    name: `${roleText.removeAssignment}: Existing Member`,
  }));
  const confirmation = within(await screen.findByRole('dialog'));
  assert.ok(confirmation.getByText(
    roleText.confirmCompanyMemberRemoval('Existing Member', 'Company A')
  ));
  assert.equal(remove.mock.callCount(), 0);

  fireEvent.click(confirmation.getByRole('button', { name: roleText.removeAssignment }));
  await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null));
  assert.deepEqual(remove.mock.calls[0].arguments, ['company-a', 'member']);
  assert.ok(successToast.mock.calls.some(call =>
    call.arguments[0] === roleText.companyMemberAccessRemoved('Existing Member', 'Company A')
  ));
  assert.equal(screen.queryByText('Existing Member'), null);
});

test('permission matrix is unavailable to policy managers without platform-owner access', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const matrixText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['policy:manage'],
  }));
  const loadPolicy = t.mock.method(authorization, 'getAuthorizationPolicy', async () => {
    throw new Error('company policy should not load');
  });

  render(React.createElement(MatrixPage));

  assert.ok(await screen.findByText(matrixText.denied));
  assert.equal(loadPolicy.mock.callCount(), 0);
});

test('permission matrix lists roles and edits a selected role while history remains paginated', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const matrixText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  const locale = require('../src/i18n').getLocaleTexts();
  const accountText = locale.pages.account;
  const roleRead = { roleKey: 'admin', resourceKey: 'report', actionKey: 'read' };
  const entrepreneurRead = { roleKey: 'client', resourceKey: 'report', actionKey: 'read' };
  const entrepreneurRun = { roleKey: 'client', resourceKey: 'report', actionKey: 'run' };
  const analystTemplateCreate = {
    roleKey: 'analyst',
    resourceKey: 'report_template',
    actionKey: 'create',
  };
  const roles = [
    { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  const catalog = [
    { resourceKey: 'report', actions: ['read', 'run'] },
    { resourceKey: 'report_template', actions: ['create'] },
  ];
  const history = [
    { revision: 8, grants: [roleRead, entrepreneurRead, entrepreneurRun], actorId: 'user-id', createdAt: '2026-11-23T12:00:00.000Z' },
    { revision: 7, grants: [roleRead, entrepreneurRead], actorId: 'system:change', createdAt: '2026-11-22T12:00:00.000Z' },
    { revision: 6, grants: [roleRead], actorId: 'user-id', createdAt: '2026-11-21T12:00:00.000Z' },
    { revision: 5, grants: [roleRead], actorId: 'user-id', createdAt: '2026-11-20T12:00:00.000Z' },
    { revision: 4, grants: [roleRead], actorId: 'user-id', createdAt: '2026-11-19T12:00:00.000Z' },
    { revision: 3, grants: [], actorId: 'system', createdAt: '2026-11-18T12:00:00.000Z' },
  ];
  let updatedHistory = history;
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({
    capabilities: ['policy:manage', 'memberships:manage:any_company'],
  }));
  t.mock.method(authorization, 'getAuthorizationPolicy', async () => ({
    revision: 8,
    roles,
    catalog,
    grants: history[0].grants,
    history,
  }));
  const updatePolicy = t.mock.method(authorization, 'updateAuthorizationPolicy', async payload => {
    updatedHistory = [
      {
        revision: 9,
        grants: payload.grants,
        actorId: 'user-id',
        createdAt: '2026-11-23T13:00:00.000Z',
      },
      ...history,
    ];
    return {
      revision: 9,
      roles,
      catalog,
      grants: payload.grants,
      history: updatedHistory,
    };
  });
  const restorePolicy = t.mock.method(authorization, 'restoreAuthorizationPolicy', async () => ({
    revision: 10,
    roles,
    catalog,
    grants: history[5].grants,
    history: [
      {
        revision: 10,
        grants: history[5].grants,
        actorId: 'user-id',
        createdAt: '2026-11-23T14:00:00.000Z',
      },
      ...updatedHistory,
    ],
  }));
  const successToast = t.mock.method(toast, 'success', () => undefined);

  render(React.createElement(MatrixPage));
  assert.ok(await screen.findByRole('heading', { name: matrixText.companyRoleListTitle }));
  const platformRoleName = accountText.platformOwner;
  const platformRow = screen.getByRole('row', { name: new RegExp(platformRoleName) });
  assert.ok(within(platformRow).getByText(matrixText.platformRoleScope));
  fireEvent.click(within(platformRow).getByRole('button', {
    name: matrixText.viewPermissionsFor(platformRoleName),
  }));
  const platformDialog = within(await screen.findByRole('dialog', {
    name: matrixText.platformRolePermissionsTitle,
  }));
  assert.ok(platformDialog.getByText(accountText.manageUsers));
  assert.ok(platformDialog.getByText(accountText.managePolicy));
  assert.ok(platformDialog.getByText(accountText.createCompanies));
  assert.ok(platformDialog.getByText(accountText.manageAnyMemberships));
  assert.equal(platformDialog.queryAllByRole('checkbox').length, 0);
  fireEvent.click(platformDialog.getAllByRole('button', { name: locale.common.close })[0]);

  const analystRow = screen.getByRole('row', { name: /Analista/ });
  fireEvent.click(within(analystRow).getByRole('button', {
    name: matrixText.editRolePermissionsFor('Analista'),
  }));
  const editor = within(await screen.findByRole('dialog', {
    name: matrixText.editRolePermissionsTitle('Analista'),
  }));
  const analystTemplateGrant = editor.getByRole('checkbox', {
    name: `Analista: ${matrixText.resources.report_template} — ${matrixText.actions.create}`,
  });
  assert.equal(analystTemplateGrant.disabled, false);
  fireEvent.click(analystTemplateGrant);
  assert.equal(analystTemplateGrant.checked, true);
  fireEvent.click(editor.getByRole('button', { name: matrixText.saveRolePermissions }));
  await waitFor(() => assert.equal(updatePolicy.mock.callCount(), 1));
  assert.deepEqual(updatePolicy.mock.calls[0].arguments[0], {
    companyId: 'company-a',
    expectedRevision: 8,
    grants: [...history[0].grants, analystTemplateCreate],
  });
  await waitFor(() => assert.ok(
    successToast.mock.calls.some(call => call.arguments[0] === matrixText.matrixSaved)
  ));

  fireEvent.click(screen.getByRole('button', { name: matrixText.openRevisionHistory }));
  const dialog = within(await screen.findByRole('dialog', { name: matrixText.revisionHistory }));
  assert.ok(dialog.getByText('Empresario · Reportes · Ejecutar'));
  assert.ok(dialog.getAllByText(matrixText.historyAdded).length > 0);
  assert.equal(dialog.getAllByRole('article').length, 5);
  fireEvent.click(dialog.getByRole('link', { name: locale.common.next }));
  await waitFor(() => assert.equal(dialog.getAllByRole('article').length, 2));
  const revisionThree = dialog.getAllByRole('article').find(article =>
    article.textContent.includes(matrixText.revisionLabel(3))
  );
  assert.ok(revisionThree);
  fireEvent.click(within(revisionThree).getByRole('button', { name: matrixText.restoreRevision }));
  const confirmation = within(await screen.findByRole('dialog', { name: matrixText.confirmRestoreTitle }));
  assert.ok(confirmation.getByRole('heading', { name: matrixText.confirmRestoreTitle }));
  fireEvent.click(confirmation.getByRole('button', { name: matrixText.restoreRevision }));
  await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null), { timeout: 3000 });
  assert.deepEqual(restorePolicy.mock.calls[0].arguments, ['company-a', 3, 9]);
});

test('report template deletion is disabled without its permission', async () => {
  render(React.createElement(ReportTemplatesList, {
    open: true,
    onOpenChange: () => {},
    templates: [{
      id: 'template-1',
      name: 'Plantilla de prueba',
      module: 'reports',
      reportKey: 'customer-list',
      externalDbId: 'source-1',
      companyId: 'company-a',
      filters: {},
      createdAt: '2026-11-24T00:00:00.000Z',
      updatedAt: '2026-11-24T00:00:00.000Z',
    }],
    loading: false,
    idPrefix: 'report-test',
    clearSearchLabel: locale.common.ariaLabels.clearSearch,
    labels: reportText,
    getReportName: () => 'Clientes',
    renderSummary: () => null,
    onLoad: () => {},
    onDelete: () => {},
    canDelete: false,
  }));

  assert.equal(
    (await screen.findByRole('button', {
      name: `${reportText.deleteTemplate}: Plantilla de prueba`,
    })).disabled,
    true
  );
});

test('saved report download and deletion are disabled without their permissions', () => {
  const reportFilesLabels = {
    loading: reportText.loading,
    empty: reportText.noReportFiles,
    name: reportText.savedReport,
    format: reportText.reportFileFormat,
    date: reportText.reportFileDate,
    status: reportText.reportFileStatus,
    actions: reportText.reportFileActions,
    formatExcel: reportText.reportFileFormatExcel,
    formatPdf: reportText.reportFileFormatPdf,
    pending: reportText.reportFilePending,
    completed: reportText.reportFileCompleted,
    failed: reportText.reportFileFailed,
    failureDetails: reportText.reportFileFailureDetails,
    download: reportText.reportFileDownload,
    preview: reportText.reportFilePreview,
    remove: reportText.reportFileDelete,
    bulkActions: reportText.reportFileBulkActions,
    bulkDownload: reportText.reportFileBulkDownload,
    bulkDelete: reportText.reportFileBulkDelete,
    bulkEmail: reportText.reportFileBulkEmail,
    deleteTitle: reportText.reportFileDeleteTitle,
    bulkDeleteDescription: (count) => reportText.reportFileBulkDeleteDescription(count),
    selectedCount: (count) => reportText.reportFileSelectedCount(count),
    emailRecipient: (email) => reportText.reportFileEmailRecipient(email),
    pagination: {
      ariaLabel: reportText.reportFilesPagination,
      previousText: locale.common.previous,
      nextText: locale.common.next,
      goToPageText: locale.common.ariaLabels.goToPage,
    },
    previewDialog: {
      title: reportText.reportFilePreviewTitle,
      loading: reportText.reportFilePreviewLoading,
      error: reportText.reportFilePreviewError,
      empty: reportText.reportFilePreviewEmpty,
      truncated: reportText.reportFilePreviewTruncated,
      download: reportText.reportFileDownload,
      close: reportText.reportFilePreviewClose,
    },
  };
  render(React.createElement(ReportFilesList, {
    snapshots: [
      {
        id: 'snapshot-1',
        companyId: 'company-a',
        reportKey: 'customer-list',
        externalDbId: 'source-1',
        reportName: 'Clientes',
        format: 'xlsx',
        fileName: 'clientes.xlsx',
        status: 'completed',
        createdAt: '2026-11-24T00:00:00.000Z',
      },
      {
        id: 'snapshot-2',
        companyId: 'company-a',
        reportKey: 'customer-list',
        externalDbId: 'source-1',
        reportName: 'Clientes 2',
        format: 'pdf',
        fileName: 'clientes-2.pdf',
        status: 'completed',
        createdAt: '2026-11-24T00:01:00.000Z',
      },
    ],
    loading: false,
    labels: reportFilesLabels,
    canDownload: false,
    canDelete: false,
    onDownload: () => {},
    onBulkDownload: () => Promise.resolve(),
    onBulkDelete: () => Promise.resolve(),
    onBulkEmail: () => Promise.resolve(),
  }));

  assert.equal(
    screen.getByRole('button', { name: `${reportText.reportFilePreview}: Clientes` }).disabled,
    true
  );
  fireEvent.click(screen.getByRole('button', { name: reportText.reportFileSelectAll }));
  assert.equal(screen.getByRole('button', { name: reportText.reportFileBulkDownload }).disabled, true);
  assert.equal(screen.getByRole('button', { name: reportText.reportFileBulkDelete }).disabled, true);
  assert.equal(screen.getByRole('button', { name: reportText.reportFileBulkEmail }).disabled, true);
});

test('report export, template creation and saved report creation are disabled without grants', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'analyst', companyIds: ['company-a'] },
    expiresAt: 'session-a',
    provider: 'local',
  };
  state.dataSources = {
    items: [{
      id: 'source-1',
      name: 'Fuente de prueba',
      companyId: 'company-a',
      typeOfOrigin: 1,
      tables: [],
    }],
    loading: false,
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'report', action: 'read' },
      { resource: 'report', action: 'run' },
      { resource: 'report_template', action: 'read' },
      { resource: 'report_snapshot', action: 'read' },
    ],
  }));
  t.mock.method(reportServices, 'fetchReports', async () => ({
    reports: [{
      key: 'customer-list',
      name: 'Clientes',
      endpoint: '/reports/customer-list/run',
      filters: [
        { key: 'startDate', type: 'date', required: true },
        { key: 'endDate', type: 'date', required: true },
      ],
      columns: [{ key: 'customerName', label: 'Cliente', type: 'string' }],
      parameters: [],
    }],
  }));
  t.mock.method(reportServices, 'fetchReportTemplates', async () => []);
  t.mock.method(reportServices, 'fetchReportSnapshots', async () => []);
  t.mock.method(viewPreferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));
  const runner = {
    run: async () => ({
      data: [],
      summary: null,
      pagination: { page: 1, pageSize: 0, totalItems: 0, totalPages: 0 },
    }),
  };
  const runReportMock = t.mock.method(runner, 'run');

  render(React.createElement(ReportViewer, {
    labels: reportText,
    reportAliases: {},
    commonLabels: {
      ...locale.common,
      boolTrue: locale.pages.dataViewer.boolTrue,
      boolFalse: locale.pages.dataViewer.boolFalse,
    },
    icon: Users,
    idPrefix: 'report-permissions-test',
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: (...args) => runner.run(...args),
  }));

  await waitFor(() => assert.equal(authorization.getCompanyPermissions.mock.calls.length, 1));
  await waitFor(() => {
    assert.equal(screen.getByRole('combobox', { name: reportText.selectSource }).disabled, false);
  });
  const sourceTrigger = await screen.findByRole('combobox', { name: reportText.selectSource });
  await waitFor(() => assert.equal(sourceTrigger.textContent, 'Fuente de prueba'));
  await waitFor(() => assert.equal(reportServices.fetchReports.mock.calls.length, 1));

  const reportTrigger = await screen.findByRole('combobox', { name: reportText.selectReport });
  await waitFor(() => assert.equal(reportTrigger.disabled, false));
  await waitFor(() => assert.equal(reportTrigger.textContent, 'Clientes'));
  await waitFor(() => assert.equal(runReportMock.mock.calls.length, 1));

  for (const label of [reportText.startDate, reportText.endDate]) {
    const button = screen.getByRole('button', { name: new RegExp(`^${label} `) });
    assert.match(button.textContent, /^\d{2}\/\d{2}\/\d{4}$/);
  }
  const startButton = screen.getByRole('button', { name: new RegExp(`^${reportText.startDate} `) });
  const [, monthStr, yearStr] = startButton.textContent.split('/');
  fireEvent.click(startButton);
  const day13 = await screen.findByRole('button', { name: '13' });
  fireEvent.click(day13);
  assert.equal(startButton.textContent, `13/${monthStr}/${yearStr}`);
  await waitFor(() => {
    assert.equal(runReportMock.mock.calls.at(-1).arguments[1].filters.startDate, `13-${monthStr}-${yearStr}`);
  });

  fireEvent.click(screen.getByRole('button', { name: reportText.actionsMenu }));
  assert.equal(
    screen.getByRole('menuitem', { name: reportText.saveAs }).getAttribute('aria-disabled'),
    'true'
  );
  assert.equal(
    screen.getByRole('menuitem', { name: reportText.export }).getAttribute('aria-disabled'),
    'true'
  );
  assert.equal(
    screen.getByRole('menuitem', { name: reportText.createTemplateFromCurrent })
      .getAttribute('aria-disabled'),
    'true'
  );
});

test('late permissions from the previous company and session cannot enable report controls', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'analyst-a', companyIds: ['company-a'] },
    expiresAt: 'session-a',
    provider: 'local',
  };
  state.dataSources = {
    items: [{
      id: 'source-b',
      name: 'Fuente B',
      companyId: 'company-b',
      typeOfOrigin: 1,
      tables: [],
    }],
    loading: false,
  };
  const pending = new Map();
  t.mock.method(authorization, 'getCompanyPermissions', companyId => {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    pending.set(companyId, { promise, resolve });
    return promise;
  });
  const view = render(React.createElement(ReportViewer, {
    labels: reportText,
    reportAliases: {},
    commonLabels: {
      ...locale.common,
      boolTrue: locale.pages.dataViewer.boolTrue,
      boolFalse: locale.pages.dataViewer.boolFalse,
    },
    icon: Users,
    idPrefix: 'report-permissions-race-test',
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: async () => ({
      data: [],
      summary: null,
      pagination: { page: 1, pageSize: 0, totalItems: 0, totalPages: 0 },
    }),
  }));

  await waitFor(() => assert.equal(pending.has('company-a'), true));
  state.auth.selectedCompanyId = 'company-b';
  state.auth.session = {
    user: { id: 'analyst-b', companyIds: ['company-b'] },
    expiresAt: 'session-b',
    provider: 'local',
  };
  view.rerender(React.createElement(ReportViewer, {
    labels: reportText,
    reportAliases: {},
    commonLabels: {
      ...locale.common,
      boolTrue: locale.pages.dataViewer.boolTrue,
      boolFalse: locale.pages.dataViewer.boolFalse,
    },
    icon: Users,
    idPrefix: 'report-permissions-race-test',
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport: async () => ({
      data: [],
      summary: null,
      pagination: { page: 1, pageSize: 0, totalItems: 0, totalPages: 0 },
    }),
  }));
  await waitFor(() => assert.equal(pending.has('company-b'), true));

  await act(async () => {
    pending.get('company-b').resolve({
      companyId: 'company-b',
      permissions: [],
    });
    await pending.get('company-b').promise;
  });
  await act(async () => {
    pending.get('company-a').resolve({
      companyId: 'company-a',
      permissions: [
        { resource: 'report', action: 'read' },
        { resource: 'report', action: 'run' },
        { resource: 'report', action: 'export' },
      ],
    });
    await pending.get('company-a').promise;
  });

  const sourceTrigger = screen.getByRole('combobox', { name: reportText.selectSource });
  assert.equal(sourceTrigger.disabled, true);
});

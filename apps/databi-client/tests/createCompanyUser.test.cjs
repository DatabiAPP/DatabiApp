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
const Page = require('../src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx').default;
const AccountPage = require('../src/app/(dashboard)/cuenta/page.tsx').default;
const CompanyManagementPage = require('../src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page.tsx').default;
const CompanyRequiredParametersTab = require('../src/components/companies/CompanyRequiredParametersTab').default;
const { CompanySwitcher } = require('../src/components/CompanySwitcher');
const { setSelectedCompany } = require('../src/store/authSlice');
const CreateCompanyDialog = require('../src/components/companies/CreateCompanyDialog').default;
const {
  toCompanyBusinessProfileInput,
} = require('../src/components/companies/CompanyBusinessProfileFields');
const RolesPage = Page;
const DataViewerPage = require('../src/app/(dashboard)/inicio/page.tsx').default;
const ConfigurationCenterPage = require('../src/app/(dashboard)/centro-de-ajustes/page.tsx').default;
const MatrixPage = require('../src/app/(dashboard)/centro-de-ajustes/roles-y-permisos/page.tsx').default;
const ReportTemplatesList = require('../src/components/reports/ReportTemplatesList').default;
const ReportFilesList = require('../src/components/reports/ReportFilesList').default;
const ReportViewer = require('../src/components/reports/ReportViewer').default;
const reportServices = require('../src/api/reportServices');
const viewPreferences = require('../src/api/viewPreferenceService');
const { clearScopedCache } = require('../src/api/scopedCache');
const { Users } = require('lucide-react');
const text = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
const accountText = require('../src/i18n').getLocaleTexts().pages.account;
const reportText = require('../src/i18n').getLocaleTexts().pages.clientReports;
const locale = require('../src/i18n').getLocaleTexts();
const passwordText = locale.pages.register.step3;
const companyText = locale.pages.companyManagement;

afterEach(() => {
  cleanup();
  clearScopedCache();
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
  context.mock.method(authorization, 'getAccountCapabilities', () => new Promise(resolve => {
    resolveCapabilities = resolve;
  }));
  context.mock.method(authorization, 'getCompanyPermissions', () => new Promise(resolve => {
    resolvePermissions = resolve;
  }));

  const view = render(React.createElement(ConfigurationCenterPage));
  assert.ok(screen.getByRole('status'));
  assert.ok(view.container.querySelector('[data-slot="skeleton"]'));
  assert.equal(screen.queryByRole('link'), null);

  await act(async () => resolveCapabilities({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: true,
    canManageOtherCompanies: false,
  }));
  assert.ok(screen.getByRole('status'));
  await act(async () => resolvePermissions({ companyId: 'company-a', permissions: [] }));
  assert.equal(screen.queryByRole('status'), null);
  assert.ok(screen.getByRole('link', { name: /usuarios/i }));
});

test('configuration center shows Roles y permisos strictly when canManageRoles is true', async context => {
  state.auth.selectedCompanyId = 'company-a';
  let canManageRoles = false;
  context.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  context.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: canManageRoles ? 'admin' : 'client',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));

  const view = render(React.createElement(ConfigurationCenterPage));
  assert.ok(await screen.findByRole('link', { name: /administrar: usuarios/i }));
  assert.equal(screen.queryByRole('link', { name: /roles y permisos/i }), null);

  view.unmount();
  clearScopedCache();
  canManageRoles = true;
  render(React.createElement(ConfigurationCenterPage));
  assert.ok(await screen.findByRole('link', { name: /administrar: usuarios/i }));
  assert.ok(screen.getByRole('link', { name: /configurar: roles y permisos/i }));
});

test('configuration center replaces its skeletons with an error on failure', async context => {
  state.auth.selectedCompanyId = 'company-a';
  context.mock.method(authorization, 'getAccountCapabilities', async () => {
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
  await customer.findByLabelText(/obligatorios/i);
  assert.ok(customer.getByText('0 / 21'));
  const items = within(screen.getByRole('region', { name: 'Artículos' }));
  assert.ok(items.getByText('1 / 9'));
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
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [{ resource: 'company_settings', action: 'manage' }],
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
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: true,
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
  fireEvent.change(dialog.getByRole('searchbox', { name: labels.searchCompany }), { target: { value: 'sede' } });
  assert.equal(dialog.getAllByRole('listitem').filter(item => item.querySelector('button')).length, 10);
  assert.equal(dialog.queryByRole('navigation', { name: labels.pagination }), null);
  fireEvent.change(dialog.getByRole('searchbox', { name: labels.searchCompany }), { target: { value: 'empresa b' } });
  assert.equal(dialog.queryByRole('button', { name: 'Empresa A' }), null);
  assert.ok(dialog.getByRole('button', { name: 'Empresa B' }));
  fireEvent.change(dialog.getByRole('searchbox', { name: labels.searchCompany }), { target: { value: 'sin asignar' } });
  assert.ok(dialog.getByText(labels.noMatchingCompanies));
});

test('platform parameter capability does not enable configuration without an active company', async t => {
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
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
    totalItems: 12,
    lastSync: '2026-11-28T12:00:00.000Z',
    searchQuery: '',
    appliedFilters: undefined,
    loading: false,
    search: () => {},
    goToPage: () => {},
    refresh: () => {},
    requiredParameterStatus: {
      requiredParameterNames: ['contact', 'alias'],
      incompleteRowCount: 3,
      missingRequiredParameterCounts: { contact: 2, alias: 0 },
    },
  };
  const requests = [];
  t.mock.method(viewerHook, 'useTableViewer', options => {
    requests.push(options);
    return result;
  });
  const { rerender } = render(React.createElement(DataViewerPage));
  await screen.findByRole('button', { name: 'QuickBooks' });
  const pendingIcon = await screen.findByLabelText(labels.pendingRowsCountTooltip);
  const lastSyncIcon = screen.getByLabelText(labels.lastSyncTooltip);
  const countIcon = screen.getByLabelText(labels.recordsCountTooltip);
  assert.ok(lastSyncIcon.compareDocumentPosition(countIcon) & Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(countIcon.compareDocumentPosition(pendingIcon) & Node.DOCUMENT_POSITION_FOLLOWING);
  const pendingStat = pendingIcon.closest('span.text-detail') ?? pendingIcon.parentElement;
  assert.equal(pendingStat.textContent?.trim(), '3');
  assert.equal(screen.queryByRole('button', { name: labels.reviewIncompleteRows }), null);
  assert.equal(screen.queryByText(labels.incompleteRowsNotice(3, 'Cliente')), null);
  assert.equal(requests.at(-1).incompleteOnly, false);

  fireEvent.click(pendingStat);
  assert.equal(requests.at(-1).incompleteOnly, false);

  const pendingSelect = screen.getByRole('combobox', { name: labels.missingRequiredParameter });
  fireEvent.keyDown(pendingSelect, { key: 'ArrowDown' });
  assert.ok(await screen.findByRole('option', { name: new RegExp(labels.allRequiredParameters) }));
  const allIncompleteOption = await screen.findByRole('option', { name: new RegExp(labels.allIncompleteRowsOption) });
  assert.match(allIncompleteOption.textContent ?? '', /3/);
  fireEvent.click(allIncompleteOption);
  assert.equal(requests.at(-1).incompleteOnly, true);
  assert.equal(requests.at(-1).missingRequiredParameter, undefined);
  assert.equal(requests.at(-1).importDate, undefined);

  fireEvent.keyDown(pendingSelect, { key: 'ArrowDown' });
  const contactOption = await screen.findByRole('option', { name: /Contacto/ });
  assert.match(contactOption.textContent ?? '', /2/);
  assert.equal(screen.queryByRole('option', { name: /Alias/ }), null);
  fireEvent.click(contactOption);
  assert.equal(requests.at(-1).incompleteOnly, false);
  assert.equal(requests.at(-1).missingRequiredParameter, 'contact');

  result.appliedFilters = { searchQuery: 'mimi', missingRequiredParameter: 'contact' };
  rerender(React.createElement(DataViewerPage));
  const reportLabels = locale.pages.clientReports;
  const viewer = screen.getByRole('button', { name: reportLabels.hideControls }).closest('[data-slot="card"]');
  assert.equal(viewer.querySelector('dl'), null);
  fireEvent.click(screen.getByRole('button', { name: reportLabels.hideControls }));
  assert.match(viewer.querySelector('dl').textContent, /Búsqueda aplicada: mimi.*pendientes: .*Contacto/i);
  assert.equal(requests.at(-1).missingRequiredParameter, 'contact');
  result.appliedFilters = undefined;
  rerender(React.createElement(DataViewerPage));
  assert.equal(viewer.querySelector('dl'), null);
  fireEvent.click(screen.getByRole('button', { name: reportLabels.showControls }));

  fireEvent.keyDown(pendingSelect, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(labels.allRequiredParameters) }));
  assert.equal(requests.at(-1).incompleteOnly, false);
  assert.equal(requests.at(-1).missingRequiredParameter, undefined);

  result.loading = true;
  result.requiredParameterStatus = undefined;
  rerender(React.createElement(DataViewerPage));
  assert.equal(screen.getByRole('combobox', { name: labels.missingRequiredParameter }).disabled, false);
  assert.equal(warn.mock.callCount(), 0);

  result.loading = false;
  result.requiredParameterStatus = {
    requiredParameterNames: ['contact', 'alias'],
    incompleteRowCount: 0,
    missingRequiredParameterCounts: { contact: 0, alias: 0 },
  };
  rerender(React.createElement(DataViewerPage));
  assert.equal(screen.queryByLabelText(labels.pendingRowsCountTooltip), null);
  assert.equal(screen.getByRole('combobox', { name: labels.missingRequiredParameter }).disabled, true);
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
  const { TypeOfOriginEnum } = require('@ikxvxn/databi-sharedtypes');
  const labels = locale.pages.dataViewer;
  render(React.createElement(RowDetailModal, {
    open: true,
    onOpenChange: () => {},
    row: { importedAt: '2026-11-27T12:00:00.000Z', missingRequiredParameters: ['personalIdType'] },
    rowKey: 'customer-1',
    columns: [],
    virtualParams: [],
    externalDbId: 'source-1',
    sourceKey: TypeOfOriginEnum.quickbooks_desktop,
    tableName: 'Customer',
    canEditRows: true,
  }));
  const dialog = within(screen.getByRole('dialog'));
  assert.ok(dialog.getAllByText('27/11/2026').length >= 1);
  const pendingCard = dialog.getByText(labels.incompleteRequiredParametersTitle).closest('.expandable-list-item');
  assert.ok(pendingCard);
  assert.ok(within(pendingCard).getByLabelText(labels.incompleteRequiredParametersCountTooltip));
  assert.ok(within(pendingCard).getByText('1'));
  assert.ok(!within(pendingCard).queryByText(/1\s+obligatorio/i));
  assert.ok(!within(pendingCard).queryByText('Tipo de Identificación del Cliente'));
  fireEvent.click(within(pendingCard).getByRole('button', { name: 'Expandir' }));
  assert.ok(within(pendingCard).getByText('Tipo de Identificación del Cliente').closest('li'));
  assert.ok(!within(pendingCard).queryByText(/Edita el registro para/i));
  const editButton = dialog.getByRole('button', { name: labels.editButton });
  assert.equal(editButton.querySelector('svg'), null);
  assert.equal(dialog.queryByText(/plantilla/i), null);
  fireEvent.click(editButton);
  const saveButton = dialog.getByRole('button', { name: labels.editParams.saveButton });
  assert.equal(saveButton.disabled, true);
  assert.ok(dialog.getByRole('button', { name: locale.common.cancel }));

  cleanup();
  render(React.createElement(RowDetailModal, {
    open: true,
    onOpenChange: () => {},
    row: { importedAt: '2026-11-27T12:00:00.000Z', missingRequiredParameters: ['personalIdType', 'country'] },
    rowKey: 'customer-2',
    columns: [],
    virtualParams: [],
    externalDbId: 'source-1',
    sourceKey: TypeOfOriginEnum.quickbooks_desktop,
    tableName: 'Customer',
    canEditRows: false,
  }));
  const readOnlyDialog = within(screen.getByRole('dialog'));
  const readOnlyPendingCard = readOnlyDialog.getByText(labels.incompleteRequiredParametersTitle).closest('.expandable-list-item');
  assert.ok(within(readOnlyPendingCard).getByLabelText(labels.incompleteRequiredParametersCountTooltip));
  assert.ok(within(readOnlyPendingCard).getByText('2'));
  fireEvent.click(within(readOnlyPendingCard).getByRole('button', { name: 'Expandir' }));
  assert.ok(within(readOnlyPendingCard).getByText(labels.incompleteRequiredParametersReadOnlyHint));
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

function openMenuTrigger(trigger) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

test('Create user displays and submits the selected company as the destination', async t => {
  state.auth.selectedCompanyId = 'company-b';
  const create = t.mock.method(authorization, 'createCompanyUser', async payload => ({
    id: 'new', name: payload.name, email: payload.email, emailVerified: false,
  }));
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'create' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async () => []);
  t.mock.method(companies, 'getCompanies', async ids =>
    ids.map(id => ({ id, name: id === 'company-b' ? 'Company B' : 'Company A' }))
  );

  const page = render(React.createElement(Page));
  openMenuTrigger(await screen.findByRole('button', { name: locale.common.moreActions }));
  fireEvent.click(await screen.findByText(text.addUserToCompany));
  fireEvent.click(await screen.findByRole('menuitem', { name: text.createNewUser }));
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok((await dialog.findAllByText('Company B')).length >= 1);
  const initialRole = await dialog.findByRole('combobox', { name: text.initialRole });
  assert.match(initialRole.textContent ?? '', /Analista/);
  fireEvent.keyDown(initialRole, { key: 'ArrowDown' });
  assert.ok(await screen.findByRole('option', { name: 'Administrador' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Empleado' }));

  state.auth.selectedCompanyId = 'company-a';
  page.rerender(React.createElement(Page));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null));

  openMenuTrigger(await screen.findByRole('button', { name: locale.common.moreActions }));
  fireEvent.click(await screen.findByText(text.addUserToCompany));
  fireEvent.click(await screen.findByRole('menuitem', { name: text.createNewUser }));
  const reopened = within(await screen.findByRole('dialog'));
  assert.ok((await reopened.findAllByText('Company A')).length >= 1);
  const roleA = await reopened.findByRole('combobox', { name: text.initialRole });
  fireEvent.keyDown(roleA, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Empleado' }));
  fireEvent.change(reopened.getByLabelText(text.name), { target: { value: 'New User' } });
  fireEvent.change(reopened.getByLabelText(text.email), { target: { value: 'new@example.com' } });
  fireEvent.click(reopened.getByRole('button', { name: locale.common.create }));
  await waitFor(() => assert.deepEqual(create.mock.calls.map(call => call.arguments[0]), [{
    companyId: 'company-a', name: 'New User', email: 'new@example.com',
    roleKey: 'employee',
  }]));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null));
});

test('the user table refreshes after linking and unlinking companies from the same modal', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const employeeRole = { key: 'employee', name: 'Empleado', hierarchyLevel: 2 };
  const adminRole = { key: 'admin', name: 'Administrador', hierarchyLevel: 4 };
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
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: true,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [adminRole, employeeRole]);
  t.mock.method(authorization, 'getCompanyAssignments', async () => [
    {
      userId: 'operator',
      companyId: 'company-a',
      roleKey: 'admin',
      name: 'Admin User',
      email: 'admin@example.com',
      emailVerified: true,
      memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
    },
    {
      userId: 'target',
      companyId: 'company-a',
      roleKey: 'employee',
      name: 'Target User',
      email: 'target@example.com',
      emailVerified: true,
      memberships: linked ? [readonly, editable] : [readonly],
    },
  ]);
  t.mock.method(authorization, 'getManagedUsersPage', async () => ({
    data: [
      {
        id: 'operator',
        name: 'Admin User',
        email: 'admin@example.com',
        emailVerified: true,
        memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
      },
      {
        id: 'target',
        name: 'Target User',
        email: 'target@example.com',
        emailVerified: true,
        memberships: linked ? [readonly, editable] : [readonly],
      },
    ],
    pagination: { page: 1, totalItems: 2, totalPages: 1 },
  }));
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
  t.mock.method(authorization, 'getUserMembershipOptions', async () => [
    readonly, { ...editable, roleKey: linked ? 'employee' : null, canAdd: !linked, canRemove: linked },
  ]);
  const add = t.mock.method(authorization, 'assignCompanyUsers', async () => { linked = true; });
  const remove = t.mock.method(authorization, 'removeCompanyAssignment', async () => { linked = false; });
  const successToast = t.mock.method(toast, 'success', () => undefined);
  render(React.createElement(Page));

  // Tab 1 (Miembros de empresa): no Building2, no linked-companies Detalles icon, and row-click does not open modal
  const tab1Row = await screen.findByRole('row', { name: /Target User/ });
  assert.equal(within(tab1Row).queryByRole('button', { name: `${text.manageUserCompanies}: Target User` }), null);
  assert.equal(within(tab1Row).queryByRole('button', { name: text.onlyThisCompany }), null);
  fireEvent.click(within(tab1Row).getByText('Target User'));
  assert.equal(screen.queryByRole('dialog'), null);

  // Tab 2 (Miembros de compañía): shows linked-companies tooltip, Building2 action, and opens modal on row click
  fireEvent.click(screen.getByRole('tab', { name: text.systemAccountsTab }));
  const targetRow = () => screen.getByRole('row', { name: /Target User/, hidden: true });
  assert.ok(await within(await screen.findByRole('row', { name: /Target User/ })).findByRole('button', {
    name: text.onlyThisCompany,
  }));
  assert.equal(within(targetRow()).queryByText('Company A, Company B'), null);
  assert.ok(screen.getByRole('button', { name: `${text.manageUserCompanies}: Target User` }));
  fireEvent.click(within(targetRow()).getByText('Target User'));
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok(await dialog.findByText('Company A'));
  assert.equal(dialog.queryByRole('button', { name: locale.common.save }), null);
  assert.equal(dialog.queryByRole('button', { name: locale.common.cancel }), null);
  assert.ok(dialog.getByRole('button', { name: `${text.removeCompanyAccess}: Company A` }).disabled);
  fireEvent.click(dialog.getByRole('button', { name: `${text.addCompanyAccess}: Company B` }));
  await waitFor(() => assert.ok(successToast.mock.calls.some(
    call => call.arguments[0] === text.companyAccessAdded('Company B')
  )));
  assert.deepEqual(add.mock.calls[0].arguments[0], {
    companyId: 'company-b', userIds: ['target'], roleKey: 'employee',
  });
  assert.ok(await within(targetRow()).findByRole('button', {
    name: text.thisCompanyAndMore(1),
    hidden: true,
  }));

  fireEvent.click(await dialog.findByRole('button', { name: `${text.removeCompanyAccess}: Company B` }));
  assert.equal(remove.mock.callCount(), 0);
  // Explicit temporary modal-over-modal exception: ConfirmModal opens above ManageUserCompaniesModal
  const allDialogs = await screen.findAllByRole('dialog', { hidden: true });
  assert.equal(allDialogs.length, 2);
  const confirmDialog = within(screen.getByRole('dialog', { name: text.removeCompanyAccess }));
  fireEvent.click(confirmDialog.getByRole('button', { name: text.removeShort }));
  await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
  await waitFor(() => assert.ok(successToast.mock.calls.some(
    call => call.arguments[0] === text.companyAccessRemoved('Company B')
  )));
  assert.deepEqual(remove.mock.calls[0].arguments, ['company-b', 'target']);
  await waitFor(() => assert.equal(within(targetRow()).queryByRole('button', {
    name: text.thisCompanyAndMore(1),
    hidden: true,
  }), null));
  assert.ok(within(targetRow()).getByRole('button', {
    name: text.onlyThisCompany,
    hidden: true,
  }));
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
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'employee',
    permissions: [{ resource: 'company_membership', action: 'read' }],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async () => [{
    userId: 'current-user',
    companyId: 'company-a',
    roleKey: 'employee',
    name: 'Current User',
    email: 'current@example.com',
    emailVerified: true,
    memberships: [],
  }]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);

  render(React.createElement(Page));
  const row = within(await screen.findByRole('row', { name: /Current User/ }));

  assert.equal(screen.queryByRole('tab'), null);
  assert.ok(row.getByRole('button', { name: text.currentUser }));
  assert.equal(row.queryByText(text.currentUser), null);
  assert.equal(row.queryByRole('button', {
    name: `${text.manageUserCompanies}: Current User`,
  }), null);
  assert.equal(row.getByRole('button', { name: `${text.removeAssignment}: Current User` }).disabled, true);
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
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  ];
  let assignedRole = null;
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true,
    canCreateCompany: true,
    canManageRoles: true,
    canManageUsers: true,
    canManageOtherCompanies: true,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => roles);
  t.mock.method(authorization, 'getCompanyAssignments', async () => [{
    userId: user.id,
    companyId: 'company-a',
    roleKey: 'admin',
    name: user.name,
    email: user.email,
    emailVerified: true,
    memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
  }]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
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
  fireEvent.click(await screen.findByRole('tab', { name: text.systemAccountsTab }));
  assert.ok(await screen.findByText(user.name));
  assert.equal(screen.getByRole('button', { name: `${text.deleteUser}: ${user.name}` }).disabled, true);
  fireEvent.click(screen.getByRole('button', { name: `${text.manageUserCompanies}: ${user.name}` }));
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok(await dialog.findByText('Company B'));
  const roleSelect = await dialog.findByRole('combobox', { name: `${text.selectRole}: Company B` });
  fireEvent.keyDown(roleSelect, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Administrador' }));
  fireEvent.click(dialog.getByRole('button', { name: `${text.addCompanyAccess}: Company B` }));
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
  assert.equal(dialog.getAllByRole('button', { name: new RegExp(text.addCompanyAccess) }).length, 5);
  fireEvent.click(currentNav.getByRole('link', { name: locale.common.next }));
  assert.ok(dialog.getByText('Actual 6'));
  assert.equal(dialog.queryByText('Actual 1'), null);
  assert.ok(dialog.getByText('Disponible 1'));
  fireEvent.click(availableNav.getByRole('link', { name: locale.common.next }));
  assert.ok(dialog.getByText('Actual 6'));
  assert.ok(dialog.getByText('Disponible 6'));
  fireEvent.click(dialog.getByRole('button', { name: `${text.addCompanyAccess}: Disponible 6` }));
  assert.ok(await dialog.findByText('Disponible 1'));
  assert.equal(dialog.queryByRole('navigation', { name: text.availableUserCompaniesPagination }), null);
  assert.ok(dialog.getByText('Actual 6'));

  const search = dialog.getByRole('searchbox', { name: locale.pages.companySwitcher.searchCompany });
  fireEvent.change(search, { target: { value: '  5  ' } });
  // Search filters ONLY Empresas disponibles; Empresas actuales stays on page 6 (Actual 6)
  assert.ok(dialog.getByText('Actual 6'));
  assert.ok(dialog.getByText('Disponible 5'));
  assert.equal(dialog.queryByText('Disponible 1'), null);
  assert.equal(dialog.queryByRole('navigation', { name: text.availableUserCompaniesPagination }), null);
  fireEvent.change(search, { target: { value: 'DISPONIBLE 2' } });
  assert.ok(dialog.getByText('Disponible 2'));
  assert.ok(dialog.getByText('Actual 6'));
  fireEvent.change(search, { target: { value: 'NO-MATCH' } });
  assert.ok(dialog.getByText(locale.pages.companySwitcher.noMatchingCompanies));
  assert.ok(dialog.getByText('Actual 6'));
  fireEvent.change(search, { target: { value: '' } });
  assert.ok(dialog.getByText('Actual 6'));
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
    isOrganizationOwner: true,
  }));

  render(React.createElement(AccountPage));
  assert.ok(await screen.findByRole('heading', { name: accountText.title }));
  assert.ok(await screen.findByText('account@example.com'));
  assert.ok(await screen.findByText('Empleado'));
  assert.ok(await screen.findByText('Analista'));
  assert.ok(await screen.findByText(accountText.activeCompany));
  assert.ok(await screen.findByText(accountText.organizationOwner));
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
    isOrganizationOwner: false,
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
    isOrganizationOwner: false,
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
    isOrganizationOwner: false,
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
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true,
    canCreateCompany: true,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));

  render(React.createElement(CompanyManagementPage));
  fireEvent.click(await screen.findByRole('button', { name: companyText.createCompany }));
  assert.ok(await screen.findByRole('dialog'));
  assert.ok(screen.getByLabelText(companyText.businessName));
});

test('the roles heading and members follow the active company', async t => {
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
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
  assert.ok(await screen.findByText('Company A'));
  assert.ok(screen.getByText('Member of company-a'));
  state.auth.selectedCompanyId = 'company-b';
  page.rerender(React.createElement(RolesPage));
  assert.ok(await screen.findByText('Company B'));
  assert.ok(screen.getByText('Member of company-b'));
  assert.equal(screen.queryByText('Member of company-a'), null);
});

test('users with company_membership:update see all active roles without artificial hierarchy walls', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const memberText = name => `Member ${name}`;
  const roleOptions = [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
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
  assert.ok(within(peerRow).getByRole('combobox', { name: new RegExp(text.changeRole) }));
  const select = within(employeeRow).getByRole('combobox', { name: new RegExp(text.changeRole) });
  fireEvent.keyDown(select, { key: 'ArrowDown' });
  const options = await screen.findAllByRole('option');
  assert.deepEqual(options.map(option => option.textContent), ['Administrador', 'Empresario', 'Empleado', 'Analista']);
});

test('change-role select is disabled when only the current role exists', async t => {
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId, permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'client', name: 'Operador' },
    { userId: 'employee', companyId, roleKey: 'employee', name: 'Empleado' },
  ]);
  t.mock.method(companies, 'getCompanies', async id => [{ id: id[0], name: 'Company A' }]);
  render(React.createElement(RolesPage));
  const select = await screen.findByRole('combobox', { name: `${text.changeRole}: Empleado` });
  assert.equal(select.disabled, true);
});

test('role management leaves account creation and company linking to user management', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const roleText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  const roleOptions = [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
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
  assert.ok(screen.getByRole('combobox', { name: new RegExp(roleText.changeRole) }));
  assert.equal(screen.queryByRole('tab', { name: roleText.systemAccountsTab }), null);
});

function mockCompanyRoleAdmin(t, members) {
  state.auth.selectedCompanyId = 'company-a';
  const customRoles = [];
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: true,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getAuthorizationPolicy', async () => ({
    revision: 1,
    roles: [
      { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
      { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
      { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
    ],
    catalog: [{ resourceKey: 'report', actions: ['read', 'run'] }],
    grants: [],
    history: [],
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
    ...customRoles,
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'operator', companyId, roleKey: 'admin', name: 'Admin User' },
    ...members.map(member => ({ ...member, companyId })),
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
  return customRoles;
}

test('company Admin manages custom roles in Roles y permisos and cannot delete an assigned role', async t => {
  const member = { userId: 'member', roleKey: 'employee', name: 'Existing Member' };
  const customRoles = mockCompanyRoleAdmin(t, [member]);
  const list = t.mock.method(authorization, 'getDelegableCompanyPermissions', async () => [
    { resourceKey: 'report', actionKey: 'read' },
    { resourceKey: 'report', actionKey: 'run' },
  ]);
  const create = t.mock.method(authorization, 'createCompanyRole', async () => {
    const created = {
      key: 'company-custom-role', name: 'Revisión', hierarchyLevel: 1,
      permissions: [{ resourceKey: 'report', actionKey: 'read' }],
    };
    customRoles.push(created);
    return created;
  });
  const update = t.mock.method(authorization, 'updateCompanyRole', async (key, payload) => {
    const found = customRoles.find(r => r.key === key);
    if (found) Object.assign(found, { name: payload.name, permissions: payload.permissions });
  });
  const remove = t.mock.method(authorization, 'deleteCompanyRole', async () => undefined);
  const assign = t.mock.method(authorization, 'setCompanyAssignment', async payload => {
    member.roleKey = payload.roleKey;
  });

  const rolesView = render(React.createElement(MatrixPage));
  assert.ok(await screen.findByText('Administrador'));
  assert.equal(screen.getByRole('button', { name: `${text.deleteRole}: Administrador` }).disabled, true);
  assert.equal(screen.getByRole('button', { name: `${text.deleteRole}: Analista` }).disabled, false);
  fireEvent.click(screen.getByRole('button', { name: text.createCompanyRole }));
  const dialog = within(screen.getByRole('dialog'));
  const [read, run] = await dialog.findAllByRole('checkbox');
  assert.equal(list.mock.calls[0].arguments[0], 'company-a');
  assert.equal(read.checked, false);
  assert.equal(run.checked, false);
  const submit = dialog.getByRole('button', { name: locale.common.create });
  fireEvent.change(dialog.getByLabelText(text.companyRoleName), { target: { value: ' Revisión ' } });
  assert.equal(submit.disabled, true);
  fireEvent.click(read);
  fireEvent.click(submit);
  assert.ok(await screen.findByText('Revisión'));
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
  assert.ok(await screen.findByText('Control de ventas'));
  assert.deepEqual(update.mock.calls[0].arguments, ['company-custom-role', {
    companyId: 'company-a', name: 'Control de ventas',
    permissions: [{ resourceKey: 'report', actionKey: 'read' }, { resourceKey: 'report', actionKey: 'run' }],
  }]);
  rolesView.unmount();

  const usersView = render(React.createElement(RolesPage));
  const select = await screen.findByRole('combobox', { name: `${text.changeRole}: Existing Member` });
  fireEvent.keyDown(select, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Control de ventas' }));
  await waitFor(() => assert.deepEqual(assign.mock.calls[0].arguments, [{
    companyId: 'company-a', userId: 'member', roleKey: 'company-custom-role',
  }]));
  usersView.unmount();

  const rolesViewAssigned = render(React.createElement(MatrixPage));
  const deleteLabel = `${text.deleteRole}: Control de ventas`;
  assert.equal((await screen.findByRole('button', { name: deleteLabel })).disabled, true);
  rolesViewAssigned.unmount();

  member.roleKey = 'employee';
  render(React.createElement(MatrixPage));
  fireEvent.click(await screen.findByRole('button', { name: deleteLabel }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: text.deleteRole }));
  await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
  await waitFor(() => assert.equal(screen.queryByText('Control de ventas'), null));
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
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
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

test('permission matrix is unavailable when canManageRoles is false', async t => {
  state.auth.selectedCompanyId = 'company-a';
  const matrixText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: false,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'employee',
    permissions: [],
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
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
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
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true,
    canCreateCompany: true,
    canManageRoles: true,
    canManageUsers: true,
    canManageOtherCompanies: true,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => roles);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'analyst-member', companyId, roleKey: 'analyst', name: 'Analyst Member' },
  ]);
  t.mock.method(authorization, 'getDelegableCompanyPermissions', async () => []);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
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
  assert.equal(screen.queryByRole('button', { name: 'Propietario de plataforma' }), null);
  const analystCard = await screen.findByRole('button', { name: 'Analista' });
  assert.equal(within(analystCard).getByRole('button', {
    name: `${matrixText.deleteRole}: Analista`,
  }).disabled, true);
  fireEvent.click(within(analystCard).getByRole('button', {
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
  fireEvent.click(editor.getByRole('button', { name: locale.common.save }));
  await waitFor(() => assert.equal(updatePolicy.mock.callCount(), 1));
  assert.deepEqual(updatePolicy.mock.calls[0].arguments[0], {
    companyId: 'company-a',
    expectedRevision: 8,
    grants: [...history[0].grants, analystTemplateCreate],
  });
  await waitFor(() => assert.ok(
    successToast.mock.calls.some(call => call.arguments[0] === matrixText.matrixSaved)
  ));
  assert.equal(screen.queryByRole('button', { name: matrixText.openRevisionHistory }), null);
  assert.equal(restorePolicy.mock.callCount(), 0);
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

test('Phase 9: Usuarios gates Compañía tab strictly on canManageUsers, scopes Más acciones to Tab 1, and supports Tab 2 delete & company management', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'operator', name: 'Admin User', email: 'admin@example.com', companyIds: ['company-a'] },
    expiresAt: 'phase9-sort',
    provider: 'local',
  };
  let assignments = [
    {
      userId: 'zoe',
      companyId: 'company-a',
      roleKey: 'employee',
      name: 'Zoe Ruiz',
      email: 'zoe@example.com',
      emailVerified: true,
      memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'employee' }],
    },
    {
      userId: 'operator',
      companyId: 'company-a',
      roleKey: 'admin',
      name: 'Admin User',
      email: 'admin@example.com',
      emailVerified: true,
      memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
    },
    {
      userId: 'ana',
      companyId: 'company-a',
      roleKey: 'employee',
      name: 'Ana Solís',
      email: 'ana@example.com',
      emailVerified: false,
      memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'employee' }],
    },
  ];
  let canManageUsersFlag = false;
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: canManageUsersFlag,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'assign' },
      { resource: 'company_membership', action: 'update' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async () => assignments);
  t.mock.method(authorization, 'getManagedUsersPage', async () => ({
    data: [
      {
        id: 'external-user',
        name: 'External User',
        email: 'ext@example.com',
        emailVerified: true,
        memberships: [{ companyId: 'company-b', companyName: 'Company B', roleKey: 'employee' }],
      },
      {
        id: 'operator',
        name: 'Admin User',
        email: 'admin@example.com',
        emailVerified: true,
        memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
      },
    ],
    pagination: { page: 1, totalItems: 2, totalPages: 1 },
  }));
  const deleteUser = t.mock.method(authorization, 'deleteManagedUser', async () => undefined);
  t.mock.method(toast, 'success', () => undefined);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
  t.mock.method(authorization, 'setCompanyAssignment', async ({ userId, roleKey }) => {
    assignments = assignments
      .map(item => (item.userId === userId ? { ...item, roleKey } : item))
      .reverse();
    return assignments.find(item => item.userId === userId);
  });

  // 1. Role with only company_membership:assign (canManageUsers: false) NEVER sees Tab 2
  const firstRender = render(React.createElement(Page));
  assert.ok(screen.getByText(text.loadingMembers));
  assert.equal(screen.queryByText(text.loading), null);
  await screen.findByText('Ana Solís');
  assert.equal(screen.queryByRole('tab'), null, 'Single-tab collapse when canManageUsers is false');

  const readNamesOrder = () =>
    screen.getAllByRole('row').slice(1).map(row => row.querySelector('td')?.textContent?.trim());

  assert.deepEqual(readNamesOrder(), ['Admin User', 'Ana Solís', 'Zoe Ruiz']);
  const anaSelect = screen.getByRole('combobox', { name: `${text.changeRole}: Ana Solís` });
  assert.equal(anaSelect.getAttribute('data-size'), 'xs');
  fireEvent.keyDown(anaSelect, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Analista' }));
  await waitFor(() => assert.equal(anaSelect.textContent?.includes('Analista'), true));
  assert.deepEqual(readNamesOrder(), ['Admin User', 'Ana Solís', 'Zoe Ruiz']);

  openMenuTrigger(screen.getByRole('button', { name: locale.common.moreActions }));
  const assignMenu = within(await screen.findByRole('menu'));
  assert.ok(assignMenu.getByText(text.usersMenuSection));
  assert.ok(assignMenu.getByText(text.addUserToCompany));
  firstRender.unmount();
  clearScopedCache();

  // 2. Role with canManageUsers: true sees both tabs; Tab 2 hides Usuarios menu and supports ConfirmModal delete
  canManageUsersFlag = true;
  const secondRender = render(React.createElement(Page));
  const membersTab = await screen.findByRole('tab', { name: text.companyMembersTab });
  const companyTab = await screen.findByRole('tab', { name: text.systemAccountsTab });
  assert.ok(membersTab);
  assert.ok(companyTab);

  fireEvent.click(companyTab);
  await screen.findByText('External User');
  const extRow = screen.getByRole('row', { name: /External User/ });
  assert.ok(within(extRow).getByRole('button', { name: text.companyCountTooltip(1) }));
  assert.ok(within(extRow).getByRole('button', { name: `${text.manageUserCompanies}: External User` }));
  fireEvent.click(within(extRow).getByRole('button', { name: `${text.deleteUser}: External User` }));
  const confirmDialog = within(await screen.findByRole('dialog', { name: text.deleteUserTitle }));
  fireEvent.click(confirmDialog.getByRole('button', { name: locale.common.delete }));
  await waitFor(() => assert.deepEqual(deleteUser.mock.calls[0].arguments, ['external-user', 'company-a']));

  openMenuTrigger(screen.getByRole('button', { name: locale.common.moreActions }));
  const tab2Menu = within(await screen.findByRole('menu'));
  assert.ok(tab2Menu.getByText(locale.common.viewerMenu));
  assert.equal(tab2Menu.queryByText(text.usersMenuSection), null);
  secondRender.unmount();
  clearScopedCache();

  // 3. !companyId && canManageUsers === true renders Tab 2 directly without selectUserPrompt
  state.auth.selectedCompanyId = null;
  state.auth.session.user = { ...state.auth.session.user, companyIds: [] };
  const noCompanyRender = render(React.createElement(Page));
  await noCompanyRender.findByText('External User');
  assert.equal(noCompanyRender.queryByText(text.selectUserPrompt), null);
  assert.equal(noCompanyRender.queryByRole('tab'), null);
  noCompanyRender.unmount();
  clearScopedCache();

  // 4. Legacy ?tab=cuentas / ?panel=gestion-avanzada deep link opens Tab 2 when both tabs authorized
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session.user = { ...state.auth.session.user, companyIds: ['company-a'] };
  dom.reconfigure({ url: 'http://localhost/centro-de-ajustes/usuarios?tab=cuentas' });
  const deepLinkRender = render(React.createElement(Page));
  const selectedCompanyTab = await deepLinkRender.findByRole('tab', { name: text.systemAccountsTab });
  assert.equal(selectedCompanyTab.getAttribute('aria-selected'), 'true');
  deepLinkRender.unmount();
  dom.reconfigure({ url: 'http://localhost' });
});

test('Phase 9: AddCompanyUsersModal uses multi-select DataViewer and ColumnPopulationModal preloads shared editor options once', async t => {
  const AddCompanyUsersModal = require('../src/components/appModals/AddCompanyUsersModal').default;
  const { ColumnPopulationModal } = require('../src/components/tableViewer/ColumnPopulationModal');
  const ManageUserCompaniesModal = require('../src/components/appModals/ManageUserCompaniesModal').default;
  const viewerHook = require('../src/hooks/useTableViewer');
  const tableData = require('../src/api/tableDataService');
  const countryApi = require('../src/api/countryService');
  const { clearParamSuggestionsCache } = require('../src/hooks/useParamSuggestions');
  const labels = locale.pages.dataViewer;
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'admin-self', name: 'Admin Self', email: 'admin@alfa.test', companyIds: ['company-a'] },
    expiresAt: 'phase9-modals',
    provider: 'local',
  };
  const roles = [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];

  // 1. AddCompanyUsersModal (Desde compañía) renders DataViewer table + multi-select checkboxes
  const getCandidates = t.mock.method(authorization, 'getManagedUsersPage', async (_p, _l, _s, filters) => ({
    data: filters?.excludeCompanyId
      ? [
          {
            id: 'u1',
            name: 'María López',
            email: 'maria@alfa.test',
            emailVerified: true,
            memberships: [{ companyId: 'company-b', companyName: 'Company B', roleKey: 'employee' }],
          },
          {
            id: 'u2',
            name: 'Luis Pérez',
            email: 'luis@alfa.test',
            emailVerified: false,
            memberships: [],
          },
        ]
      : [],
    pagination: { page: 1, limit: 20, totalItems: 2, totalPages: 1, hasNextPage: false, hasPrevPage: false },
  }));
  const batchAssign = t.mock.method(authorization, 'assignCompanyUsers', async () => []);
  const addedCounts = [];
  const addModal = render(
    React.createElement(AddCompanyUsersModal, {
      companyId: 'company-a',
      companyName: 'Company A',
      preloadedRoles: roles,
      onClose() {},
      onAdded(count) { addedCounts.push(count); },
    })
  );
  const addDialog = within(await screen.findByRole('dialog'));
  await addDialog.findByText('María López');
  assert.ok(addDialog.getByRole('table'));
  assert.equal(getCandidates.mock.calls[0].arguments[3]?.excludeCompanyId, 'company-a');
  const submitAdd = addDialog.getByRole('button', { name: locale.common.add });
  assert.equal(submitAdd.disabled, true);
  assert.equal(submitAdd.querySelector('svg'), null);

  fireEvent.click(addDialog.getByRole('checkbox', { name: text.selectAllUsersOnPage }));
  assert.equal(submitAdd.disabled, false);
  fireEvent.click(submitAdd);
  await waitFor(() => assert.deepEqual(batchAssign.mock.calls[0].arguments[0], {
    companyId: 'company-a',
    userIds: ['u1', 'u2'],
    roleKey: 'analyst',
  }));
  assert.deepEqual(addedCounts, [2]);
  addModal.unmount();

  // 2. ColumnPopulationModal removes pending filter in Step 1, inherits main-list filter, and preloads Valor options once per modal
  const viewerCalls = [];
  t.mock.method(viewerHook, 'useTableViewer', options => {
    viewerCalls.push(options);
    return {
      columns: [{ key: 'Name', label: 'Nombre', type: 'string' }],
      data: [
        { _id: 'row-1', Name: 'Cliente 1', virtualParams: {} },
        { _id: 'row-2', Name: 'Cliente 2', virtualParams: {} },
      ],
      page: 1,
      totalPages: 1,
      totalItems: 2,
      keyField: '_id',
      searchQuery: '',
      loading: false,
      search: () => {},
      goToPage: () => {},
      refresh: () => {},
      requiredParameterStatus: {
        requiredParameterNames: ['contact', 'alias', 'country', 'consolidatedCustomer'],
        incompleteRowCount: 4,
        missingRequiredParameterCounts: { contact: 3, alias: 0, country: 2, consolidatedCustomer: 1 },
      },
    };
  });
  const getCountriesMock = t.mock.method(countryApi, 'getCountries', async () => [
    { code: 'CR', name: 'Costa Rica' },
    { code: 'US', name: 'Estados Unidos' },
  ]);
  clearParamSuggestionsCache();
  const getSuggestionsMock = t.mock.method(tableData, 'fetchParamSuggestions', async () => [
    'Grupo Consolidado Alpha',
  ]);
  const batchUpdate = t.mock.method(tableData, 'updateDataViewerParameterBatch', async () => ({
    updatedCount: 2,
  }));
  t.mock.method(toast, 'success', () => undefined);

  const originalCountriesState = state.countries;
  const listeners = new Set();
  state.countries = { items: [], loading: false, loaded: false, error: null };
  t.mock.method(storeHooks, 'useAppSelector', select => {
    const [, forceUpdate] = React.useReducer(x => x + 1, 0);
    React.useEffect(() => {
      listeners.add(forceUpdate);
      return () => { listeners.delete(forceUpdate); };
    }, []);
    return select({ ...state });
  });
  const notifyStore = () => {
    for (const listener of listeners) listener();
  };
  t.mock.method(storeHooks, 'useAppDispatch', () => {
    const dispatch = action => {
      if (typeof action === 'function') return action(dispatch, () => ({ ...state }), undefined);
      if (action?.type === 'countries/fetchCountries/pending') {
        state.countries = { ...state.countries, loading: true, error: null };
        notifyStore();
      } else if (action?.type === 'countries/fetchCountries/fulfilled') {
        state.countries = { items: action.payload, loading: false, loaded: true, error: null };
        notifyStore();
      }
      return action;
    };
    return dispatch;
  });

  const popView = render(
    React.createElement(ColumnPopulationModal, {
      open: true,
      onOpenChange() {},
      externalDbId: 'db-1',
      tableName: 'Customer',
      initialMissingRequiredParameter: 'contact',
      initialParameterId: 'vp-contact',
      parameters: [
        { id: 'vp-contact', name: 'contact', label: 'Contacto', parameterType: 'text' },
        { id: 'vp-alias', name: 'alias', label: 'Alias', parameterType: 'text' },
        { id: 'vp-country', name: 'country', label: 'País', parameterType: 'category' },
        { id: 'vp-consolidated', name: 'consolidatedCustomer', label: 'Cliente consolidado', parameterType: 'text' },
      ],
      visibleColumns: [{ key: 'Name', label: 'Nombre', type: 'string' }],
      paramsLoading: false,
      dataSourceName: 'QuickBooks',
      tableDisplayName: 'Cliente',
      requiredParameterStatus: {
        requiredParameterNames: ['contact', 'alias', 'country', 'consolidatedCustomer'],
        incompleteRowCount: 4,
        missingRequiredParameterCounts: { contact: 3, alias: 0, country: 2, consolidatedCustomer: 1 },
      },
    })
  );
  const popDialog = within(await screen.findByRole('dialog'));
  assert.equal(popDialog.queryByRole('combobox', { name: labels.missingRequiredParameter }), null);
  assert.equal(popDialog.getByRole('button', { name: text.clearFilters }).disabled, true);
  assert.equal(viewerCalls.at(-1).missingRequiredParameter, 'contact');

  const paramToPopulate = popDialog.getByRole('combobox', { name: labels.population.parameter });
  assert.match(paramToPopulate.textContent ?? '', /Contacto/);
  fireEvent.keyDown(paramToPopulate, { key: 'ArrowDown' });
  const targetContactOpt = await screen.findByRole('option', { name: /Contacto/ });
  assert.match(targetContactOpt.textContent ?? '', /3/);
  const targetAliasOpt = await screen.findByRole('option', { name: /Alias/ });
  assert.doesNotMatch(targetAliasOpt.textContent ?? '', /\d/);
  fireEvent.click(targetContactOpt);

  fireEvent.click(popDialog.getByRole('checkbox', { name: labels.population.selectAllVisible }));
  const bulkInput = popDialog.getAllByPlaceholderText(labels.editParams.textPlaceholder)[0];
  fireEvent.change(bulkInput, { target: { value: 'Juan' } });
  fireEvent.click(popDialog.getByRole('button', { name: locale.common.save }));
  await waitFor(() => assert.equal(batchUpdate.mock.callCount(), 1));
  assert.equal(batchUpdate.mock.calls[0].arguments[2], 'vp-contact');
  assert.equal(batchUpdate.mock.calls[0].arguments[4], 'Juan');
  assert.deepEqual(batchUpdate.mock.calls[0].arguments[5], {
    applyToAll: true,
    excludedIds: [],
    search: undefined,
    incompleteOnly: undefined,
    missingRequiredParameter: 'contact',
    recordValues: undefined,
  });

  // Switching Step 2 parameter to País & Cliente consolidado reuses Redux without per-row fetches
  fireEvent.keyDown(paramToPopulate, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: /País/ }));
  await waitFor(() => assert.equal(getCountriesMock.mock.callCount(), 1));
  await waitFor(() => assert.equal(popDialog.getAllByRole('combobox', { name: 'country' }).every(el => !el.disabled), true));
  const rowCountryComboboxes = popDialog.getAllByRole('combobox', { name: 'country' });
  assert.equal(rowCountryComboboxes.length, 2);
  fireEvent.keyDown(rowCountryComboboxes[0], { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Costa Rica' }));
  await waitFor(() => assert.match(rowCountryComboboxes[0].textContent ?? '', /Costa Rica/));
  assert.equal(getCountriesMock.mock.callCount(), 1);
  state.countries = originalCountriesState;

  fireEvent.keyDown(paramToPopulate, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: /Cliente consolidado/ }));
  const consolidatedInputs = popDialog.getAllByPlaceholderText(labels.editParams.textPlaceholder);
  fireEvent.focus(consolidatedInputs[0]);
  await waitFor(() => assert.equal(getSuggestionsMock.mock.callCount(), 1));
  fireEvent.focus(consolidatedInputs[1]);
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(getSuggestionsMock.mock.callCount(), 1);
  popView.unmount();

  // 3. ManageUserCompaniesModal available section uses gap-3 spacing between search block and container
  t.mock.method(authorization, 'getUserMembershipOptions', async () => []);
  const manageView = render(
    React.createElement(ManageUserCompaniesModal, {
      user: { id: 'u-gap', name: 'Gap Test', email: 'gap@alfa.test', emailVerified: true },
      onClose() {},
      onChanged() {},
    })
  );
  const manageDialog = within(await screen.findByRole('dialog'));
  const availableHeading = await manageDialog.findByText(text.availableUserCompanies);
  assert.ok(availableHeading.closest('section')?.className.includes('gap-3'));
  manageView.unmount();
});

test('CreateCompanyUserModal matches Crear plantilla structure with preloaded roles and CreateCompanyRoleDialog saves only on changes', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'admin-user', companyIds: ['company-a'] },
    expiresAt: 'session-modal-ui',
    provider: 'local',
  };
  const roles = [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ];
  const fetchRoles = t.mock.method(authorization, 'getCompanyRoles', async () => roles);
  const fetchDelegable = t.mock.method(authorization, 'getDelegableCompanyPermissions', async () => [
    { resourceKey: 'report', actionKey: 'read' },
    { resourceKey: 'report', actionKey: 'run' },
  ]);
  const CreateCompanyUserModal = require('../src/components/appModals/CreateCompanyUserModal').default;
  const CreateCompanyRoleDialog = require('../src/components/appModals/CreateCompanyRoleDialog').default;

  const userModal = render(
    React.createElement(CreateCompanyUserModal, {
      companyId: 'company-a',
      title: text.createUser,
      preloadedRoles: roles,
      onClose() {},
      onCreated() {},
    })
  );
  const userDialog = within(await screen.findByRole('dialog'));
  assert.equal(fetchRoles.mock.callCount(), 0);
  assert.equal(userDialog.getByLabelText(text.name).getAttribute('placeholder'), text.userNamePlaceholder);
  assert.equal(userDialog.getByLabelText(text.email).getAttribute('placeholder'), text.userEmailPlaceholder);
  const createBtn = userDialog.getByRole('button', { name: locale.common.create });
  assert.equal(createBtn.querySelector('svg'), null);
  userModal.unmount();

  render(
    React.createElement(CreateCompanyRoleDialog, {
      companyId: 'company-a',
      companyName: 'Company A',
      role: {
        key: 'company-custom',
        name: 'Auditoría',
        hierarchyLevel: 1,
        permissions: [{ resourceKey: 'report', actionKey: 'read' }],
      },
      preloadedPermissions: [{ resourceKey: 'report', actionKey: 'read' }, { resourceKey: 'report', actionKey: 'run' }],
      preloadedPermissionsError: false,
      trigger: null,
      onClose() {},
      onSaved() {},
    })
  );
  const roleDialog = within(await screen.findByRole('dialog'));
  assert.equal(fetchDelegable.mock.callCount(), 0);
  const saveBtn = roleDialog.getByRole('button', { name: locale.common.save });
  assert.equal(saveBtn.disabled, true);
  fireEvent.change(roleDialog.getByLabelText(text.companyRoleName), { target: { value: 'Auditoría v2' } });
  assert.equal(saveBtn.disabled, false);
});

test('Phase 7 UI: frame-1 filters, Tipo filter, read-only Administrador, and ManageUserCompaniesModal empty states', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'p7-operator', name: 'P7 Operator', email: 'p7@alfa.test', companyIds: ['company-a'] },
    expiresAt: 'phase7-ui',
    provider: 'local',
  };

  // 1. Frame-1 filter chrome on Usuarios during hydration
  t.mock.method(authorization, 'getAccountCapabilities', () => new Promise(() => {}));
  t.mock.method(authorization, 'getCompanyPermissions', () => new Promise(() => {}));
  const usersView = render(React.createElement(Page));
  assert.ok(usersView.getByRole('searchbox', { name: text.searchMembersLabel }));
  assert.ok(usersView.getByRole('combobox', { name: text.filterByRole }));
  usersView.unmount();
  clearScopedCache();

  // 2. Roles y permisos: Tipo filter from frame 1, custom role metadata, read-only Administrador modal
  t.mock.restoreAll();
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true,
    canCreateCompany: true,
    canManageRoles: true,
    canManageUsers: true,
    canManageOtherCompanies: true,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [],
  }));
  t.mock.method(authorization, 'getAuthorizationPolicy', async () => ({
    revision: 1,
    roles: [{ key: 'admin', name: 'Administrador', hierarchyLevel: 4 }],
    catalog: [
      { resourceKey: 'organization', actions: ['create_company', 'manage_roles', 'manage_users', 'manage_other_companies'] },
      { resourceKey: 'report', actions: ['read'] },
    ],
    grants: [
      { roleKey: 'admin', resourceKey: 'organization', actionKey: 'create_company' },
      { roleKey: 'admin', resourceKey: 'organization', actionKey: 'manage_roles' },
      { roleKey: 'admin', resourceKey: 'organization', actionKey: 'manage_users' },
      { roleKey: 'admin', resourceKey: 'report', actionKey: 'read' },
    ],
    history: [],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4, memberCount: 1 },
    {
      key: 'company-custom',
      name: 'Auditor Custom',
      hierarchyLevel: 1,
      memberCount: 0,
      permissions: [{ resourceKey: 'report', actionKey: 'read' }],
    },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async () => []);
  t.mock.method(authorization, 'getDelegableCompanyPermissions', async () => [
    { resourceKey: 'report', actionKey: 'read' },
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);

  const matrixView = render(React.createElement(MatrixPage));
  assert.ok(matrixView.getByRole('combobox', { name: text.filterByScope }));
  await matrixView.findByText('Auditor Custom');
  assert.equal(matrixView.getAllByText(text.globalRoleMetadata).length, 2);
  fireEvent.click(matrixView.getByRole('button', { name: 'Administrador' }));
  const adminDialog = within(await screen.findByRole('dialog'));
  assert.equal(adminDialog.queryByRole('button', { name: locale.common.save }), null);
  assert.ok(
    adminDialog
      .getAllByRole('button', { name: locale.common.close })
      .some(button => button.textContent?.trim() === locale.common.close)
  );
  const orgPermCheckbox = adminDialog.getByRole('checkbox', {
    name: `Administrador: ${text.resources.organization} — ${text.actions.create_company}`,
  });
  assert.equal(orgPermCheckbox.checked, true);
  assert.equal(orgPermCheckbox.disabled, true);
  assert.ok(orgPermCheckbox.closest('.sm\\:col-span-2'), 'Compañía permissions card spans full width');
  matrixView.unmount();
  clearScopedCache();

  // 3. ManageUserCompaniesModal empty containers
  const ManageUserCompaniesModal = require('../src/components/appModals/ManageUserCompaniesModal').default;
  t.mock.method(authorization, 'getUserMembershipOptions', async () => []);
  render(React.createElement(ManageUserCompaniesModal, {
    user: { id: 'empty-user', name: 'Sin Empresas', email: 'empty@alfa.test', emailVerified: true },
    onClose() {},
    onChanged() {},
  }));
  const modal = within(await screen.findByRole('dialog'));
  assert.ok(await modal.findByText(text.noCompaniesLinkedYet));
  assert.ok(modal.getByText(text.noAvailableUserCompanies));
});

test('Phase 9: removing a member from Tab 1 refreshes Tab 2, retains them in Compañía, and allows re-adding from Desde compañía', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = {
    user: { id: 'operator', name: 'Admin User', email: 'admin@example.com', companyIds: ['company-a'] },
    expiresAt: 'phase9-remove-retain',
    provider: 'local',
  };
  let assignedToCompanyA = true;
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false,
    canCreateCompany: false,
    canManageRoles: false,
    canManageUsers: true,
    canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'assign' },
      { resource: 'company_membership', action: 'update' },
      { resource: 'company_membership', action: 'delete' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ]);
  t.mock.method(authorization, 'getCompanyAssignments', async () => [
    {
      userId: 'operator',
      companyId: 'company-a',
      roleKey: 'admin',
      name: 'Admin User',
      email: 'admin@example.com',
      emailVerified: true,
      memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
    },
    ...(assignedToCompanyA
      ? [{
          userId: 'retained-user',
          companyId: 'company-a',
          roleKey: 'analyst',
          name: 'Retained User',
          email: 'retained@example.com',
          emailVerified: true,
          memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'analyst' }],
        }]
      : []),
  ]);
  t.mock.method(authorization, 'getManagedUsersPage', async (_page, _limit, _signal, filters = {}) => {
    const excluded = filters.excludeCompanyId === 'company-a';
    const companyUsers = [
      {
        id: 'operator',
        name: 'Admin User',
        email: 'admin@example.com',
        emailVerified: true,
        memberships: [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'admin' }],
      },
      ...(!excluded || !assignedToCompanyA
        ? [{
            id: 'retained-user',
            name: 'Retained User',
            email: 'retained@example.com',
            emailVerified: true,
            memberships: assignedToCompanyA
              ? [{ companyId: 'company-a', companyName: 'Company A', roleKey: 'analyst' }]
              : [],
          }]
        : []),
    ];
    const data = excluded
      ? companyUsers.filter(u => u.id !== 'operator' && (!assignedToCompanyA || u.id !== 'retained-user'))
      : companyUsers;
    return { data, pagination: { page: 1, totalItems: data.length, totalPages: 1 } };
  });
  const remove = t.mock.method(authorization, 'removeCompanyAssignment', async () => {
    assignedToCompanyA = false;
  });
  const assign = t.mock.method(authorization, 'assignCompanyUsers', async () => {
    assignedToCompanyA = true;
    return [{ userId: 'retained-user', companyId: 'company-a', roleKey: 'analyst' }];
  });
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);
  t.mock.method(toast, 'success', () => undefined);

  render(React.createElement(Page));
  await screen.findByText('Retained User');

  // Remove from Tab 1 active empresa
  fireEvent.click(screen.getByRole('button', { name: `${text.removeAssignment}: Retained User` }));
  const confirm = within(await screen.findByRole('dialog'));
  fireEvent.click(confirm.getByRole('button', { name: text.removeAssignment }));
  await waitFor(() => assert.equal(remove.mock.callCount(), 1));
  await waitFor(() => assert.equal(screen.queryByText('Retained User'), null));

  // Verify user remains visible in Tab 2 Compañía
  fireEvent.click(screen.getByRole('tab', { name: text.systemAccountsTab }));
  assert.ok(await screen.findByText('Retained User'));

  // Switch back to Tab 1 and re-add from Más acciones -> Usuarios -> Agregar usuario a empresa -> Desde compañía
  fireEvent.click(screen.getByRole('tab', { name: text.companyMembersTab }));
  openMenuTrigger(screen.getByRole('button', { name: locale.common.moreActions }));
  fireEvent.click(await screen.findByText(text.addUserToCompany));
  fireEvent.click(await screen.findByRole('menuitem', { name: text.fromCompany }));

  const picker = within(await screen.findByRole('dialog'));
  const retainedRow = await picker.findByRole('row', { name: /Retained User/ });
  fireEvent.click(within(retainedRow).getByRole('checkbox'));
  fireEvent.click(picker.getByRole('button', { name: locale.common.add }));
  await waitFor(() => assert.equal(assign.mock.callCount(), 1));
  assert.ok(await screen.findByText('Retained User'));
});

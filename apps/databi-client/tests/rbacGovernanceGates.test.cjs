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

const dom = new JSDOM('<!doctype html><body></body>', {
  url: 'http://localhost',
  pretendToBeVisual: true,
});
for (const name of [
  'window', 'document', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'MutationObserver',
  'CustomEvent', 'Event', 'MouseEvent', 'HTMLInputElement', 'HTMLAnchorElement', 'DocumentFragment', 'ShadowRoot',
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
const { render, screen, within, fireEvent, cleanup, waitFor } = require('@testing-library/react');
const { Users } = require('lucide-react');

const state = {
  auth: {
    selectedCompanyId: null,
    session: {
      user: { id: 'operator', companyIds: [] },
      expiresAt: 'session-default',
      provider: 'local',
    },
  },
  dataSources: {
    items: [],
    loading: false,
  },
};

const storeHooks = require('../src/hooks/useStore');
storeHooks.useAppSelector = select => select({ ...state });
storeHooks.useAppDispatch = () => action => action;

const authorization = require('../src/api/authorizationService');
const companies = require('../src/api/companyService');
const reportServices = require('../src/api/reportServices');
const viewPreferences = require('../src/api/viewPreferenceService');
const { clearScopedCache } = require('../src/api/scopedCache');

const ConfigurationCenterPage = require('../src/app/(dashboard)/centro-de-ajustes/page.tsx').default;
const MatrixPage = require('../src/app/(dashboard)/centro-de-ajustes/roles-y-permisos/page.tsx').default;
const UsuariosPage = require('../src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx').default;
const ReportViewer = require('../src/components/reports/ReportViewer').default;
const { InlineParameterEditor } = require('../src/components/parameters/InlineParameterEditor');

const locale = require('../src/i18n').getLocaleTexts();
const text = locale.pages.authorizationAdmin;
const reportText = locale.pages.clientReports;

afterEach(cleanup);

test('A2: MatrixPage allows configuring company_settings on non-admin roles when delegablePermissions includes them', async t => {
  clearScopedCache();
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'owner', companyIds: ['company-a'] }, expiresAt: 'session-a2', provider: 'local' };
  const roles = [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'employee', name: 'Empleado', hierarchyLevel: 2 },
  ];
  const catalog = [{ resourceKey: 'company_settings', actions: ['read', 'update'] }];
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true, canCreateCompany: true, canManageRoles: true, canManageUsers: true, canManageOtherCompanies: true,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId, roleKey: 'admin', permissions: [{ resource: 'organization', action: 'manage_roles' }],
  }));
  t.mock.method(authorization, 'getAuthorizationPolicy', async () => ({
    revision: 1, roles, catalog, grants: [{ roleKey: 'admin', resourceKey: 'company_settings', actionKey: 'read' }], history: [],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => roles);
  t.mock.method(authorization, 'getCompanyAssignments', async () => []);
  t.mock.method(authorization, 'getDelegableCompanyPermissions', async () => [
    { resourceKey: 'company_settings', actionKey: 'read' },
    { resourceKey: 'company_settings', actionKey: 'update' },
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Company A' }]);

  const view = render(React.createElement(MatrixPage));
  const empCard = await view.findByRole('button', { name: 'Empleado' });
  fireEvent.click(within(empCard).getByRole('button', { name: text.editRolePermissionsFor('Empleado') }));
  const dialog = within(await screen.findByRole('dialog'));
  const readCheckbox = await dialog.findByRole('checkbox', {
    name: `Empleado: ${text.resources.company_settings} — ${text.actions.read}`,
  });
  assert.equal(readCheckbox.disabled, false);
});

test('A4: Usuarios renders pending invitation rows and revokes via revokeCompanyInvitation', async t => {
  clearScopedCache();
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'admin-1', companyIds: ['company-a'] }, expiresAt: 'session-a4', provider: 'local' };
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: true, canCreateCompany: true, canManageRoles: true, canManageUsers: true, canManageOtherCompanies: true,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'admin',
    permissions: [
      { resource: 'company_membership', action: 'read' },
      { resource: 'company_membership', action: 'update' },
      { resource: 'company_membership', action: 'delete' },
    ],
  }));
  t.mock.method(authorization, 'getCompanyRoles', async () => [
    { key: 'admin', name: 'Administrador', hierarchyLevel: 4 },
    { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
  ]);
  t.mock.method(companies, 'getCompanies', async ([id]) => [{ id, name: 'Empresa A' }]);
  t.mock.method(authorization, 'getCompanyAssignments', async companyId => [
    { userId: 'admin-1', companyId, roleKey: 'admin', name: 'Admin', email: 'admin@a.test', emailVerified: true },
    {
      userId: 'inv:inv-1',
      companyId,
      roleKey: 'analyst',
      name: 'Invitado',
      email: 'invitado@a.test',
      emailVerified: false,
      invitationStatus: 'pending',
      pendingInvitationId: 'inv-1',
    },
  ]);
  const revokeSpy = t.mock.method(authorization, 'revokeCompanyInvitation', async () => undefined);
  const removeSpy = t.mock.method(authorization, 'removeCompanyAssignment', async () => undefined);
  t.mock.method(toast, 'success', () => undefined);

  const view = render(React.createElement(UsuariosPage));
  await view.findByText('invitado@a.test');
  assert.equal(view.queryByRole('combobox', { name: `${text.changeRole}: Invitado` }), null);

  const revokeBtn = view.getByRole('button', { name: `${text.revokeInvitation}: Invitado` });
  fireEvent.click(revokeBtn);
  const confirmDialog = within(await screen.findByRole('dialog', { name: text.revokeInvitation }));
  fireEvent.click(confirmDialog.getByRole('button', { name: text.revokeInvitation }));

  await waitFor(() => assert.equal(revokeSpy.mock.calls.length, 1));
  assert.deepEqual(revokeSpy.mock.calls[0].arguments, ['inv-1', 'company-a']);
  assert.equal(removeSpy.mock.calls.length, 0);
});

test('VULN-10: ReportViewer routes Excel and PDF exports through server export-file and assembles multi-page /run responses', async t => {
  clearScopedCache();
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'reporter', companyIds: ['company-a'] }, expiresAt: 'session-v10', provider: 'local' };
  state.dataSources = {
    items: [{ id: 'source-1', name: 'Fuente 1', companyId: 'company-a', typeOfOrigin: 1, tables: [] }],
    loading: false,
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'report', action: 'read' },
      { resource: 'report', action: 'run' },
      { resource: 'report', action: 'export' },
    ],
  }));
  t.mock.method(reportServices, 'fetchReports', async () => ({
    reports: [{
      key: 'customer-list',
      name: 'Clientes',
      endpoint: '/reports/customer-list/run',
      filters: [],
      columns: [{ key: 'name', label: 'Cliente', type: 'string' }],
      parameters: [],
    }],
  }));
  t.mock.method(viewPreferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));

  const runPages = [];
  const runReport = async (_report, request) => {
    runPages.push(request.page ?? 1);
    return (request.page ?? 1) === 1
      ? {
          data: [{ name: 'Cliente Pagina 1' }],
          summary: null,
          pagination: { page: 1, pageSize: 1, totalItems: 2, totalPages: 2 },
        }
      : {
          data: [{ name: 'Cliente Pagina 2' }],
          summary: null,
          pagination: { page: 2, pageSize: 1, totalItems: 2, totalPages: 2 },
        };
  };

  const apiClient = require('../src/api/apiClient');
  const exportRequests = [];
  t.mock.method(apiClient, 'apiFetchBlob', async (url, init) => {
    exportRequests.push({ url, body: JSON.parse(init.body) });
    return new Blob(['file']);
  });
  t.mock.method(URL, 'createObjectURL', () => 'blob:http://localhost/export');
  t.mock.method(URL, 'revokeObjectURL', () => undefined);
  t.mock.method(HTMLAnchorElement.prototype, 'click', () => undefined);

  render(React.createElement(ReportViewer, {
    labels: reportText,
    reportAliases: {},
    commonLabels: {
      ...locale.common,
      boolTrue: locale.pages.dataViewer.boolTrue,
      boolFalse: locale.pages.dataViewer.boolFalse,
    },
    icon: Users,
    idPrefix: 'report-vuln10-test',
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport,
  }));

  await screen.findByText('Cliente Pagina 1');
  await screen.findByText('Cliente Pagina 2');
  assert.deepEqual(runPages, [1, 2]);

  fireEvent.click(screen.getByRole('button', { name: reportText.actionsMenu }));
  fireEvent.click(await screen.findByRole('menuitem', { name: reportText.export }));
  fireEvent.click(await screen.findByRole('menuitem', { name: reportText.downloadExcel }));
  await waitFor(() => assert.equal(exportRequests.length, 1));
  assert.equal(exportRequests[0].url, '/reports/customer-list/export-file');
  assert.equal(exportRequests[0].body.format, 'xlsx');

  fireEvent.click(screen.getByRole('button', { name: reportText.actionsMenu }));
  fireEvent.click(await screen.findByRole('menuitem', { name: reportText.export }));
  fireEvent.click(await screen.findByRole('menuitem', { name: reportText.downloadPdf }));
  await waitFor(() => assert.equal(exportRequests.length, 2));
  assert.equal(exportRequests[1].url, '/reports/customer-list/export-file');
  assert.equal(exportRequests[1].body.format, 'pdf');
});

test('A3 & VULN-06: InlineParameterEditor gates download with data_viewer:download and Excel upload with data_viewer:update', async t => {
  clearScopedCache();
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'param-user', companyIds: ['company-a'] }, expiresAt: 'session-p1', provider: 'local' };
  const permissionHook = require('../src/hooks/useCompanyPermissions');
  t.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId: 'company-a',
    userId: 'param-user',
    status: 'ready',
    roleKey: 'custom',
    permissions: [
      { resource: 'virtual_parameter', action: 'read' },
      { resource: 'virtual_parameter', action: 'update' },
      { resource: 'data_viewer', action: 'read' },
    ],
    error: null,
    hasPermission: (resource, action) =>
      (resource === 'virtual_parameter' && (action === 'read' || action === 'update')) ||
      (resource === 'data_viewer' && action === 'read'),
  }));
  const param = {
    id: 'vp-1',
    externalDbId: 'db-1',
    tableName: 'Customer',
    name: 'segment',
    parameterType: 'text',
    populationMethod: 'excel',
    syncMethod: 'empty',
    status: 'active',
  };
  const view = render(React.createElement(InlineParameterEditor, { parameter: param }));
  const downloadBtn = view.getByRole('button', { name: locale.pages.parameters.modal.ui.downloadExcelButton });
  const uploadBtn = view.getByRole('button', { name: locale.pages.parameters.modal.ui.uploadExcelButton });
  assert.equal(downloadBtn.disabled, true);
  assert.equal(uploadBtn.disabled, true);
});

test('ConfigurationCenter shows dataSources card when actor holds data_source:read', async t => {
  clearScopedCache();
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'ds-reader', companyIds: ['company-a'] }, expiresAt: 'session-dsr', provider: 'local' };
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({
    isOrganizationOwner: false, canCreateCompany: false, canManageRoles: false, canManageUsers: false, canManageOtherCompanies: false,
  }));
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    roleKey: 'custom',
    permissions: [{ resource: 'data_source', action: 'read' }],
  }));
  render(React.createElement(ConfigurationCenterPage));
  assert.ok(await screen.findByRole('link', { name: /fuentes de datos/i }));
});

test('Report execution perf: pageSize 200, parallel ordered continuation without comparison, deferred snapshots, and scoped cache reuse', async t => {
  clearScopedCache();
  const reportDataObserver = require('../src/api/reportDataObserver');
  reportDataObserver.clearReportDataRevisions();
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'perf-user', companyIds: ['company-a'] }, expiresAt: 'session-perf', provider: 'local' };
  state.dataSources = {
    items: [{ id: 'source-1', name: 'Fuente 1', companyId: 'company-a', typeOfOrigin: 1, tables: [] }],
    loading: false,
  };
  t.mock.method(authorization, 'getCompanyPermissions', async companyId => ({
    companyId,
    permissions: [
      { resource: 'report', action: 'read' },
      { resource: 'report', action: 'run' },
      { resource: 'report_file', action: 'read' },
    ],
  }));
  t.mock.method(reportServices, 'fetchReports', async () => ({
    reports: [{
      key: 'customer-list',
      name: 'Clientes',
      endpoint: '/reports/customer-list/run',
      filters: [],
      columns: [{ key: 'name', label: 'Cliente', type: 'string' }],
      parameters: [],
    }],
  }));
  t.mock.method(viewPreferences, 'getViewPreference', async () => ({ hiddenColumnKeys: [] }));
  const snapshotSpy = t.mock.method(reportServices, 'fetchReportSnapshots', async () => []);

  const requests = [];
  const runReport = async (_report, request) => {
    requests.push(request);
    const page = request.page ?? 1;
    if (page === 1) {
      return {
        data: [{ name: 'Fila 1' }],
        summary: null,
        pagination: { page: 1, pageSize: request.pageSize ?? 200, totalItems: 4, totalPages: 4 },
      };
    }
    // Resolve page 4 before page 2 to verify deterministic slot ordering.
    await new Promise(resolve => setTimeout(resolve, page === 4 ? 1 : (5 - page) * 10));
    return {
      data: [{ name: `Fila ${page}` }],
      summary: null,
      pagination: { page, pageSize: request.pageSize ?? 200, totalItems: 4, totalPages: 4 },
    };
  };

  const first = render(React.createElement(ReportViewer, {
    labels: reportText,
    reportAliases: {},
    commonLabels: {
      ...locale.common,
      boolTrue: locale.pages.dataViewer.boolTrue,
      boolFalse: locale.pages.dataViewer.boolFalse,
    },
    icon: Users,
    idPrefix: 'report-perf-test',
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport,
  }));

  await screen.findByText('Fila 4');
  assert.equal(requests.length, 4);
  assert.equal(requests[0].pageSize, 200);
  for (const continuation of requests.slice(1)) {
    assert.equal(continuation.comparison, undefined);
    assert.equal(continuation.pageSize, 200);
  }
  assert.equal(snapshotSpy.mock.calls.length, 0);
  const bodyRows = first.container.querySelectorAll('tbody tr');
  const renderedNames = Array.from(bodyRows).map(row => row.textContent?.trim());
  assert.deepEqual(renderedNames.slice(0, 4), ['Fila 1', 'Fila 2', 'Fila 3', 'Fila 4']);

  // Revisiting with identical scope serves instantaneously from bounded report-result cache.
  first.unmount();
  render(React.createElement(ReportViewer, {
    labels: reportText,
    reportAliases: {},
    commonLabels: {
      ...locale.common,
      boolTrue: locale.pages.dataViewer.boolTrue,
      boolFalse: locale.pages.dataViewer.boolFalse,
    },
    icon: Users,
    idPrefix: 'report-perf-test',
    createValidator: () => ({ validate: () => ({ success: true, fieldErrors: {} }) }),
    runReport,
  }));
  await screen.findByText('Fila 4');
  assert.equal(requests.length, 4);
});

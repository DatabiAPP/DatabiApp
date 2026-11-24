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
const { render, screen, within, fireEvent, cleanup, waitFor, act } = require('@testing-library/react');
const state = {
  auth: { selectedCompanyId: null, session: { user: { id: 'operator', companyIds: [] } } },
};
require('../src/hooks/useStore').useAppSelector = select => select(state);
const authorization = require('../src/api/authorizationService');
const companies = require('../src/api/companyService');
const Page = require('../src/app/(dashboard)/centro-de-ajustes/gestion-de-usuarios/page.tsx').default;
const RolesPage = require('../src/app/(dashboard)/centro-de-ajustes/roles-de-usuario/page.tsx').default;
const MatrixPage = require('../src/app/(dashboard)/centro-de-ajustes/matriz-de-permisos/page.tsx').default;
const ReportTemplatesList = require('../src/components/reports/ReportTemplatesList').default;
const ReportFilesList = require('../src/components/reports/ReportFilesList').default;
const ReportViewer = require('../src/components/reports/ReportViewer').default;
const reportServices = require('../src/api/reportServices');
const viewPreferences = require('../src/api/viewPreferenceService');
const { Users } = require('lucide-react');
const text = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
const reportText = require('../src/i18n').getLocaleTexts().pages.clientReports;
const locale = require('../src/i18n').getLocaleTexts();

afterEach(() => {
  cleanup();
  state.auth.selectedCompanyId = null;
  state.auth.session = { user: { id: 'operator', companyIds: [] } };
  delete state.dataSources;
});
after(() => dom.window.close());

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
  assert.equal(initialRole.value, 'employee');
  assert.equal(Array.from(initialRole.options).some(option => option.value === 'admin'), false);
  fireEvent.change(initialRole, { target: { value: 'analyst' } });

  state.auth.selectedCompanyId = 'company-a';
  page.rerender(React.createElement(Page));
  fireEvent.change(dialog.getByLabelText(text.name), { target: { value: 'New User' } });
  fireEvent.change(dialog.getByLabelText(text.email), { target: { value: 'new@example.com' } });
  fireEvent.click(dialog.getByRole('button', { name: text.createUser }));
  await waitFor(() => assert.deepEqual(create.mock.calls.map(call => call.arguments[0]), [{
    companyId: 'company-b', name: 'New User', email: 'new@example.com',
    roleKey: 'analyst',
  }]));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null));

  fireEvent.click(screen.getByRole('button', { name: text.createUser }));
  assert.ok(await within(await screen.findByRole('dialog')).findByText('Company A'));
});

test('the user table refreshes after linking and unlinking companies from the same modal', async t => {
  const user = { id: 'target', name: 'Target User', email: 'target@example.com', emailVerified: true };
  const readonly = { companyId: 'company-a', companyName: 'Company A', roleKey: 'employee',
    canAdd: false, canRemove: false, protectedLastAdmin: false };
  const editable = { companyId: 'company-b', companyName: 'Company B', protectedLastAdmin: false };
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
  const page = render(React.createElement(Page));
  assert.ok(await within(page.container).findByText('Company A'));
  const manageButton = screen.getByRole('button', { name: `${text.manageUserCompanies}: ${user.name}` });
  assert.ok(within(manageButton).getByText(text.manageUserCompanies));
  fireEvent.click(manageButton);
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok(await dialog.findByText(text.membershipReadOnly));
  fireEvent.click(dialog.getByRole('button', { name: text.addCompanyAccess }));
  await dialog.findByText(text.companyAccessAdded('Company B'));
  assert.deepEqual(add.mock.calls[0].arguments[0], {
    companyId: 'company-b', userIds: ['target'], roleKey: 'employee',
  });
  assert.ok(await within(page.container).findByText('Company B'));

  fireEvent.click(await dialog.findByRole('button', { name: text.removeCompanyAccess }));
  assert.equal(remove.mock.callCount(), 0);
  const confirm = dialog.getAllByRole('button', { name: text.removeCompanyAccess })
    .find(button => !button.disabled);
  fireEvent.click(confirm);
  await dialog.findByText(text.companyAccessRemoved('Company B'));
  assert.deepEqual(remove.mock.calls[0].arguments, ['company-b', 'target']);
  await waitFor(() => assert.equal(within(page.container).queryByText('Company B'), null));
  assert.ok(within(page.container).getByText('Company A'));
});

test('the roles heading and members follow the active company', async t => {
  state.auth.selectedCompanyId = 'company-a';
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: [] }));
  t.mock.method(authorization, 'getCompanyPermissions', async () => ({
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
  t.mock.method(authorization, 'getCompanyPermissions', async () => ({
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
  assert.equal(within(peerRow).queryByRole('button', { name: new RegExp(text.changeRole) }), null);
  fireEvent.click(within(employeeRow).getByRole('button', { name: new RegExp(text.changeRole) }));
  const dialog = within(await screen.findByRole('dialog'));
  const select = dialog.getByLabelText(text.selectRole);
  assert.deepEqual(Array.from(select.options).map(option => option.value), ['', 'analyst']);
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
  t.mock.method(authorization, 'getCompanyPermissions', async () => ({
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
  t.mock.method(authorization, 'getCompanyPermissions', async () => ({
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
  assert.ok(await screen.findByText(roleText.companyMemberAccessRemoved('Existing Member', 'Company A')));
  assert.equal(screen.queryByText('Existing Member'), null);
});

test('permission matrix paginates roles and shows paginated grant diffs in history', async t => {
  const matrixText = require('../src/i18n').getLocaleTexts().pages.authorizationAdmin;
  const locale = require('../src/i18n').getLocaleTexts();
  const roleRead = { roleKey: 'admin', resourceKey: 'report', actionKey: 'read' };
  const entrepreneurRead = { roleKey: 'client', resourceKey: 'report', actionKey: 'read' };
  const entrepreneurRun = { roleKey: 'client', resourceKey: 'report', actionKey: 'run' };
  const history = [
    { revision: 8, grants: [roleRead, entrepreneurRead, entrepreneurRun], actorId: 'user-id', createdAt: '2026-11-23T12:00:00.000Z' },
    { revision: 7, grants: [roleRead, entrepreneurRead], actorId: 'system:change', createdAt: '2026-11-22T12:00:00.000Z' },
    { revision: 6, grants: [roleRead], actorId: 'user-id', createdAt: '2026-11-21T12:00:00.000Z' },
    { revision: 5, grants: [roleRead], actorId: 'user-id', createdAt: '2026-11-20T12:00:00.000Z' },
    { revision: 4, grants: [roleRead], actorId: 'user-id', createdAt: '2026-11-19T12:00:00.000Z' },
    { revision: 3, grants: [], actorId: 'system', createdAt: '2026-11-18T12:00:00.000Z' },
  ];
  t.mock.method(authorization, 'getPlatformCapabilities', async () => ({ capabilities: ['policy:manage'] }));
  t.mock.method(authorization, 'getAuthorizationPolicy', async () => ({
    revision: 8,
    roles: [
      { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
      { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
      { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
    ],
    catalog: [
      { resourceKey: 'report', actions: ['read', 'run'] },
      { resourceKey: 'report_template', actions: ['create'] },
    ],
    grants: history[0].grants,
    history,
  }));
  const restorePolicy = t.mock.method(authorization, 'restoreAuthorizationPolicy', async () => ({
    revision: 9,
    roles: [
      { key: 'admin', name: 'Admin', hierarchyLevel: 4 },
      { key: 'client', name: 'Empresario', hierarchyLevel: 3 },
      { key: 'analyst', name: 'Analista', hierarchyLevel: 1 },
    ],
    catalog: [
      { resourceKey: 'report', actions: ['read', 'run'] },
      { resourceKey: 'report_template', actions: ['create'] },
    ],
    grants: history[5].grants,
    history: [
      { ...history[0], revision: 9, createdAt: '2026-11-23T13:00:00.000Z' },
      ...history,
    ],
  }));

  render(React.createElement(MatrixPage));
  assert.ok(await screen.findByRole('heading', { name: matrixText.rolePageTitle('Admin') }));
  fireEvent.click(screen.getByRole('link', { name: locale.common.next }));
  assert.ok(await screen.findByRole('heading', { name: matrixText.rolePageTitle('Empresario') }));
  fireEvent.click(screen.getByRole('link', { name: locale.common.next }));
  assert.ok(await screen.findByRole('heading', { name: matrixText.rolePageTitle('Analista') }));
  const analystTemplateGrant = screen.getByRole('checkbox', {
    name: `Analista: ${matrixText.resources.report_template} — ${matrixText.actions.create}`,
  });
  assert.equal(analystTemplateGrant.disabled, false);
  fireEvent.click(analystTemplateGrant);
  assert.equal(analystTemplateGrant.checked, true);
  fireEvent.click(analystTemplateGrant);
  assert.equal(analystTemplateGrant.checked, false);

  fireEvent.click(screen.getByRole('button', { name: matrixText.openRevisionHistory }));
  const dialog = within(await screen.findByRole('dialog'));
  assert.ok(dialog.getByText('Empresario · Reportes · Ejecutar'));
  assert.ok(dialog.getAllByText(matrixText.historyAdded).length > 0);
  assert.equal(dialog.getAllByRole('article').length, 5);
  fireEvent.click(dialog.getByRole('link', { name: locale.common.next }));
  await waitFor(() => assert.equal(dialog.getAllByRole('article').length, 1));
  assert.ok(dialog.getByText(matrixText.revisionLabel(3)));
  fireEvent.click(dialog.getByRole('button', { name: matrixText.restoreRevision }));
  const confirmation = within(await screen.findByRole('dialog', { name: matrixText.confirmRestoreTitle }));
  assert.ok(confirmation.getByRole('heading', { name: matrixText.confirmRestoreTitle }));
  fireEvent.click(confirmation.getByRole('button', { name: matrixText.restoreRevision }));
  await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
  await waitFor(() => assert.equal(screen.queryByRole('dialog'), null), { timeout: 3000 });
  assert.deepEqual(restorePolicy.mock.calls[0].arguments, [3, 8]);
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
    snapshots: [{
      id: 'snapshot-1',
      companyId: 'company-a',
      reportKey: 'customer-list',
      externalDbId: 'source-1',
      reportName: 'Clientes',
      format: 'xlsx',
      fileName: 'clientes.xlsx',
      status: 'completed',
      createdAt: '2026-11-24T00:00:00.000Z',
    }],
    loading: false,
    labels: reportFilesLabels,
    canDownload: false,
    canDelete: false,
    onDownload: () => {},
    onDelete: () => {},
  }));

  assert.equal(screen.getByRole('button', { name: `${reportText.reportFileDownload}: Clientes` }).disabled, true);
  assert.equal(screen.getByRole('button', { name: `${reportText.reportFileDelete}: Clientes` }).disabled, true);
});

test('report export, template creation and saved report creation are disabled without grants', async t => {
  state.auth.selectedCompanyId = 'company-a';
  state.auth.session = { user: { id: 'analyst', companyIds: ['company-a'] } };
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
      filters: [],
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
  const sourceTrigger = screen.getByRole('combobox', { name: reportText.selectSource });
  fireEvent.click(sourceTrigger);
  fireEvent.keyDown(sourceTrigger, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Fuente de prueba' }));
  await waitFor(() => assert.equal(reportServices.fetchReports.mock.calls.length, 1));

  const reportTrigger = screen.getByRole('combobox', { name: reportText.selectReport });
  await waitFor(() => assert.equal(reportTrigger.disabled, false));
  fireEvent.click(reportTrigger);
  fireEvent.keyDown(reportTrigger, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: 'Clientes' }));
  await waitFor(() => assert.equal(runReportMock.mock.calls.length, 1));

  fireEvent.click(screen.getByRole('button', { name: reportText.actionsMenu }));
  assert.equal(
    screen.getByRole('menuitem', { name: reportText.saveAs }).getAttribute('aria-disabled'),
    'true'
  );
  assert.equal(
    screen.getByRole('menuitem', { name: reportText.printReport }).getAttribute('aria-disabled'),
    'true'
  );
  assert.equal(
    screen.getByRole('menuitem', { name: reportText.createTemplateFromCurrent })
      .getAttribute('aria-disabled'),
    'true'
  );
});

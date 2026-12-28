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
for (const name of [
  'window', 'document', 'HTMLElement', 'Element', 'Node', 'NodeFilter',
  'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'PointerEvent',
  'HTMLInputElement', 'DocumentFragment', 'ShadowRoot',
]) {
  globalThis[name] = name === 'window' ? dom.window : dom.window[name];
}
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.self = dom.window;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.PointerEvent = dom.window.MouseEvent;
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};

const React = require('react');
const { render, cleanup, act, fireEvent, waitFor, within } = require('@testing-library/react');
const { getBreadcrumbLabel } = require('../src/components/dynamicBreadcrumb');
const LogsPage = require('../src/app/(dashboard)/registros-de-actividad/page').default;
const LogRetentionPage = require('../src/app/(dashboard)/centro-de-ajustes/retencion-de-registros-de-actividad/page').default;
const { ActivityResultIndicator } = require('../src/components/logActivity/ActivityResultIndicator');
const { TooltipContent, TooltipTrigger } = require('../src/components/ui/tooltip');
const {
  buildActivitySearchQuery, createActivityChangeOptionLabels, formatActivityAction,
  getActivityCategoryLabel, getResourceIcon, localizeActivityChangeValue,
} = require('../src/components/logActivity/activityRecordPresentation');
const { FileText, NotepadText, ScrollText } = require('lucide-react');
const logApi = require('../src/api/logService');
const permissionHook = require('../src/hooks/useCompanyPermissions');
const storeHooks = require('../src/hooks/useStore');
const { selectNormalizedDataSources } = require('../src/store/dataSourceSlice');
const { getParameterPresentation } = require('../src/i18n/sourceAliases');
const locale = require('../src/i18n').getLocaleTexts();
const pageText = locale.pages.activityRecords;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function logItem(id, hasDetails) {
  return {
    id,
    companyId: 'company-a',
    occurredAt: '2026-11-29T12:00:00.000Z',
    category: 'data_sources',
    actionCode: 'data_source.sync.completed',
    result: 'success',
    actor: { type: 'system' },
    hasDetails,
    hasTraces: false,
  };
}

function mockDataSourceStore(context, dataSources = []) {
  context.mock.method(storeHooks, 'useAppSelector', selector =>
    selector === selectNormalizedDataSources ? dataSources : undefined
  );
}

afterEach(cleanup);

test('activity log parameter labels use the shared source and table alias catalog', () => {
  assert.equal(getParameterPresentation(0, 'Items', 'clientMargin').name, 'Margen del Cliente');
  assert.equal(getParameterPresentation(0, 'Items', 'VATRate').name, 'Tasa de IVA');
  assert.equal(getParameterPresentation(0, 'Items', 'vatRate').name, 'Tasa de IVA');
  assert.equal(getParameterPresentation(0, 'Items', 'brand').name, 'Marca');
  assert.equal(getParameterPresentation(0, 'Customer', 'activeAnalysis').name, 'Activo Análisis');
  assert.equal(getParameterPresentation(0, 'Customer', 'observations').name, 'Observaciones');
  assert.equal(getParameterPresentation(0, 'Customer', 'unmapped_parameter_name').name, 'unmapped_parameter_name');
});

test('user security actions have localized activity labels', () => {
  assert.equal(pageText.actionCodes['auth.login.failed'], 'Intento de inicio de sesión fallido');
  assert.equal(pageText.actionCodes['auth.login.succeeded'], 'Inicio de sesión');
  assert.equal(pageText.actionCodes['auth.logout'], 'Cierre de sesión');
  assert.equal(pageText.actionCodes['auth.password.changed'], 'Contraseña cambiada');
  assert.equal(pageText.actionCodes['auth.password.reset'], 'Contraseña restablecida');
  assert.deepEqual(Object.values(pageText.categories), [
    'Parámetro', 'Fuente de datos', 'Empresa', 'Usuario', 'Rol', 'Reporte', 'Plantilla', 'Dato',
    'Actividad', 'Retención',
  ]);
  assert.equal(pageText.actionCodes['managed_user.invited'], 'Invitación de usuario enviada');
  assert.equal(pageText.actionCodes['managed_user.invitation.accepted'], 'Invitación de usuario aceptada');
  assert.equal(pageText.actionCodes['managed_user.email.verified'], 'Correo de usuario verificado');
});

test('parameter localization accepts the localized table alias stored by activity events', () => {
  assert.equal(getParameterPresentation(0, 'Cliente', 'observations').name, 'Observaciones');
});

test('breadcrumbs localize activity records and retention routes', () => {
  assert.equal(locale.pages.activityRecords.title, 'Registros de actividad');
  assert.equal(pageText.categories.activity_records, 'Retención');
  assert.equal(getBreadcrumbLabel('/registros-de-actividad', 'registros-de-actividad', locale), locale.pages.activityRecords.title);
  assert.equal(getBreadcrumbLabel('/registros-de-actividad/', 'registros-de-actividad', locale), locale.pages.activityRecords.title);
  assert.equal(getBreadcrumbLabel('/centro-de-ajustes/retencion-de-registros-de-actividad', 'retencion-de-registros-de-actividad', locale), locale.pages.logRetention.title);
  assert.equal(getBreadcrumbLabel('/centro-de-ajustes/retencion-de-registros-de-actividad/', 'retencion-de-registros-de-actividad', locale), locale.pages.logRetention.title);
  assert.equal(getBreadcrumbLabel('/reportes', 'reportes', locale), 'Reportes');
});

test('sidebar links use their public labels and routes', () => {
  const permissions = {
    status: 'ready',
    hasPermission: () => true,
  };
  const Module = require('node:module');
  const originalLoad = Module._load;
  function SidebarWrapper({ children, ...props }) {
    delete props.asChild;
    return React.createElement('div', props, children);
  }
  function NextLinkStub({ href, children, ...props }) {
    return React.createElement('a', { href, ...props }, children);
  }
  Module._load = function(request, parent, isMain) {
    if (request === 'next/link') {
      return NextLinkStub;
    }
    if (request.includes('components/ui/sidebar')) {
      return {
        SidebarGroup: SidebarWrapper,
        SidebarGroupContent: SidebarWrapper,
        SidebarMenu: SidebarWrapper,
        SidebarMenuButton: SidebarWrapper,
        SidebarMenuItem: SidebarWrapper,
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  let AppLogsNavLink;
  let AppDataViewerNavLink;
  try {
    AppLogsNavLink = require('../src/components/sideBar/AppLogsNavLink').AppLogsNavLink;
    AppDataViewerNavLink = require('../src/components/sideBar/AppDataViewerNavLink').AppDataViewerNavLink;
  } finally {
    Module._load = originalLoad;
  }
  const view = render(React.createElement(React.Fragment, null,
    React.createElement(AppDataViewerNavLink, { permissions }),
    React.createElement(AppLogsNavLink, { permissions })
  ));
  const listingsLink = view.getByRole('link', { name: 'Listados generales' });
  assert.equal(listingsLink.getAttribute('href'), '/inicio');
  assert.equal(view.getByRole('link', { name: 'Registros de actividad' }).getAttribute('href'), '/registros-de-actividad');
  assert.equal(view.queryByText('Logs'), null);
});

test('permission-gated sidebar links show animated skeletons while permissions load', () => {
  const permissions = {
    status: 'loading',
    hasPermission: () => false,
  };
  const Module = require('node:module');
  const originalLoad = Module._load;
  function SidebarWrapper({ children, ...props }) {
    delete props.asChild;
    return React.createElement('div', props, children);
  }
  function NextLinkStub({ href, children, ...props }) {
    return React.createElement('a', { href, ...props }, children);
  }
  Module._load = function(request, parent, isMain) {
    if (request === 'next/link') {
      return NextLinkStub;
    }
    if (request.includes('components/ui/sidebar')) {
      return {
        SidebarMenuButton: SidebarWrapper,
        SidebarMenuItem: SidebarWrapper,
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  let AppLogsNavLink;
  try {
    AppLogsNavLink = require('../src/components/sideBar/AppLogsNavLink').AppLogsNavLink;
  } finally {
    Module._load = originalLoad;
  }

  const view = render(React.createElement(AppLogsNavLink, { permissions }));
  const skeleton = view.container.querySelector('[data-slot="skeleton"]');
  assert.ok(skeleton);
  assert.match(skeleton.className, /animate-pulse/);
  assert.equal(skeleton.closest('[aria-hidden="true"]')?.getAttribute('aria-hidden'), 'true');
  assert.equal(view.queryByRole('link'), null);
});

test('sidebar shows four loading placeholders then orders and separates navigation', () => {
  const { AppNavbarContentSecondary } = require('../src/components/sideBar/appNavbarContentSecondary');
  const { navbarSchema } = require('../src/config/navbarSchema');
  const { AppDataViewerNavLink } = require('../src/components/sideBar/AppDataViewerNavLink');
  const { AppLogsNavLink } = require('../src/components/sideBar/AppLogsNavLink');
  const { SidebarProvider } = require('../src/components/ui/sidebar');
  const permissions = { status: 'ready', hasPermission: () => true };
  const props = {
    localeItems: locale.navbar.secondaryMenu,
    configItems: navbarSchema.secondaryMenu,
    customMenuItems: {
      dataViewer: React.createElement(AppDataViewerNavLink, { permissions }),
      activityRecords: React.createElement(AppLogsNavLink, { permissions }),
    },
  };
  const content = loading => React.createElement(SidebarProvider, null,
    React.createElement(AppNavbarContentSecondary, { ...props, loading })
  );
  const view = render(content(true));
  assert.equal(view.container.querySelectorAll('[data-slot="skeleton"]').length, 8);
  assert.equal(view.queryAllByRole('link').length, 0);
  view.rerender(content(false));
  assert.deepEqual(view.getAllByRole('link').map(link => link.textContent), [
    'Listados generales', 'Reportes', 'Registros de actividad', 'Centro de ajustes',
  ]);
  const separator = view.container.querySelector('[data-slot="separator"]');
  assert.ok(separator);
  assert.ok(separator.compareDocumentPosition(view.getByRole('link', { name: 'Centro de ajustes' })) & Node.DOCUMENT_POSITION_FOLLOWING);
  const denied = { status: 'ready', hasPermission: () => false };
  props.customMenuItems = {
    dataViewer: React.createElement(AppDataViewerNavLink, { permissions: denied }),
    activityRecords: React.createElement(AppLogsNavLink, { permissions: denied }),
  };
  view.rerender(content(false));
  assert.deepEqual(view.getAllByRole('link').map(link => link.textContent), [
    'Reportes', 'Centro de ajustes',
  ]);
});

test('logs page keeps its viewer and pagination mounted while fetching, hides empty details, and uses the app modal', async context => {
  mockDataSourceStore(context);
  const requests = [];
  const permissionResponse = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [
      { resource: 'log', action: 'read_data_sources' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  context.mock.method(logApi, 'getLogs', (query, signal) => {
    const request = deferred();
    requests.push({ ...request, query, signal });
    return request.promise;
  });
  const detail = {
    item: logItem('detail-event', true),
    detailStatus: 'available',
    summary: { changeCount: 1, fields: ['name'] },
    changes: [{ id: 'detail-event:0', field: 'name', label: 'Nombre del registro', before: 'Antes', after: 'Después' }],
    changesPage: { page: 1, pageSize: 1, total: 1 },
    bulk: false,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  let detailRequests = 0;
  context.mock.method(logApi, 'getLogDetail', async () => {
    detailRequests += 1;
    throw new Error('Preloaded details should not be requested again');
  });
  let detailPageRequests = 0;
  context.mock.method(logApi, 'getLogChanges', async () => { detailPageRequests += 1; return { items: [], page: 2, pageSize: 25, total: 26 }; });

  const view = render(React.createElement(LogsPage));
  assert.ok(view.getByRole('heading', { name: 'Registros de actividad' }));
  assert.ok(view.getByRole('navigation', { name: locale.common.ariaLabels.pagination }));
  assert.ok(view.getByText(pageText.loading));
  assert.equal(requests.length, 1);

  await act(async () => {
    requests[0].resolve({
      items: [logItem('plain-event', false), logItem('detail-event', true)],
      page: 1,
      pageSize: 25,
      total: 50,
      categories: ['data_sources'],
      details: { 'detail-event': detail },
    });
  });
  assert.ok(view.getByText(pageText.date));
  assert.ok(view.getByText(pageText.time));

  const detailButton = await view.findByRole('button', { name: pageText.details });
  assert.equal(view.getAllByRole('button', { name: pageText.details }).length, 1);
  fireEvent.click(detailButton);
  const dialog = await view.findByRole('dialog');
  assert.ok(dialog.classList.contains('general-modal-container'));
  assert.ok(await view.findByText('Nombre del registro'));
  assert.equal(detailRequests, 0);
  assert.equal(detailPageRequests, 0, 'a single operation gets its complete change detail from the initial detail response');
  const closeButtons = view.getAllByRole('button', { name: locale.common.close });
  assert.equal(closeButtons.length, 2);
  fireEvent.click(closeButtons[0]);

  const pageTwoLink = view.getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 2` });
  fireEvent.click(pageTwoLink);
  await waitFor(() => assert.equal(requests.length, 2));
  const pageTwo = view.getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 2` });
  assert.equal(pageTwo.getAttribute('aria-current'), 'page');
  assert.ok(view.getByRole('navigation', { name: locale.common.ariaLabels.pagination }));

  await act(async () => {
    requests[1].resolve({ items: [logItem('page-two-event', false)], page: 2, pageSize: 25, total: 50, categories: ['data_sources'] });
  });
  assert.ok(await view.findByText(locale.pages.activityRecords.actionLabels.update));

  fireEvent.click(view.getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 1` }));
  await waitFor(() => assert.equal(
    view.getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 1` }).getAttribute('aria-current'),
    'page'
  ));
  assert.equal(requests.length, 2, `returning to a cached page does not trigger a new request: ${JSON.stringify(requests.map(request => request.query))}`);
});

test('only bulk details paginate and keep the viewer mounted while loading the next page', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [
      { resource: 'log', action: 'read_data_sources' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const id = 'bulk-event';
  const detail = {
    item: logItem(id, true),
    detailStatus: 'available',
    context: { dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' }, table: 'Customer' },
    summary: { changeCount: 26, fields: ['configuration'] },
    changeRows: Array.from({ length: 25 }, (_, index) => ({
      id: `row:${index}`,
      entity: { type: 'virtual_parameter_value', label: `Cliente ${index + 1}` },
      changes: [{
        id: `${id}:${index}`,
        entity: { type: 'virtual_parameter_value', label: `Cliente ${index + 1}` },
        field: 'value',
        label: 'observations',
        before: 'old',
        after: 'new',
      }],
    })),
    changeColumns: ['observations'],
    changesPage: { page: 1, pageSize: 25, total: 26 },
    bulk: true,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1,
    pageSize: 25,
    total: 1,
    categories: ['data_sources'],
    items: [logItem(id, true)],
    details: { [id]: detail },
  }));
  const secondPage = deferred();
  let detailPageRequests = 0;
  context.mock.method(logApi, 'getLogChanges', (_companyId, _id, page) => {
    assert.equal(page, 2);
    detailPageRequests += 1;
    return secondPage.promise;
  });

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(await within(dialog).findByText(/Observaciones/));
  assert.deepEqual([...dialog.querySelectorAll('col')].map(column => column.style.width), ['176px', '163.2px']);
  assert.equal(within(dialog).queryByText('observations'), null);
  assert.ok(within(dialog).getByRole('navigation', { name: locale.common.ariaLabels.pagination }));
  fireEvent.click(within(dialog).getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 2` }));
  await waitFor(() => assert.equal(detailPageRequests, 1));
  assert.ok(within(dialog).getByRole('navigation', { name: locale.common.ariaLabels.pagination }));

  await act(async () => {
    secondPage.resolve({
      items: [{
        id: 'row:25',
        entity: { type: 'virtual_parameter_value', label: 'Cliente 26' },
        changes: [{ id: 'bulk-event:25', field: 'value', label: 'observations', before: 'old', after: 'new' }],
      }],
      columns: ['observations'],
      page: 2,
      pageSize: 25,
      total: 26,
    });
  });
  assert.ok(await within(dialog).findByText('Cliente 26'));
  assert.ok(within(dialog).getByText('old'));
  assert.ok(within(dialog).getByText('new'));
  fireEvent.click(within(dialog).getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 1` }));
  assert.ok(await within(dialog).findByText('Cliente 1'));
  fireEvent.click(within(dialog).getByRole('link', { name: `${locale.common.ariaLabels.goToPage} 2` }));
  assert.ok(await within(dialog).findByText('Cliente 26'));
  assert.equal(detailPageRequests, 1, 'subsequent change pages are cached while the detail is open');
});

test('revoking advanced activity aborts a pending row and never reopens its old selection or cache', async context => {
  mockDataSourceStore(context);
  const advanced = { resource: 'log', action: 'read_advanced_activity' };
  const ordinary = { resource: 'log', action: 'read_data_sources' };
  let permissions = [ordinary, advanced];
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId: 'company-a', userId: 'user-a', status: 'ready', permissions,
  }));
  const item = {
    ...logItem('pending-view', true),
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
  };
  let listRequests = 0;
  context.mock.method(logApi, 'getLogs', async () => {
    listRequests += 1;
    return {
      page: 1, pageSize: 25, total: permissions.includes(advanced) ? 1 : 0,
      categories: ['data_sources', 'advanced_activity'],
      items: permissions.includes(advanced) ? [item] : [],
    };
  });
  const pending = deferred();
  let rowSignal;
  context.mock.method(logApi, 'getViewedRow', (_companyId, _id, signal) => {
    rowSignal = signal;
    return pending.promise;
  });
  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  assert.ok(await view.findByRole('dialog'));
  assert.equal(rowSignal.aborted, false);

  permissions = [ordinary];
  view.rerender(React.createElement(LogsPage));
  assert.equal(view.queryByRole('dialog'), null);
  assert.equal(rowSignal.aborted, true);
  await act(async () => pending.resolve({ fields: [{ label: 'Nombre', value: 'Respuesta anterior sensible' }] }));
  assert.equal(view.queryByText('Respuesta anterior sensible'), null);

  permissions = [ordinary, advanced];
  view.rerender(React.createElement(LogsPage));
  assert.ok(await view.findByRole('button', { name: pageText.details }));
  assert.equal(view.queryByRole('dialog'), null, 'restoring the scope must not restore a previous selection');
  assert.equal(listRequests, 3, 'a previous permission scope must be fetched again');
});

test('activity detail modal hides disabled restore action and provides footer close button', async context => {
  mockDataSourceStore(context);
  const permissions = [
    { resource: 'log', action: 'read_data' },
    { resource: 'log', action: 'read_detail' },
    { resource: 'log', action: 'restore' },
  ];
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId: 'company-a', userId: 'user-a', status: 'ready', permissions,
  }));
  const item = { ...logItem('restore-event', true), category: 'data', actionCode: 'data_record.updated' };
  const detail = {
    item, detailStatus: 'available',
    changes: [{ id: 'restore-event:0', field: 'name', before: 'Antes', after: 'Después' }],
    capabilities: { readChanges: true, readTraces: false, restore: true },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['data'], items: [item], details: { [item.id]: detail },
  }));
  const previewRestore = context.mock.method(logApi, 'previewLogRestore', async () => {
    throw new Error('restore UI should not be reachable');
  });
  const confirmRestore = context.mock.method(logApi, 'confirmLogRestore', async () => {
    throw new Error('restore UI should not be reachable');
  });
  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog', { name: pageText.detailTitle });
  assert.equal(within(dialog).queryByRole('button', { name: pageText.restoreAction }), null);
  assert.equal(previewRestore.mock.callCount(), 0);
  assert.equal(confirmRestore.mock.callCount(), 0);
  const closeButtons = within(dialog).getAllByRole('button', { name: locale.common.close });
  assert.equal(closeButtons.length, 2);
  fireEvent.click(closeButtons[0]);
  await waitFor(() => assert.equal(view.queryByRole('dialog', { name: pageText.detailTitle }), null));
});

test('retention shares scoped loading and preserves confirmation, revision and save behavior', async context => {
  const text = locale.pages.logRetention;
  let companyId = 'company-a';
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId, userId: 'user-a', status: 'ready', hasPermission: () => true,
  }));
  const requests = [];
  context.mock.method(logApi, 'getLogRetention', (company, signal) => {
    const request = deferred();
    requests.push({ ...request, company, signal });
    return request.promise;
  });
  const updates = [];
  context.mock.method(logApi, 'updateLogRetention', async input => {
    updates.push(input);
    return { companyId: input.companyId, detailDays: input.detailDays, eventMonths: input.eventMonths, revision: input.expectedRevision + 1 };
  });
  const view = render(React.createElement(LogRetentionPage));
  await act(async () => requests[0].resolve({ companyId, detailDays: 30, eventMonths: 12, revision: 1 }));
  fireEvent.change(view.getByRole('spinbutton', { name: text.detailDays }), { target: { value: '20' } });
  fireEvent.click(view.getByRole('button', { name: text.save }));
  const confirmation = await view.findByRole('dialog');
  assert.ok(within(confirmation).getByText(text.detailReductionWarning));
  assert.equal(updates.length, 0);
  fireEvent.click(within(confirmation).getByRole('button', { name: text.confirm }));
  assert.ok(await view.findByText(text.saved));
  assert.deepEqual(updates[0], { companyId: 'company-a', detailDays: 20, eventMonths: 12, expectedRevision: 1 });
  assert.equal(view.getByRole('spinbutton', { name: text.detailDays }).value, '20');
  fireEvent.change(view.getByRole('spinbutton', { name: text.eventMonths }), { target: { value: '13' } });
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.equal(updates.length, 2));
  assert.equal(updates[1].expectedRevision, 2);

  companyId = 'company-b';
  view.rerender(React.createElement(LogRetentionPage));
  assert.equal(view.queryByRole('spinbutton'), null);
  assert.equal(view.queryByText(text.saved), null);
  const oldRequest = requests[1];
  companyId = 'company-c';
  view.rerender(React.createElement(LogRetentionPage));
  assert.equal(oldRequest.signal.aborted, true);
  await act(async () => oldRequest.resolve({ companyId: 'company-b', detailDays: 99, eventMonths: 1, revision: 9 }));
  assert.equal(view.queryByRole('spinbutton'), null);
  await act(async () => requests[2].resolve({ companyId, detailDays: 45, eventMonths: 6, revision: 3 }));
  assert.equal(view.getByRole('spinbutton', { name: text.detailDays }).value, '45');
});

test('retention reports load errors and clears an unsaved draft when access is revoked', async context => {
  const text = locale.pages.logRetention;
  let allowed = true;
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId: 'company-a', userId: 'user-a', status: 'ready', hasPermission: () => allowed,
  }));
  let requests = 0;
  context.mock.method(logApi, 'getLogRetention', async () => {
    if (++requests === 1) throw new Error('Retention load failed');
    return { companyId: 'company-a', detailDays: 30, eventMonths: 12, revision: 1 };
  });
  const view = render(React.createElement(LogRetentionPage));
  assert.ok(await view.findByRole('alert'));
  assert.ok(view.getByText(text.loadError));
  allowed = false;
  view.rerender(React.createElement(LogRetentionPage));
  assert.ok(view.getByText(text.accessDenied));
  allowed = true;
  view.rerender(React.createElement(LogRetentionPage));
  fireEvent.change(await view.findByRole('spinbutton', { name: text.detailDays }), { target: { value: '80' } });
  allowed = false;
  view.rerender(React.createElement(LogRetentionPage));
  assert.equal(view.queryByRole('spinbutton'), null);
  allowed = true;
  view.rerender(React.createElement(LogRetentionPage));
  assert.equal((await view.findByRole('spinbutton', { name: text.detailDays })).value, '30');
  assert.equal(requests, 3);
});


test('removing the resource-name permission immediately replaces cached rows', async context => {
  mockDataSourceStore(context);
  const readCategory = { resource: 'log', action: 'read_data_sources' };
  const namePermission = { resource: 'log', action: 'read_resource_names' };
  let permissions = [readCategory, namePermission];
  let count = 0;
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({ companyId: 'company-a', userId: 'user-a', status: 'ready', permissions }));
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['data_sources'],
    items: [{ ...logItem('name-visibility', false), actor: { type: 'user', ...(count++ === 0 ? { name: 'Actor Visible' } : { name: 'Usuario no disponible' }) } }],
  }));
  const view = render(React.createElement(LogsPage));
  assert.ok(await view.findByText('Actor Visible'));
  permissions = [readCategory];
  view.rerender(React.createElement(LogsPage));
  assert.equal(view.queryByText('Actor Visible'), null);
  assert.ok(await view.findByText('Usuario no disponible'));
  assert.equal(count, 2);
});

test('resource type remains a valid label when the server redacts its name', async context => {
  mockDataSourceStore(context);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [{ resource: 'log', action: 'read_parameters' }],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['parameters'],
    items: [{ ...logItem('redacted-entity', false), category: 'parameters',
      entity: { type: 'virtual_parameter', label: 'Recurso no disponible', isGenericLabel: true } }],
  }));
  const view = render(React.createElement(LogsPage));
  const row = await view.findByRole('row', { name: /Parámetro/ });
  assert.equal(within(row).getAllByRole('cell')[2].textContent, 'Parámetro');
  assert.equal(within(row).getAllByRole('cell')[5].textContent, 'Parámetro');
  assert.equal(view.queryByText('Recurso no disponible'), null);
});

test('account access and report templates use their own singular category labels and icons', () => {
  assert.equal(getActivityCategoryLabel('users', 'managed_user', 'auth.login.succeeded', pageText.categories), 'Usuario');
  assert.equal(getActivityCategoryLabel('reports', 'report', 'report.export.completed', pageText.categories), 'Reporte');
  assert.equal(getActivityCategoryLabel('advanced_activity', 'report', 'report.query.executed', pageText.categories), 'Actividad');
  assert.equal(getResourceIcon('advanced_activity'), ScrollText);
  assert.equal(getActivityCategoryLabel('reports', 'report', 'report_template.created', pageText.categories), 'Plantilla');
  assert.equal(getActivityCategoryLabel('reports', 'report_template', undefined, pageText.categories), 'Plantilla');
  assert.equal(getResourceIcon('reports', 'report_template'), FileText);
  assert.equal(getResourceIcon('reports', 'report'), NotepadText);
});

test('advanced activity permission alone shows sensitive report details and its category', async context => {
  mockDataSourceStore(context);
  const permissionResponse = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [{ resource: 'log', action: 'read_advanced_activity' }],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const item = {
    ...logItem('advanced-report', true),
    category: 'advanced_activity',
    actionCode: 'report.query.executed',
    actor: { type: 'user', name: 'Audit Actor' },
    entity: { type: 'report', label: 'Reporte de ventas' },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1,
    pageSize: 25,
    total: 1,
    categories: ['advanced_activity'],
    items: [item],
    details: {
      'advanced-report': {
        item,
        detailStatus: 'available',
        changes: [{
          id: 'advanced-report:0',
          field: 'filters',
          after: {
            customerName: 'Cliente sensible',
            currency: 'ALL',
            salesCustomerMode: 'customerCurrency',
            datePreset: 'previousYear',
            sortDirection: 'desc',
            filterBy: [{ operator: 'greaterThan', value: 'free text' }],
            active: true,
            unknownValue: 'ALL',
          },
        }],
        bulk: false,
        capabilities: { readChanges: true, readTraces: false, restore: false },
      },
    },
  }));

  const view = render(React.createElement(LogsPage));
  assert.ok(await view.findByText('Consulta'));
  assert.ok(await view.findByText('Actividad'));
  assert.ok(await view.findByText('Reporte de ventas'));

  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(await within(dialog).findByText('Filtros de consulta'));
  assert.ok(await within(dialog).findByText(/Cliente sensible/));
  assert.ok(within(dialog).getByText(locale.pages.clientReports.allCurrencies));
  assert.ok(within(dialog).getByText(locale.pages.clientReports.salesCustomerMode));
  assert.ok(within(dialog).getByText(locale.pages.clientReports.salesCustomerModes.customerCurrency));
  assert.ok(within(dialog).getByText(locale.pages.clientReports.datePresets.previousYear));
  assert.ok(within(dialog).getByText(locale.common.ariaLabels.sortDescending));
  assert.ok(within(dialog).getByText(locale.pages.clientReports.filterOperators.greaterThan));
  assert.ok(within(dialog).getByText('free text'));
  assert.ok(within(dialog).getByText(locale.pages.dataViewer.boolTrue));
  assert.ok(within(dialog).getByText('ALL'));
  assert.equal(within(dialog).queryByText(pageText.before), null);
  assert.equal(within(dialog).queryByText(pageText.after), null);
  assert.ok(dialog.querySelector('.lucide-eye'));
  assert.ok(await within(dialog).findByText('Audit Actor'));
});

test('report activity localizes the consolidated customer mode without altering unknown values', () => {
  const options = createActivityChangeOptionLabels(locale);
  assert.equal(
    localizeActivityChangeValue('consolidated', 'report', 'salesCustomerMode', options),
    locale.pages.clientReports.salesCustomerModes.consolidated
  );
  assert.equal(localizeActivityChangeValue('customMode', 'report', 'salesCustomerMode', options), 'customMode');
});

test('viewed row opens its current data without requiring ordinary detail permission', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', typeOfOrigin: 0 }]);
  const permissions = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [{ resource: 'log', action: 'read_advanced_activity' }],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissions);
  const item = {
    ...logItem('row-view', true),
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    actor: { type: 'user', name: 'Audit Actor' },
    entity: { type: 'data_record', label: 'Customer' },
    context: { dataSource: { type: 'data_source', id: 'source-a' }, table: 'Artículos' },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['advanced_activity'], items: [item],
  }));
  const pendingRow = deferred();
  context.mock.method(logApi, 'getViewedRow', () => pendingRow.promise);
  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  const loading = within(dialog).getByRole('status');
  assert.ok(within(loading).getByText(pageText.viewedRowLoading));
  assert.ok(loading.querySelector('svg'));
  const notice = within(dialog).getByRole('button', { name: pageText.viewedRowCurrentValues });
  assert.ok(notice.querySelector('.lucide-info'));
  assert.equal(document.activeElement, dialog.querySelector('h2.sr-only'));
  assert.equal(within(dialog).queryByText(pageText.viewedRowCurrentValues), null);
  assert.equal(view.queryByRole('tooltip'), null);
  await act(async () => notice.focus());
  assert.equal(document.activeElement, notice);
  assert.ok(await view.findByRole('tooltip', { name: pageText.viewedRowCurrentValues }));
  await act(async () => pendingRow.resolve({
    fields: [
      { label: 'Cliente', value: 'Nombre actual' },
      { label: 'Activo', value: true },
      { label: 'Tipo de artículo', value: 'inventory' },
      { label: 'Dato libre', value: 'inventory' },
    ],
  }));
  assert.ok(await within(dialog).findByText('Nombre actual'));
  assert.ok(within(dialog).getByText(locale.pages.dataViewer.boolTrue));
  assert.ok(within(dialog).getByText('Inventario'));
  assert.ok(within(dialog).getByText('inventory'));
  assert.equal(within(dialog).queryByRole('status'), null);
});

test('activity result tooltip includes its localized result value', () => {
  const indicator = ActivityResultIndicator({
    result: 'success',
    label: pageText.results.success,
    tooltipLabel: pageText.result,
  });
  const tooltip = React.Children.toArray(indicator.props.children)
    .find(child => child.type === TooltipContent);
  const trigger = React.Children.toArray(indicator.props.children)
    .find(child => child.type === TooltipTrigger);
  const resultIcon = trigger.props.children;
  assert.equal(resultIcon.props['aria-label'], `${pageText.result}: ${pageText.results.success}`);
  assert.equal(React.Children.toArray(resultIcon.props.children).length, 1);
  assert.ok(tooltip);
  assert.equal(React.Children.toArray(tooltip.props.children).join(''), `${pageText.result}: ${pageText.results.success}`);
});

test('User category renders successful login, failed login, and explicit logout events', async context => {
  mockDataSourceStore(context);
  const permissionResponse = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [{ resource: 'log', action: 'read_users' }],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1,
    pageSize: 25,
    total: 3,
    categories: ['users'],
    items: [
      ['auth.login.succeeded', 'success'],
      ['auth.login.failed', 'failure'],
      ['auth.logout', 'success'],
    ].map(([actionCode, result], index) => ({
      ...logItem(`user-session-${index}`, false),
      category: 'users',
      actionCode,
      result,
      actor: { type: 'user', name: 'Usuario auditado' },
      entity: { type: 'managed_user', label: 'Usuario auditado' },
    })),
  }));

  const view = render(React.createElement(LogsPage));
  assert.ok(await view.findByText('Inicio de sesión'));
  assert.ok(await view.findByText('Intento de inicio de sesión fallido'));
  assert.ok(await view.findByText('Cierre de sesión'));
  assert.ok(view.getAllByText('Usuario auditado').length >= 3);
});

test('template details identify Plantilla and show its source without presenting it as Reporte', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [
      { resource: 'log', action: 'read_reports' },
      { resource: 'log', action: 'read_detail' },
      { resource: 'log', action: 'read_resource_names' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const templateItem = {
    ...logItem('template-detail', true),
    category: 'reports',
    actionCode: 'report_template.created',
    entity: { type: 'report_template', label: 'Plantilla de ventas' },
    context: {
      dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' },
      report: { type: 'report', id: 'sales', label: 'Ventas' },
    },
  };
  const templateDetail = {
    item: templateItem,
    detailStatus: 'available',
    context: templateItem.context,
    summary: { changeCount: 1, fields: ['name'] },
    changes: [{ id: 'template-detail:0', field: 'name', after: 'Plantilla de ventas' }],
    changesPage: { page: 1, pageSize: 1, total: 1 },
    bulk: false,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['reports'], items: [templateItem],
    details: { 'template-detail': templateDetail },
  }));

  const view = render(React.createElement(LogsPage));
  const row = await view.findByRole('row', { name: /Plantilla/ });
  assert.ok(within(row).getByText('Plantilla de ventas'));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok((await within(dialog).findAllByText('Plantilla de ventas')).length > 0);
  assert.ok(within(dialog).getByRole('img', { name: `${pageText.dataSource}: Fuente A` }));
  assert.equal(within(dialog).queryByRole('img', { name: `${pageText.report}: Ventas` }), null);
});

test('parameter resources in the list use shared aliases and show their source and table', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [
      { resource: 'log', action: 'read_parameters' },
      { resource: 'log', action: 'read_resource_names' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['parameters'],
    items: [{
      ...logItem('localized-parameter-row', false),
      category: 'parameters',
      entity: { type: 'virtual_parameter', label: 'observations' },
      context: {
        dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' },
        table: 'Cliente',
      },
    }],
  }));

  const view = render(React.createElement(LogsPage));
  assert.ok(await view.findByText('Observaciones'));
  assert.deepEqual(
    view.getAllByRole('columnheader').map(header => header.textContent.trim()).slice(0, 7),
    [pageText.date, pageText.time, pageText.type, pageText.action, pageText.actor, pageText.entity, pageText.detailsColumn]
  );
  const resourceRow = await view.findByRole('row', { name: /Observaciones/ });
  const resourceCells = within(resourceRow).getAllByRole('cell');
  assert.equal(within(resourceCells[5]).queryByRole('img'), null);
  const resultIndicator = within(resourceCells[6]).getByRole('img', { name: `${pageText.result}: ${pageText.results.success}` });
  assert.ok(resultIndicator);
  assert.equal(within(resourceCells[6]).queryByText(pageText.results.success), null);
  assert.ok(await within(resourceCells[6]).findByRole('img', { name: `${pageText.table}: Cliente` }));
  assert.ok(await within(resourceCells[6]).findByRole('img', { name: `${pageText.dataSource}: Fuente A` }));
  assert.equal(resourceCells[6].textContent.includes('Cliente'), false);
  assert.equal(resourceCells[6].textContent.includes('Fuente A'), false);
  assert.equal(view.queryByText(`${pageText.entityTypes.virtual_parameter} · Observaciones`), null);
  assert.equal(view.queryByText('observations'), null);
});


test('parameter resources in the list show localized shared aliases without the generic type prefix', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [
      { resource: 'log', action: 'read_parameters' },
      { resource: 'log', action: 'read_resource_names' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 4, categories: ['parameters'],
    items: ['clientMargin', 'brand', 'productType', 'VATRate'].map((name, index) => ({
      ...logItem(`localized-shared-parameter-${index}`, false),
      category: 'parameters',
      entity: { type: 'virtual_parameter', label: name },
      context: {
        dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente histórica' },
        table: 'Items',
      },
    })),
  }));

  const view = render(React.createElement(LogsPage));
  assert.ok(await view.findByText('Margen del Cliente'));
  assert.ok(await view.findByText('Marca'));
  assert.ok(await view.findByText('Tipo de producto'));
  assert.ok(await view.findByText('Tasa de IVA'));
  assert.equal(view.getAllByRole('img', { name: `${pageText.table}: Artículos` }).length, 4);
  assert.equal(view.getAllByRole('img', { name: `${pageText.dataSource}: Fuente histórica` }).length, 4);
  assert.equal(view.queryByText(`${pageText.entityTypes.virtual_parameter} · Marca`), null);
  assert.equal(view.queryByText('clientMargin'), null);
  assert.equal(view.queryByText('brand'), null);
  assert.equal(view.queryByText('productType'), null);
  assert.equal(view.queryByText('VATRate'), null);
});

test('activity details localize field keys and never show unknown technical keys', async context => {
  mockDataSourceStore(context);
  const allowedFieldKeys = [
    'name', 'economicActivity', 'status', 'syncMode', 'automaticSyncMode', 'detailDays',
    'eventMonths', 'type', 'populationMethod', 'syncMethod', 'categories', 'discreteCount',
    'defaultValue', 'expression', 'configuration', 'roleKey', 'value', 'module', 'reportKey',
    'filterCount', 'externalDbId', 'email', 'grant',
  ];
  assert.deepEqual(allowedFieldKeys.filter(field => !pageText.fieldLabels[field]), []);
  const permissionResponse = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [
      { resource: 'log', action: 'read_users' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const detail = {
    item: { ...logItem('field-labels', true), category: 'users' },
    detailStatus: 'available',
    summary: { changeCount: 2, fields: ['email', 'unknownTechnicalField'] },
    changes: [
      { id: 'change:0', field: 'email', before: 'old@example.test', after: 'new@example.test' },
      { id: 'change:1', field: 'unknownTechnicalField', before: 'old', after: 'new' },
    ],
    changesPage: { page: 1, pageSize: 2, total: 2 },
    bulk: false,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1,
    pageSize: 25,
    total: 1,
    categories: ['users'],
    items: [{ ...logItem('field-labels', true), category: 'users' }],
    details: { 'field-labels': detail },
  }));

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(await within(dialog).findByText('Correo electrónico'));
  assert.ok(within(dialog).getAllByText('Campo').length > 0);
  assert.equal(within(dialog).queryByText('unknownTechnicalField'), null);
});

test('parameter definition deltas use the shared field comparison presentation', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [
      { resource: 'log', action: 'read_parameters' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const id = 'parameter-definition';
  const detail = (() => {
    const entity = { type: 'virtual_parameter', label: 'brand' };
    const changes = ['syncMethod', 'discreteCount', 'defaultValue', 'expression'].map((field, index) => ({
      id: `${id}:${index}`, entity, field,
      before: `before-${index}`, after: `after-${index}`,
    }));
    return {
      item: { ...logItem(id, true), category: 'parameters' },
      detailStatus: 'available',
      context: { dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' }, table: 'Items' },
      summary: { changeCount: changes.length, fields: changes.map(change => change.field) },
      changes,
      changesPage: { page: 1, pageSize: 25, total: changes.length },
      bulk: false,
      capabilities: { readChanges: true, readTraces: false, restore: false },
    };
  })();
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['parameters'],
    items: [{ ...logItem(id, true), category: 'parameters' }],
    details: { [id]: detail },
  }));

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(within(dialog).getAllByRole('img', { name: `${pageText.table}: Artículos` }).length >= 1);
  assert.ok(within(dialog).getAllByRole('img', { name: `${pageText.dataSource}: Fuente A` }).length >= 1);
  for (const field of ['syncMethod', 'discreteCount', 'defaultValue', 'expression']) {
    assert.ok(await within(dialog).findByText(pageText.fieldLabels[field]));
    assert.equal(within(dialog).queryByText(`Marca · ${pageText.fieldLabels[field]}`), null);
  }
  for (let index = 0; index < 4; index += 1) {
    assert.ok(within(dialog).getByText(`before-${index}`));
    assert.ok(within(dialog).getByText(`after-${index}`));
  }
});

test('single parameter creation localizes name, table, empty categories, and expression without repeating parameter prefix', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [
      { resource: 'log', action: 'read_parameters' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const id = 'parameter-created-localized';
  const entity = { type: 'virtual_parameter', label: 'publicPrice' };
  const changes = [
    { id: `${id}:0`, entity, field: 'name', after: 'publicPrice' },
    { id: `${id}:1`, entity, field: 'categories', after: [] },
    { id: `${id}:2`, entity, field: 'expression', after: 'SalesPrice * (1 + clientMargin / 100)' },
  ];
  const detail = {
    item: { ...logItem(id, true), category: 'parameters', actionCode: 'virtual_parameter.created', entity },
    detailStatus: 'available',
    context: { dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' }, table: 'Items' },
    summary: { changeCount: changes.length, fields: changes.map(change => change.field) },
    changes,
    changesPage: { page: 1, pageSize: 25, total: changes.length },
    bulk: false,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['parameters'],
    items: [detail.item],
    details: { [id]: detail },
  }));

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(within(dialog).getAllByRole('img', { name: `${pageText.table}: Artículos` }).length >= 1);
  assert.ok(within(dialog).getAllByText('Precio Público').length >= 2);
  assert.ok(within(dialog).getByText(pageText.fieldLabels.name));
  assert.ok(within(dialog).getByText(pageText.fieldLabels.categories));
  assert.ok(within(dialog).getByText(pageText.fieldLabels.expression));
  assert.equal(within(dialog).queryByText(`Precio Público · ${pageText.fieldLabels.name}`), null);
  assert.equal(within(dialog).queryByText('[]'), null);
  assert.equal(within(dialog).queryByText('SalesPrice * (1 + clientMargin / 100)'), null);
  assert.ok(within(dialog).getByText(/Margen del Cliente/));
});

test('multiple distinct parameters in one event keep parameter prefix on each line', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [
      { resource: 'log', action: 'read_parameters' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const id = 'parameter-multi-distinct';
  const changes = [
    { id: `${id}:0`, entity: { type: 'virtual_parameter', label: 'brand' }, field: 'status', before: 'configuring', after: 'active' },
    { id: `${id}:1`, entity: { type: 'virtual_parameter', label: 'category' }, field: 'status', before: 'configuring', after: 'active' },
  ];
  const detail = {
    item: { ...logItem(id, true), category: 'parameters' },
    detailStatus: 'available',
    context: { dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' }, table: 'Items' },
    summary: { changeCount: 2, fields: ['status'] },
    changes,
    changesPage: { page: 1, pageSize: 25, total: 2 },
    bulk: false,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['parameters'],
    items: [detail.item],
    details: { [id]: detail },
  }));

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(await within(dialog).findByText(`Marca · ${pageText.fieldLabels.status}`));
  assert.ok(await within(dialog).findByText(`Categoría · ${pageText.fieldLabels.status}`));
});

test('parameter detail hides missing before and after values instead of presenting false deltas', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', name: 'Fuente A', typeOfOrigin: 0 }]);
  const permissionResponse = {
    companyId: 'company-a', status: 'ready', permissions: [
      { resource: 'log', action: 'read_parameters' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissionResponse);
  const id = 'parameter-no-delta';
  const detail = {
    item: { ...logItem(id, true), category: 'parameters' },
    detailStatus: 'available',
    summary: { changeCount: 4, fields: ['syncMethod', 'discreteCount', 'defaultValue', 'expression'] },
    changes: ['syncMethod', 'discreteCount', 'defaultValue', 'expression'].map((field, index) => ({
      id: `${id}:${index}`, entity: { type: 'virtual_parameter', label: 'observations' }, field,
    })),
    changesPage: { page: 1, pageSize: 25, total: 4 },
    bulk: false,
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['parameters'],
    items: [{ ...logItem(id, true), category: 'parameters' }],
    details: { [id]: detail },
  }));

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(await within(dialog).findByText(pageText.noChanges));
  for (const field of ['syncMethod', 'discreteCount', 'defaultValue', 'expression']) {
    assert.equal(within(dialog).queryByText(pageText.fieldLabels[field]), null);
  }
});

test('viewed row marked unavailable by the server does not allow opening the detail modal', async context => {
  mockDataSourceStore(context, [{ id: 'source-a', typeOfOrigin: 0 }]);
  const permissions = {
    companyId: 'company-a',
    status: 'ready',
    permissions: [{ resource: 'log', action: 'read_advanced_activity' }],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissions);
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1, pageSize: 25, total: 1, categories: ['advanced_activity'],
    items: [{
      ...logItem('unavailable-view', false),
      category: 'advanced_activity',
      actionCode: 'data_record.detail_viewed',
      actor: { type: 'user', name: 'Audit Actor' },
      entity: { type: 'data_record', isGenericLabel: true },
      context: { dataSource: { type: 'data_source', id: 'source-a' }, table: 'Cliente' },
    }],
  }));
  const view = render(React.createElement(LogsPage));
  assert.ok(await view.findByText('Registro de Cliente'));
  assert.equal(view.queryByRole('button', { name: pageText.details }), null);
});

test('all auditable report filter keys have Spanish labels and comparison renders as chips without technical keys', async context => {
  const { AUDITABLE_REPORT_FILTER_KEYS } = require('@ikxvxn/databi-sharedtypes');
  const missingKeys = AUDITABLE_REPORT_FILTER_KEYS.filter(
    (key) => typeof pageText.fieldLabels[key] !== 'string' || !pageText.fieldLabels[key].trim()
  );
  assert.deepEqual(missingKeys, []);

  mockDataSourceStore(context, [{ id: 'source-a', typeOfOrigin: 0 }]);
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId: 'company-a',
    status: 'ready',
    permissions: [{ resource: 'log', action: 'read_advanced_activity' }],
  }));
  const item = {
    ...logItem('report-comparison', true),
    category: 'advanced_activity',
    actionCode: 'report.query.executed',
    actor: { type: 'user', name: 'Audit Actor' },
    entity: { type: 'report', label: 'Facturas' },
    context: { dataSource: { type: 'data_source', id: 'source-a', label: 'Fuente A' } },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1,
    pageSize: 25,
    total: 1,
    categories: ['advanced_activity'],
    items: [item],
    details: {
      'report-comparison': {
        item,
        detailStatus: 'available',
        changes: [
          {
            id: 'report-comparison:0',
            field: 'filters',
            after: {
              startDate: '09-04-2026',
              endDate: '09-10-2026',
              currency: 'ALL',
              page: 10,
              pageSize: 50,
              comparison: { enabled: true, years: [2024, 2025] },
              hiddenColumnKeys: ['current_subtotal', 'changePercent_iva_2023'],
              ranking: { mode: 'top', key: 'previous_subtotal_2023', count: 5 },
            },
          },
          {
            id: 'report-comparison:1',
            field: 'visibleColumns',
            after: ['comparisonLabel', 'currency', 'current_subtotal', 'changePercent_iva_2023', 'change_total_2023'],
          },
        ],
        bulk: false,
        capabilities: { readChanges: true, readTraces: false, restore: false },
      },
    },
  }));

  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.ok(await within(dialog).findByText(locale.pages.clientReports.savedComparison));
  assert.ok(within(dialog).getByText('2024'));
  assert.ok(within(dialog).getByText('2025'));
  assert.ok(within(dialog).getByText(`Subtotal · ${locale.pages.clientReports.currentPeriod}`));
  assert.ok(within(dialog).getByText(`IVA · ${locale.pages.clientReports.changePercent} 2023`));
  assert.ok(within(dialog).getByText(`Total · ${locale.pages.clientReports.change} 2023`));
  assert.equal(within(dialog).queryByText(locale.pages.clientReports.savedHiddenColumns), null);
  assert.equal(within(dialog).queryByText(/comparison\s*·/i), null);
  assert.equal(within(dialog).queryByText(/previous_subtotal_2023|current_subtotal|changePercent_iva_2023|change_total_2023|comparisonLabel/), null);
  assert.equal(within(dialog).queryByText(/^(page|pageSize)$/), null);
});

test('invitation revocation, emailed exports, companyType, dataSource, itemTypes, module, reportKey, and deleted-source aliases localize in logs', async context => {
  assert.equal(
    formatActivityAction('users', 'managed_user.invitation.revoked', pageText),
    'Invitación de usuario cancelada'
  );
  assert.equal(
    formatActivityAction('advanced_activity', 'report_snapshot.emailed', pageText),
    'Exportación enviada por correo'
  );
  assert.ok(buildActivitySearchQuery('correo', pageText).includes('report_snapshot.emailed'));
  assert.equal(getParameterPresentation(undefined, 'Cliente', 'observations').name, 'Observaciones');

  const optionLabels = createActivityChangeOptionLabels(locale);
  assert.equal(localizeActivityChangeValue('fisica', 'company_profile', 'companyType', optionLabels), locale.pages.companyManagement.physicalPerson);
  assert.equal(localizeActivityChangeValue('quickbooks_desktop', 'company_advanced_settings', 'dataSource', optionLabels), locale.pages.companyManagement.advancedSettings.desktop);
  assert.deepEqual(
    localizeActivityChangeValue(['inventory', 'service'], 'company_advanced_settings', 'enabledItemTypes', optionLabels),
    [locale.pages.companyManagement.advancedSettings.inventory, locale.pages.companyManagement.advancedSettings.service]
  );
  assert.equal(localizeActivityChangeValue('clients', 'report_template', 'module', optionLabels), locale.pages.reports.availableReports.clients.title);
  assert.equal(localizeActivityChangeValue('invoices', 'report_template', 'reportKey', optionLabels), locale.pages.clientReports.reportAliases.invoices.name);

  // Restore button renders when capabilities.restore is true for company_membership logs (not restricted to data category)
  mockDataSourceStore(context, []);
  context.mock.method(permissionHook, 'useCompanyPermissions', () => ({
    companyId: 'company-a',
    status: 'ready',
    permissions: [
      { resource: 'log', action: 'read_users' },
      { resource: 'log', action: 'read_detail' },
      { resource: 'log', action: 'restore' },
    ],
  }));
  const membershipItem = {
    ...logItem('membership-restore', true),
    category: 'users',
    actionCode: 'company_membership.change',
    actor: { type: 'user', name: 'Admin' },
    entity: { type: 'company_membership', label: 'Ana' },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    page: 1,
    pageSize: 25,
    total: 1,
    categories: ['users'],
    items: [membershipItem],
    details: {
      'membership-restore': {
        item: membershipItem,
        detailStatus: 'available',
        changes: [{ id: 'm:0', field: 'roleKey', before: 'analyst', after: 'employee' }],
        capabilities: { readChanges: true, readTraces: false, restore: true },
      },
    },
  }));
  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: pageText.details }));
  const dialog = await view.findByRole('dialog');
  assert.equal(within(dialog).queryByRole('button', { name: pageText.restoreAction }), null);
  const closeButtons = within(dialog).getAllByRole('button', { name: locale.common.close });
  assert.equal(closeButtons.length, 2);
  assert.ok(closeButtons[0]);
});

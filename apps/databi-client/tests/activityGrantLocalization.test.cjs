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
const { render, cleanup, fireEvent, within } = require('@testing-library/react');
const LogsPage = require('../src/app/(dashboard)/registros-de-actividad/page').default;
const { localizeAuthorizationGrantChange } = require('../src/components/logActivity/activityRecordPresentation');
const logApi = require('../src/api/logService');
const permissionHook = require('../src/hooks/useCompanyPermissions');
const storeHooks = require('../src/hooks/useStore');
const { selectNormalizedDataSources } = require('../src/store/dataSourceSlice');
const locale = require('../src/i18n').getLocaleTexts();

afterEach(cleanup);

test('permission changes localize additions and removals and preserve unrecognized values', () => {
  const action = 'authorization.policy.updated';
  assert.deepEqual(localizeAuthorizationGrantChange(action, {
    id: '1', field: 'grant', after: 'admin:log:read_retention',
  }, locale), { resourceKey: 'log', resource: 'Registros de actividad', role: 'Administrador', before: undefined, after: 'Ver retención' });
  assert.deepEqual(localizeAuthorizationGrantChange(action, {
    id: '2', field: 'grant', before: 'employee:report_template:delete',
  }, locale), { resourceKey: 'report_template', resource: 'Plantillas de reportes', role: 'Empleado', before: 'Eliminar', after: undefined });
  assert.deepEqual(localizeAuthorizationGrantChange(action, {
    id: '3', field: 'grant', before: 'custom:report:read', after: 'custom:report:export',
  }, locale), { resourceKey: 'report', resource: 'Reportes', role: 'custom', before: 'Leer', after: 'Exportar' });
  for (const change of [
    { id: '4', field: 'grant', after: 'admin:unknown:read' },
    { id: '5', field: 'grant', after: 'admin:log:future_action' },
    { id: '6', field: 'grant', before: 'admin:report:read', after: 'admin:log:restore' },
    { id: '7', field: 'grant', after: null },
    { id: '9', field: 'grant', after: 'admin:log:read_retention', outcome: 'rejected' },
  ]) {
    assert.equal(localizeAuthorizationGrantChange(action, change, locale), undefined);
  }
  assert.equal(localizeAuthorizationGrantChange('other.action', {
    id: '8', field: 'grant', after: 'admin:report:read',
  }, locale), undefined);
});

test('the activity detail groups added and removed permissions by resource and preserves other changes', async context => {
  const dataSources = [];
  context.mock.method(storeHooks, 'useAppSelector', selector =>
    selector === selectNormalizedDataSources ? dataSources : undefined
  );
  const permissions = {
    companyId: 'company-a', status: 'ready',
    permissions: [
      { resource: 'log', action: 'read_roles' },
      { resource: 'log', action: 'read_detail' },
    ],
  };
  context.mock.method(permissionHook, 'useCompanyPermissions', () => permissions);
  const item = {
    id: 'policy-change', companyId: 'company-a', occurredAt: '2026-11-29T12:00:00.000Z',
    category: 'roles', actionCode: 'authorization.policy.updated', result: 'success',
    actor: { type: 'system' }, entity: { type: 'authorization_policy' }, hasDetails: true,
  };
  const detail = {
    item, detailStatus: 'available', summary: { changeCount: 6, fields: ['grant', 'name'] },
    changes: [
      { id: 'added:0', field: 'grant', after: 'admin:log:read_retention' },
      { id: 'added:1', field: 'grant', after: 'employee:log:read_detail' },
      { id: 'removed:0', field: 'grant', before: 'employee:log:read_retention' },
      { id: 'removed:1', field: 'grant', before: 'employee:report_template:delete' },
      { id: 'unknown:0', field: 'grant', after: 'admin:future:read' },
      { id: 'name:0', field: 'name', before: 'Anterior', after: 'Nuevo' },
    ],
    capabilities: { readChanges: true, readTraces: false, restore: false },
  };
  context.mock.method(logApi, 'getLogs', async () => ({
    items: [item], details: { [item.id]: detail }, page: 1, pageSize: 25, total: 1, categories: ['roles'],
  }));
  const view = render(React.createElement(LogsPage));
  fireEvent.click(await view.findByRole('button', { name: locale.pages.activityRecords.details }));
  const dialog = await view.findByRole('dialog');
  const logSection = within(dialog).getByRole('heading', { name: 'Registros de actividad' }).closest('section');
  const reportSection = within(dialog).getByRole('heading', { name: 'Plantillas de reportes' }).closest('section');
  assert.equal(within(dialog).getAllByRole('heading', { name: 'Registros de actividad' }).length, 1);
  const retentionItems = within(logSection).getAllByText('Ver retención');
  const added = retentionItems[0].closest('li');
  const removed = retentionItems[1].closest('li');
  const role = within(dialog).getByRole('img', { name: 'Rol: Administrador, Empleado' });
  const actor = within(dialog).getByRole('img', { name: `${locale.pages.activityRecords.actor}: ${locale.pages.activityRecords.system}` });
  assert.equal(actor.nextElementSibling, role);
  assert.equal(within(dialog).queryByText(/· Administrador/), null);
  assert.ok(within(added).getByRole('img', { name: locale.pages.activityRecords.permissionGranted }));
  assert.ok(within(removed).getByRole('img', { name: locale.pages.activityRecords.permissionRevoked }));
  assert.equal(within(logSection).getAllByRole('img', { name: locale.pages.activityRecords.permissionGranted }).length, 2);
  assert.equal(within(logSection).queryByText(locale.pages.authorizationAdmin.historyAdded), null);
  assert.equal(within(logSection).queryByText(locale.pages.authorizationAdmin.historyRemoved), null);
  assert.ok(within(reportSection).getByText('Eliminar'));
  assert.equal(within(reportSection).queryByText(locale.pages.authorizationAdmin.historyAdded), null);
  assert.ok(within(dialog).getByText('admin:future:read'));
  assert.ok(within(dialog).getByText('Anterior'));
  assert.ok(within(dialog).getByText('Nuevo'));
  assert.equal(within(dialog).queryByText('admin:log:read_retention'), null);
});

for (const scenario of [
  { name: 'user with context', actor: { type: 'user', name: 'Ana' }, expected: 'Ana', withContext: true },
  { name: 'system without context', actor: { type: 'system' }, expected: locale.pages.activityRecords.system },
  { name: 'unnamed user', actor: { type: 'user', id: 'private-id' }, expected: locale.pages.activityRecords.unknown },
  { name: 'empty user name', actor: { type: 'user', name: '  ' }, expected: locale.pages.activityRecords.unknown },
  { name: 'unavailable detail', actor: { type: 'user', name: 'Lucía' }, expected: 'Lucía', withoutDetail: true },
]) {
  test(`activity detail starts its subtitle with the author: ${scenario.name}`, async context => {
    const dataSources = [];
    context.mock.method(storeHooks, 'useAppSelector', selector =>
      selector === selectNormalizedDataSources ? dataSources : undefined
    );
    const permissions = {
      companyId: 'company-a', status: 'ready',
      permissions: [
        { resource: 'log', action: 'read_roles' },
        { resource: 'log', action: 'read_detail' },
      ],
    };
    context.mock.method(permissionHook, 'useCompanyPermissions', () => permissions);
    const item = {
      id: 'event', companyId: 'company-a', occurredAt: '2026-11-29T12:00:00.000Z',
      category: 'roles', actionCode: 'authorization.policy.updated', result: 'success',
      actor: scenario.actor, entity: { type: 'authorization_policy' }, hasDetails: true,
    };
    const detail = {
      item, detailStatus: 'available',
      context: scenario.withContext ? { dataSource: { type: 'data_source', label: 'Fuente A' }, table: 'Clientes' } : undefined,
      capabilities: { readChanges: true, readTraces: false, restore: false },
    };
    context.mock.method(logApi, 'getLogs', async () => ({
      items: [item], details: scenario.withoutDetail ? {} : { [item.id]: detail }, page: 1, pageSize: 25, total: 1, categories: ['roles'],
    }));
    const view = render(React.createElement(LogsPage));
    fireEvent.click(await view.findByRole('button', { name: locale.pages.activityRecords.details }));
    const dialog = await view.findByRole('dialog');
    const description = document.getElementById(dialog.getAttribute('aria-describedby'));
    assert.ok(description);
    const icons = within(description).getAllByRole('img');
    assert.equal(icons[0].getAttribute('aria-label'), `${locale.pages.activityRecords.actor}: ${scenario.expected}`);
    assert.equal(icons[0].textContent, scenario.expected);
    assert.ok(icons[0].querySelector('.lucide-user-round'));
    if (scenario.withoutDetail) {
      assert.ok(within(dialog).getByRole('alert'));
    }
    if (scenario.withContext) {
      assert.equal(icons[1].getAttribute('aria-label'), `${locale.pages.activityRecords.dataSource}: Fuente A`);
      assert.equal(icons[2].getAttribute('aria-label'), `${locale.pages.activityRecords.table}: Clientes`);
    }
    assert.equal(within(dialog).queryByText('private-id'), null);
  });
}

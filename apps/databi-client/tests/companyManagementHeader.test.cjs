const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');
const { JSDOM } = require('jsdom');
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } });
require('tsconfig-paths').register({ baseUrl: require('node:path').resolve(__dirname, '..'), paths: require('../tsconfig.json').compilerOptions.paths });
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'Event', 'MouseEvent', 'HTMLInputElement', 'DocumentFragment', 'NodeFilter', 'CustomEvent', 'ShadowRoot', 'requestAnimationFrame', 'cancelAnimationFrame']) globalThis[name] = dom.window[name];
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const React = require('react');
const { render, cleanup, fireEvent, waitFor } = require('@testing-library/react');
const hooks = require('../src/hooks/useStore');
const permissions = require('../src/hooks/useCompanyPermissions');
const authorization = require('../src/api/authorizationService');
const companyService = require('../src/api/companyService');
const text = require('../src/i18n').getLocaleTexts().pages.companyManagement;
const Page = require('../src/app/(dashboard)/centro-de-ajustes/gestion-de-empresas/page').default;
const { clearScopedCache } = require('../src/api/scopedCache');
afterEach(() => { cleanup(); clearScopedCache(); });

test('company creation action shares the section heading row', async t => {
  const session = { user: { id: 'owner' }, expiresAt: 'session' };
  t.mock.method(hooks, 'useAppSelector', () => session);
  t.mock.method(hooks, 'useAppDispatch', () => () => {});
  t.mock.method(permissions, 'useCompanyPermissions', () => ({ companyId: null, status: 'idle', hasPermission: () => false }));
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({ isOrganizationOwner: true, canCreateCompany: true, canManageRoles: false, canManageUsers: false, canManageOtherCompanies: false }));
  const view = render(React.createElement(Page));
  const button = await view.findByRole('button', { name: text.createCompany });
  const heading = view.getByRole('heading', { name: text.title });
  assert.equal(heading.parentElement.parentElement.contains(button), true);
});

test('company creation action floats on mobile with an accessible name', async t => {
  t.mock.method(dom.window, 'matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const session = { user: { id: 'owner' }, expiresAt: 'session' };
  t.mock.method(hooks, 'useAppSelector', () => session);
  t.mock.method(hooks, 'useAppDispatch', () => () => {});
  t.mock.method(permissions, 'useCompanyPermissions', () => ({ companyId: null, status: 'idle', hasPermission: () => false }));
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({ isOrganizationOwner: true, canCreateCompany: true, canManageRoles: false, canManageUsers: false, canManageOtherCompanies: false }));
  const view = render(React.createElement(Page));
  const button = await view.findByRole('button', { name: text.createCompany });
  await waitFor(() => assert.ok(button.classList.contains('fixed')));
});

test('required parameters are reached from advanced settings, not a separate tab', async t => {
  const session = { user: { id: 'owner' }, expiresAt: 'session' };
  t.mock.method(hooks, 'useAppSelector', () => session);
  t.mock.method(hooks, 'useAppDispatch', () => () => {});
  t.mock.method(permissions, 'useCompanyPermissions', () => ({
    companyId: 'company', status: 'ready', hasPermission: (_resource, action) => action === 'read' || action === 'manage',
  }));
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({ isOrganizationOwner: false, canCreateCompany: false, canManageRoles: false, canManageUsers: false, canManageOtherCompanies: false }));
  t.mock.method(companyService, 'getCompanyById', async () => ({ _id: 'company', name: 'Empresa', businesses: [] }));
  t.mock.method(companyService, 'getCompanyAdvancedSettings', async () => ({
    settings: { dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC'], baseCurrency: 'CRC', currencyLinks: [], enabledItemTypes: [] }, sources: [], revision: 1,
  }));
  t.mock.method(companyService, 'getCompanyRequiredParameters', async () => []);
  const view = render(React.createElement(Page));
  const profile = await view.findByRole('tab', { name: text.profileTab });
  const advanced = view.getByRole('tab', { name: text.advancedSettings.title });
  assert.equal(view.queryByRole('tab', { name: text.requiredParameters.title }) === null, true);
  fireEvent.keyDown(profile, { key: 'ArrowRight' });
  assert.equal(advanced.getAttribute('aria-selected'), 'true');
  assert.equal(document.activeElement, advanced);
  assert.ok(await view.findByText(text.requiredParameters.title));
});

test('parameter managers without company read permission retain access', async t => {
  const session = { user: { id: 'owner' }, expiresAt: 'session' };
  t.mock.method(hooks, 'useAppSelector', () => session);
  t.mock.method(hooks, 'useAppDispatch', () => () => {});
  t.mock.method(permissions, 'useCompanyPermissions', () => ({
    companyId: 'company', status: 'ready', hasPermission: (resource, action) => resource === 'company_settings' && action === 'manage',
  }));
  t.mock.method(authorization, 'getAccountCapabilities', async () => ({ isOrganizationOwner: false, canCreateCompany: false, canManageRoles: false, canManageUsers: false, canManageOtherCompanies: false }));
  t.mock.method(companyService, 'getCompanyRequiredParameters', async () => []);
  const view = render(React.createElement(Page));
  assert.ok(await view.findByText(text.requiredParameters.title));
  assert.equal(view.queryByText(text.advancedSettings.generalSection), null);
});

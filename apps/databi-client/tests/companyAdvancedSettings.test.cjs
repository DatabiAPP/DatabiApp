const assert = require('node:assert/strict');
const { test, afterEach } = require('node:test');
const { JSDOM } = require('jsdom');
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } });
require('tsconfig-paths').register({ baseUrl: require('node:path').resolve(__dirname, '..'), paths: require('../tsconfig.json').compilerOptions.paths });
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'Event', 'MouseEvent', 'HTMLInputElement', 'DocumentFragment', 'NodeFilter', 'CustomEvent', 'ShadowRoot']) globalThis[name] = dom.window[name];
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
globalThis.cancelAnimationFrame = clearTimeout;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.PointerEvent = dom.window.MouseEvent;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, fireEvent, cleanup, waitFor } = require('@testing-library/react');
const service = require('../src/api/companyService');
const text = require('../src/i18n').getLocaleTexts().pages.companyManagement.advancedSettings;
const Component = require('../src/components/companies/CompanyAdvancedSettingsTab').default;
afterEach(cleanup);
async function choose(view, label, option) {
  fireEvent.keyDown(view.getByRole('combobox', { name: label }), { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: option }));
}
const settings = { dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC', 'USD'], baseCurrency: 'CRC', currencyLinks: [], enabledItemTypes: ['inventory', 'service'] };
const response = { settings, revision: 3, sources: [{ id: 's1', name: 'Sucursal' }] };

test('requires confirmation when the server reports a default CRC source and the base changes to USD', async t => {
  const data = {
    settings: { ...settings, consolidatedCustomer: true }, revision: 3,
    sources: [{ id: 's1', name: 'Sucursal', effectiveHomeCurrency: 'CRC' }],
  };
  let saved;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (options.method === 'PUT') saved = JSON.parse(options.body);
    return { ok: true, status: 200, json: async () => data };
  });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  await choose(view, text.baseCurrency, 'USD');
  fireEvent.click(view.getByRole('button', { name: text.save }));
  assert.equal(saved, undefined);
  fireEvent.click(view.getByLabelText(text.confirmMismatch));
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.equal(saved.confirmMismatches, true));
  assert.equal(Object.hasOwn(saved, 'sourceHomeCurrencies'), false);
});

test('currency settings are grouped separately from source and customer settings', async t => {
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => response);
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  const currencyGroup = await view.findByRole('group', { name: 'Monedas' });
  assert.ok(currencyGroup.contains(view.getByRole('switch', { name: text.multiCurrency })));
  assert.ok(currencyGroup.contains(view.getByRole('combobox', { name: text.baseCurrency })));
  assert.ok(currencyGroup.contains(view.getByRole('button', { name: text.addLink })));
  assert.equal(currencyGroup.contains(view.getByRole('combobox', { name: text.source })), false);
  assert.equal(currencyGroup.contains(view.getByRole('combobox', { name: text.consolidation })), false);
});

test('conflict keeps edits, disables save and offers an explicit reload', async t => {
  const { ApiError } = require('../src/api/apiClient');
  let requests = 0;
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => { requests++; return { settings: { ...settings, consolidatedCustomer: true }, sources: [], revision: 3 }; });
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => {
    saved = payload;
    throw new ApiError('conflict', 409, 'COMPANY_ADVANCED_SETTINGS_STALE');
  });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  await choose(view, text.consolidation, text.no);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.equal(saved.revision, 3);
  assert.equal(saved.consolidatedCustomer, false);
  assert.equal((await view.findByRole('alert')).textContent, text.stale);
  assert.equal(view.getByRole('button', { name: text.save }).disabled, true);
  fireEvent.click(view.getByRole('button', { name: text.reload }));
  await waitFor(() => assert.equal(requests, 2));
});

test('uses saved declaration as fallback and omits it from the payload', async t => {
  const declared = { ...settings, sourceHomeCurrencies: [{ sourceId: 's1', currency: 'USD' }], consolidatedCustomer: true };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: declared, revision: 3, sources: response.sources }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return { settings: declared, revision: 4, sources: response.sources }; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  assert.equal(view.queryByLabelText('Sucursal'), null);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  assert.equal(saved, undefined);
  fireEvent.click(view.getByLabelText(text.confirmMismatch));
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.equal(Object.hasOwn(saved, 'sourceHomeCurrencies'), false);
  assert.equal(saved.confirmMismatches, true);
  assert.equal(saved.revision, 3);
});

test('read only does not expose a save action', async t => {
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => response);
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: false }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  assert.equal(view.queryByRole('button', { name: text.save }), null);
  assert.equal(view.getByRole('combobox', { name: text.baseCurrency }).disabled, true);
});

test('ignores a previous company response after switching company', async t => {
  let resolveA;
  t.mock.method(service, 'getCompanyAdvancedSettings', id => id === 'a' ? new Promise(resolve => { resolveA = resolve; }) : Promise.resolve({ settings, sources: [{ id: 's2', name: 'Otra' }] }));
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  view.rerender(React.createElement(Component, { companyId: 'b', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  resolveA(response);
  await waitFor(() => assert.equal(view.queryByText('Sucursal'), null));
  assert.equal(view.queryByText('Otra'), null);
});

test('picks unique non-base link origins automatically, hides base and used origins, and saves directed links without conversion', async t => {
  const withAllCurrencies = { ...settings, currencies: ['CRC', 'USD', 'EUR'] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: withAllCurrencies, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return { settings: payload, sources: [] }; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  const addButton = view.getByRole('button', { name: text.addLink });
  fireEvent.click(addButton);
  fireEvent.click(addButton);
  assert.equal(addButton.disabled, true);
  const originTriggers = view.getAllByRole('combobox', { name: text.linkFrom });
  assert.equal(originTriggers.length, 2);
  assert.equal(originTriggers[0].textContent, 'USD');
  assert.equal(originTriggers[1].textContent, 'EUR');
  fireEvent.keyDown(originTriggers[1], { key: 'ArrowDown' });
  await view.findByRole('option', { name: 'EUR' });
  assert.equal(view.queryByRole('option', { name: 'CRC' }), null);
  assert.equal(view.queryByRole('option', { name: 'USD' }), null);
  fireEvent.keyDown(view.getByRole('option', { name: 'EUR' }), { key: 'Escape' });
  const targetTriggers = view.getAllByRole('combobox', { name: text.linkTo });
  fireEvent.keyDown(targetTriggers[0], { key: 'ArrowDown' });
  await view.findByRole('option', { name: 'CRC' });
  assert.equal(view.queryByRole('option', { name: 'USD' }), null);
  assert.equal(view.queryByRole('option', { name: 'EUR' }), null);
  fireEvent.keyDown(view.getByRole('option', { name: 'CRC' }), { key: 'Escape' });
  fireEvent.click(view.getAllByRole('button', { name: text.removeLink })[1]);
  fireEvent.keyDown(view.getByRole('combobox', { name: text.linkTo }), { key: 'ArrowDown' });
  await view.findByRole('option', { name: 'EUR' });
  assert.equal(view.queryByRole('option', { name: 'USD' }), null);
  fireEvent.click(view.getByRole('option', { name: 'EUR' }));
  await choose(view, text.consolidation, text.yes);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.deepEqual(saved.currencyLinks, [{ from: 'USD', to: 'EUR' }]);
});

test('changing a base after confirmation requires renewed confirmation', async t => {
  const declared = { ...settings, sourceHomeCurrencies: [{ sourceId: 's1', currency: 'USD' }] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ ...response, settings: declared }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return response; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByLabelText(text.confirmMismatch));
  await choose(view, text.baseCurrency, 'EUR');
  assert.equal(view.getByLabelText(text.confirmMismatch).checked, false);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  assert.equal(saved, undefined);
});

test('server save errors are displayed and leave the form editable', async t => {
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings, sources: [] }));
  t.mock.method(service, 'saveCompanyAdvancedSettings', async () => { throw new Error('offline'); });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  await choose(view, text.consolidation, text.yes);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  assert.equal((await view.findByRole('alert')).textContent, text.saveError);
  assert.equal(view.getByRole('button', { name: text.save }).disabled, false);
});

test('requires confirmation when detected currency differs and omits declarations', async t => {
  const declared = { ...settings, consolidatedCustomer: true, sourceHomeCurrencies: [{ sourceId: 's1', currency: 'CRC' }] };
  const detected = { settings: declared, revision: 3, sources: [{ id: 's1', name: 'Detectada', homeCurrency: 'USD' }] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => detected);
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return detected; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  assert.equal(view.queryByLabelText('Detectada'), null);
  fireEvent.click(view.getByLabelText(text.confirmMismatch));
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.equal(Object.hasOwn(saved, 'sourceHomeCurrencies'), false);
  assert.equal(saved.confirmMismatches, true);
});

test('detected currency takes precedence over a conflicting saved declaration', async t => {
  const declared = { ...settings, consolidatedCustomer: true, sourceHomeCurrencies: [{ sourceId: 's1', currency: 'USD' }] };
  const detected = {
    settings: declared, revision: 3, sources: [{ id: 's1', name: 'Detectada', homeCurrency: 'CRC', effectiveHomeCurrency: 'CRC' }],
  };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => detected);
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return detected; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  assert.equal(view.queryByLabelText(text.confirmMismatch) === null, true);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.equal(Object.hasOwn(saved, 'sourceHomeCurrencies'), false);
  assert.equal(Object.hasOwn(saved, 'confirmMismatches'), false);
  assert.equal(saved.revision, 3);
});

test('does not manufacture declarations when none were returned', async t => {
  const undeclared = { ...response, settings: { ...settings, consolidatedCustomer: true } };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => undeclared);
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return undeclared; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.equal(Object.hasOwn(saved, 'sourceHomeCurrencies'), false);
});

test('service sends flat settings to the company advanced endpoint', async t => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => response };
  });
  await service.saveCompanyAdvancedSettings('company-1', { ...settings, consolidatedCustomer: false, confirmMismatches: true, revision: 3 });
  assert.ok(request.url.endsWith('/companies/company-1/advanced-settings'));
  assert.equal(request.options.method, 'PUT');
  assert.deepEqual(JSON.parse(request.options.body), { ...settings, consolidatedCustomer: false, confirmMismatches: true, revision: 3 });
});

test('shows Desktop and unavailable Online without allowing Online selection', async t => {
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings, sources: [] }));
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  const source = view.getByRole('combobox', { name: text.source });
  assert.equal(source.textContent, text.desktop);
  fireEvent.keyDown(source, { key: 'ArrowDown' });
  assert.equal((await view.findByRole('option', { name: text.online })).getAttribute('aria-disabled'), 'true');
});

test('saves a directed link from an unselected currency to a selected currency', async t => {
  const linked = { ...settings, currencies: ['CRC'], baseCurrency: 'CRC', consolidatedCustomer: true, currencyLinks: [{ from: 'USD', to: 'CRC' }] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: linked, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return { settings: payload, sources: [] }; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.deepEqual(saved.currencyLinks, [{ from: 'USD', to: 'CRC' }]);
});

test('rejects links whose destination is not selected or whose origin is the base currency', async t => {
  const linked = { ...settings, currencies: ['CRC'], baseCurrency: 'CRC', consolidatedCustomer: true, currencyLinks: [{ from: 'EUR', to: 'USD' }] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: linked, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return { settings: payload, sources: [] }; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByRole('button', { name: text.save }));
  assert.equal(saved, undefined);
  assert.equal(view.getByRole('alert').textContent, text.invalidLinks);
  cleanup();

  const baseOriginLinked = { ...settings, currencies: ['CRC', 'USD'], baseCurrency: 'CRC', consolidatedCustomer: true, currencyLinks: [{ from: 'CRC', to: 'USD' }] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: baseOriginLinked, sources: [] }));
  const baseView = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await baseView.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(baseView.getByRole('button', { name: text.save }));
  assert.equal(saved, undefined);
  assert.equal(baseView.getByRole('alert').textContent, text.invalidLinks);
});

test('currency selection opens with the keyboard using the shared Select', async t => {
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings, sources: [] }));
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  const trigger = view.getByRole('combobox', { name: text.baseCurrency });
  assert.equal(trigger.getAttribute('data-slot'), 'select-trigger');
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: 'USD' }));
  assert.equal(trigger.textContent, 'USD');
});

test('legacy consolidation can be restored before saving', async t => {
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return { settings: payload, sources: [] }; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  await choose(view, text.consolidation, text.yes);
  await choose(view, text.consolidation, text.legacy);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  assert.equal(saved, undefined);
  assert.equal(view.getByRole('alert').textContent, text.consolidationRequired);
});

test('link origin can be an unselected currency and hides origin and disallowed destinations', async t => {
  const oneCurrency = { ...settings, currencies: ['CRC'], consolidatedCustomer: true };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: oneCurrency, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => { saved = payload; return { settings: payload, sources: [] }; });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByRole('button', { name: text.addLink }));
  await choose(view, text.linkFrom, 'EUR');
  await choose(view, text.linkFrom, 'USD');
  fireEvent.keyDown(view.getByRole('combobox', { name: text.linkTo }), { key: 'ArrowDown' });
  await view.findByRole('option', { name: 'CRC' });
  assert.equal(view.queryByRole('option', { name: 'EUR' }), null);
  assert.equal(view.queryByRole('option', { name: 'USD' }), null);
  fireEvent.click(view.getByRole('option', { name: 'CRC' }));
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.deepEqual(saved.currencyLinks, [{ from: 'USD', to: 'CRC' }]);
});

test('invokes onSaved with the server response after saving advanced settings', async t => {
  const initial = { ...settings, consolidatedCustomer: true };
  const serverResult = { settings: initial, revision: 4, sources: [{ id: 's1', name: 'Sucursal' }] };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: initial, revision: 3, sources: serverResult.sources }));
  t.mock.method(service, 'saveCompanyAdvancedSettings', async () => serverResult);
  let received;
  const view = render(React.createElement(Component, {
    companyId: 'a',
    canUpdate: true,
    onSaved: result => { received = result; },
  }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.deepEqual(received, serverResult));
});

test('disabling multicurrency and changing base currency keep surviving links intact without blanking selects', async t => {
  const initial = {
    ...settings,
    multiCurrency: true,
    currencies: ['CRC', 'USD', 'EUR'],
    baseCurrency: 'CRC',
    currencyLinks: [
      { from: 'USD', to: 'CRC' },
      { from: 'CRC', to: 'USD' },
      { from: 'EUR', to: 'USD' },
    ],
    consolidatedCustomer: true,
  };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: initial, revision: 3, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => {
    saved = payload;
    return { settings: payload, revision: 4, sources: [] };
  });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  fireEvent.click(view.getByRole('switch', { name: text.multiCurrency }));

  let origins = view.getAllByRole('combobox', { name: text.linkFrom }).map(el => el.textContent);
  let targets = view.getAllByRole('combobox', { name: text.linkTo }).map(el => el.textContent);
  assert.deepEqual(origins, ['USD', 'EUR']);
  assert.deepEqual(targets, ['CRC', 'CRC']);
  assert.equal(view.getByRole('button', { name: text.addLink }).disabled, true);

  await choose(view, text.baseCurrency, 'USD');
  origins = view.getAllByRole('combobox', { name: text.linkFrom }).map(el => el.textContent);
  targets = view.getAllByRole('combobox', { name: text.linkTo }).map(el => el.textContent);
  assert.deepEqual(origins, ['EUR']);
  assert.deepEqual(targets, ['USD']);

  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.deepEqual(saved.currencyLinks, [{ from: 'EUR', to: 'USD' }]);
});

test('changing base currency in multicurrency removes links originating from the new base and saves cleanly in monocurrency with single base', async t => {
  const initial = {
    ...settings,
    multiCurrency: true,
    currencies: ['CRC', 'USD', 'EUR'],
    baseCurrency: 'CRC',
    currencyLinks: [
      { from: 'USD', to: 'CRC' },
      { from: 'EUR', to: 'USD' },
    ],
    consolidatedCustomer: true,
  };
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: initial, revision: 3, sources: [] }));
  let saved;
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => {
    saved = payload;
    return { settings: payload, revision: 4, sources: [] };
  });
  const view = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await view.findByRole('combobox', { name: text.baseCurrency });
  await choose(view, text.baseCurrency, 'USD');
  assert.deepEqual(view.getAllByRole('combobox', { name: text.linkFrom }).map(el => el.textContent), ['EUR']);
  assert.deepEqual(view.getAllByRole('combobox', { name: text.linkTo }).map(el => el.textContent), ['USD']);
  fireEvent.click(view.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(saved));
  assert.deepEqual(saved.currencyLinks, [{ from: 'EUR', to: 'USD' }]);
  cleanup();

  const monoSingle = {
    ...settings,
    multiCurrency: false,
    currencies: ['CRC'],
    baseCurrency: 'CRC',
    currencyLinks: [{ from: 'USD', to: 'CRC' }],
    consolidatedCustomer: true,
  };
  let savedMono;
  t.mock.method(service, 'getCompanyAdvancedSettings', async () => ({ settings: monoSingle, revision: 3, sources: [] }));
  t.mock.method(service, 'saveCompanyAdvancedSettings', async (_id, payload) => {
    savedMono = payload;
    return { settings: payload, revision: 4, sources: [] };
  });
  const monoView = render(React.createElement(Component, { companyId: 'a', canUpdate: true }));
  await monoView.findByRole('combobox', { name: text.baseCurrency });
  await choose(monoView, text.baseCurrency, 'EUR');
  assert.deepEqual(monoView.getAllByRole('combobox', { name: text.linkFrom }).map(el => el.textContent), ['USD']);
  assert.deepEqual(monoView.getAllByRole('combobox', { name: text.linkTo }).map(el => el.textContent), ['EUR']);
  fireEvent.click(monoView.getByRole('button', { name: text.save }));
  await waitFor(() => assert.ok(savedMono));
  assert.ok(savedMono.currencies.includes('EUR'));
  assert.deepEqual(savedMono.currencyLinks, [{ from: 'USD', to: 'EUR' }]);
});

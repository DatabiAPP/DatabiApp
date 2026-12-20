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
dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { Provider } = require('react-redux');
const { store } = require('../src/store/store');
const { render, fireEvent, cleanup, waitFor, act } = require('@testing-library/react');
const StepConnection = require('../src/components/appModals/dataSourceModalComponents/StepConnection').default;
const { DataSourceStatusEnum } = require('@ikxvxn/databi-sharedtypes');
afterEach(cleanup);

const props = {
  selectedProvider: 0, setSelectedProvider() {}, originTypeMap: new Map([[0, 'QuickBooks']]),
  onConnectionStatusChange() {}, connectionStatus: DataSourceStatusEnum.inactive, statusConfig: {},
  connectionUrl: '', onConnectionUrlChange() {}, dataSourceName: '', onDataSourceNameChange() {},
  sourceId: 'source-one', canUpdateCurrency: true,
};

test('connection currency requires confirmation for a mismatch and saves only that source', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, options });
    const body = options.method === 'PUT'
      ? { currency: 'USD', baseCurrency: 'CRC', revision: 5 }
      : { currency: 'CRC', baseCurrency: 'CRC', revision: 4 };
    return { ok: true, status: 200, json: async () => body };
  });

  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, props)));
  const select = await view.findByRole('combobox', { name: 'Moneda local de la fuente' });
  fireEvent.keyDown(select, { key: 'ArrowDown' });
  fireEvent.click(await view.findByRole('option', { name: 'USD' }));
  const save = view.getByRole('button', { name: 'Guardar moneda' });
  fireEvent.click(save);
  assert.equal(requests.filter(request => request.options.method === 'PUT').length, 0);
  fireEvent.click(view.getByLabelText('Confirmo que la moneda de la fuente es diferente de la moneda base.'));
  fireEvent.click(save);
  await waitFor(() => assert.equal(requests.filter(request => request.options.method === 'PUT').length, 1));
  const request = requests.find(entry => entry.options.method === 'PUT');
  assert.match(request.url, /external-dbs\/source-one\/home-currency$/);
  assert.deepEqual(JSON.parse(request.options.body), { currency: 'USD', revision: 4, confirmMismatch: true });
});

test('a late save from another source cannot replace the current source currency', async t => {
  let finishSave;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (options.method === 'PUT') return new Promise(resolve => { finishSave = resolve; });
    const currency = url.includes('source-two') ? 'EUR' : 'CRC';
    return { ok: true, status: 200, json: async () => ({ currency, baseCurrency: currency, revision: 1 }) };
  });
  const element = sourceId => React.createElement(Provider, { store },
    React.createElement(StepConnection, { ...props, sourceId }));
  const view = render(element('source-one'));
  await view.findByRole('combobox', { name: 'Moneda local de la fuente' });
  fireEvent.click(view.getByRole('button', { name: 'Guardar moneda' }));
  await waitFor(() => assert.ok(finishSave));
  view.rerender(element('source-two'));
  await waitFor(() => assert.equal(view.getByRole('combobox', { name: 'Moneda local de la fuente' }).textContent, 'EUR'));
  await act(async () => finishSave({ ok: true, status: 200, json: async () => ({ currency: 'CRC', baseCurrency: 'CRC', revision: 2 }) }));
  assert.equal(view.getByRole('combobox', { name: 'Moneda local de la fuente' }).textContent, 'EUR');
});

test('a stale revision disables saving until the user reloads', async t => {
  let gets = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (options.method === 'PUT') {
      return { ok: false, status: 409, json: async () => ({ error: 'conflict' }) };
    }
    gets++;
    return { ok: true, status: 200, json: async () => ({ currency: 'CRC', baseCurrency: 'CRC', revision: gets }) };
  });
  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, props)));
  await view.findByRole('combobox', { name: 'Moneda local de la fuente' });
  fireEvent.click(view.getByRole('button', { name: 'Guardar moneda' }));
  await view.findByRole('alert');
  assert.equal(view.getByRole('button', { name: 'Guardar moneda' }).disabled, true);
  fireEvent.click(view.getByRole('button', { name: 'Recargar moneda' }));
  await waitFor(() => assert.equal(gets, 2));
  await waitFor(() => assert.equal(view.getByRole('button', { name: 'Guardar moneda' }).disabled, false));
});

test('read-only source permissions do not expose a currency save action', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, status: 200, json: async () => ({ currency: 'CRC', baseCurrency: 'CRC', revision: 1 }),
  }));
  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, { ...props, canUpdateCurrency: false })));
  assert.equal((await view.findByRole('combobox', { name: 'Moneda local de la fuente' })).disabled, true);
  assert.equal(view.queryByRole('button', { name: 'Guardar moneda' }), null);
});

test('a detected currency remains read only even when the source can be edited', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, status: 200, json: async () => ({ currency: 'USD', baseCurrency: 'CRC', revision: 1, detected: true }),
  }));
  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, props)));
  assert.equal((await view.findByRole('combobox', { name: 'Moneda local de la fuente' })).disabled, true);
  assert.ok(view.getByText('Moneda informada por la fuente.'));
  assert.equal(view.queryByRole('button', { name: 'Guardar moneda' }), null);
});

test('default CRC appears without claiming detection or requiring selection', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, status: 200, json: async () => ({ currency: 'CRC', baseCurrency: 'CRC', revision: 0, detected: false }),
  }));
  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, props)));
  assert.equal((await view.findByRole('combobox', { name: 'Moneda local de la fuente' })).textContent, 'CRC');
  assert.equal(view.queryByText('Moneda informada por la fuente.'), null);
  assert.equal(view.queryByText('Moneda local utilizada por esta conexión.'), null);
  assert.equal(view.queryByRole('alert'), null);
});

test('connection name and URL are accessible by their visible labels', () => {
  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, { ...props, sourceId: undefined })));
  assert.ok(view.getByRole('combobox', { name: 'Fuente de origen de datos' }));
  assert.ok(view.getByRole('textbox', { name: 'Nombre de la fuente' }));
  assert.ok(view.getByRole('textbox', { name: 'URL de conexión de base de datos' }));
});

test('a missing source currency is marked invalid and associated with its error', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, status: 200, json: async () => ({ currency: null, baseCurrency: 'CRC', revision: 1 }),
  }));
  const view = render(React.createElement(Provider, { store }, React.createElement(StepConnection, props)));
  const select = await view.findByRole('combobox', { name: 'Moneda local de la fuente' });
  fireEvent.click(view.getByRole('button', { name: 'Guardar moneda' }));
  assert.equal(select.getAttribute('aria-invalid'), 'true');
  assert.equal(select.getAttribute('aria-describedby'), view.getByRole('alert').id);
});

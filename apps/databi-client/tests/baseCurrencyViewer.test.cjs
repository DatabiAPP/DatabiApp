const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const Module = require('node:module');
const { JSDOM } = require('jsdom');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' },
});
require('tsconfig-paths').register({
  baseUrl: path.resolve(__dirname, '..'),
  paths: require('../tsconfig.json').compilerOptions.paths,
});

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { AMOUNT_IN_BASE_CURRENCY_FIELD, TypeOfOriginEnum } = require('@ikxvxn/databi-sharedtypes');
const DataTable = require('../src/components/tableViewer/DataTable').default;

test('DataTable renders amountInBaseCurrency label and distinguishes null from zero', () => {
  const columns = [
    { key: 'Id', label: 'Id Línea', type: 'string' },
    { key: AMOUNT_IN_BASE_CURRENCY_FIELD, label: 'Monto USD', type: 'number' },
  ];
  const data = [
    { Id: '1', [AMOUNT_IN_BASE_CURRENCY_FIELD]: 10 },
    { Id: '2', [AMOUNT_IN_BASE_CURRENCY_FIELD]: 0 },
    { Id: '3', [AMOUNT_IN_BASE_CURRENCY_FIELD]: null },
  ];
  const html = renderToStaticMarkup(
    React.createElement(DataTable, {
      columns,
      data,
      emptyText: 'Sin datos',
      loadingText: 'Cargando',
      boolLabels: { true: 'Sí', false: 'No' },
      pageSize: 10,
      totalItems: 3,
    })
  );
  assert.match(html, /Monto USD/);
  assert.match(html, />10</);
  assert.match(html, />0</);
  assert.match(html, />-</);
});

test('useTableViewer preserves server-provided base currency alias in column header', () => {
  const originalLoad = Module._load;
  const mockState = {
    tableViewer: {
      pendingData: {},
      pendingSchemas: {},
      tableCache: {},
      schemaCache: {
        'db1:InvoiceLineItem': [
          { name: 'Id', type: 'string', isKey: true },
          { name: AMOUNT_IN_BASE_CURRENCY_FIELD, alias: 'Monto USD', type: 'number' },
        ],
      },
      error: null,
    },
    dataSources: { items: [] },
  };
  Module._load = function (request, parent, isMain) {
    if (request === './useStore') {
      return {
        useAppDispatch: () => () => {},
        useAppSelector: (selector) => selector(mockState),
      };
    }
    return originalLoad.apply(this, arguments);
  };

  try {
    delete require.cache[require.resolve('../src/hooks/useTableViewer')];
    const { useTableViewer } = require('../src/hooks/useTableViewer');
    const { render } = require('@testing-library/react');
    let capturedColumns = [];
    function Probe() {
      const result = useTableViewer({
        externalDbId: 'db1',
        tableName: 'InvoiceLineItem',
        sourceKey: TypeOfOriginEnum.quickbooks_desktop,
        limit: 10,
      });
      capturedColumns = result.columns;
      return null;
    }
    render(React.createElement(Probe));
    const col = capturedColumns.find((item) => item.key === AMOUNT_IN_BASE_CURRENCY_FIELD);
    assert.ok(col);
    assert.equal(col.label, 'Monto USD');
    assert.equal(col.type, 'number');
  } finally {
    Module._load = originalLoad;
  }
});

const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node', jsx: 'react-jsx' } });
require('tsconfig-paths').register({ baseUrl: require('node:path').resolve(__dirname, '..'), paths: require('../tsconfig.json').compilerOptions.paths });
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { buildSummaryRows } = require('../src/components/reports/reportViewUtils');
const { filterComparisonRows } = require('../src/components/reports/reportComparisonUtils');
const { buildExportSections } = require('../src/components/reports/reportExportSections');
const { formatExportText, excelNumberFormat } = require('../src/components/reports/export/reportExportFormat');
const PrintTable = require('../src/components/reports/ReportPrintTable').default;
const locale = require('../src/i18n').getLocaleTexts().pages.clientReports;
const columns = [
  { key: 'name', label: 'Nombre', type: 'string' },
  { key: 'currency', label: 'Moneda', type: 'string' },
  { key: 'amount', label: 'Importe', type: 'number', exportFormat: 'currency' },
];
const sectionLabels = { title: 'Reporte', comparison: 'Comparación' };
const summary = {
  label: 'Total', values: {},
  valuesByCurrency: { CRC: { amount: 10 }, USD: { amount: 20 }, EUR: { amount: 30 } },
  homeCurrency: { currency: 'USD', values: { amount: '125' } },
};

test('summary labels follow actual home currency and do not claim a conversion formula', () => {
  for (const currency of ['CRC', 'USD', 'EUR']) {
    const result = buildSummaryRows(columns, { ...summary, homeCurrency: { currency, values: { amount: '125' } } }, ['consolidated']);
    assert.equal(result.length, 1);
    assert.match(result[0].name, new RegExp(currency));
    assert.equal(result[0].currency, currency);
    assert.doesNotMatch(result[0]._summaryDescription, /tipo de cambio|importe usd\s*[×*]/i);
  }
});

test('EUR totals remain selectable, segregated and formatted in print and exports', () => {
  assert.equal(locale.totalOptions.EUR, 'EUR');
  assert.doesNotMatch(locale.totalOptions.consolidated, /CRC/);
  const rows = buildSummaryRows(columns, summary, ['EUR', 'consolidated']);
  assert.deepEqual(rows.map(row => row.currency), ['EUR', 'USD']);
  const printed = renderToStaticMarkup(React.createElement(PrintTable, { columns, rows: [], summary, visibleTotals: ['EUR', 'consolidated'], boolLabels: { true: 'Sí', false: 'No' } }));
  assert.match(printed, /Total \(EUR\)/);
  assert.match(printed, /Total consolidado[^<]*USD/);
  const section = buildExportSections([], summary, null, columns, [], sectionLabels, false, ['EUR', 'consolidated'])[0];
  assert.deepEqual(section.rows.map(row => row.currency), ['EUR', 'USD']);
  assert.match(formatExportText(section.rows[0].amount, 'currency', section.rows[0]), /^€/);
  assert.match(formatExportText(section.rows[1].amount, 'currency', section.rows[1]), /^\$/);
  assert.match(excelNumberFormat('currency', section.rows[0]), /€/);
});

test('comparison consolidated labels and export preserve home currency', () => {
  const comparison = { data: [{ comparisonType: 'row', comparisonLabel: 'A', currency: 'EUR', current_amount: 20, previous_amount: 10, _homeCurrency: { currency: 'EUR', values: { current_amount: '20', previous_amount: '10' } } }] };
  const filtered = filterComparisonRows(comparison, [], '', []);
  const total = filtered.data.find(row => row.homeCurrencySummary);
  assert.match(total.comparisonLabel, /EUR/);
  assert.equal(total.currency, 'EUR');
  assert.doesNotMatch(total._summaryDescription, /CRC|tipo de cambio/i);
  const section = buildExportSections([], null, filtered, [], [
    { key: 'comparisonLabel', label: 'Total' }, { key: 'current_amount', label: 'Actual', exportFormat: 'currency' },
  ], sectionLabels, true, ['consolidated'])[0];
  assert.match(section.rows[0].comparisonLabel, /EUR/);
  assert.match(formatExportText(section.rows[0].current_amount, 'currency', section.rows[0]), /^€/);
});

test('received consolidated comparison uses metadata currency rather than an outdated CRC label', () => {
  const comparison = { data: [{ comparisonType: 'total', comparisonLabel: 'Total consolidado en CRC', homeCurrencySummary: true, currency: 'CRC', current_amount: 999, _summaryDescription: 'CRC × tipo de cambio', _homeCurrency: { currency: 'EUR', values: { current_amount: '12' } } }] };
  const result = filterComparisonRows(comparison, [], '', []);
  assert.equal(result.data[0].currency, 'EUR');
  assert.equal(result.data[0].current_amount, 12);
  assert.match(result.data[0].comparisonLabel, /EUR/);
  assert.doesNotMatch(result.data[0]._summaryDescription, /CRC|tipo de cambio/i);
});

test('home currency column config maps multicurrency reports and omits consolidated-only reports', () => {
  const { getReportHomeCurrencyColumnConfig } = require('../src/components/reports/reportColumnUtils');
  const rows = [{ currency: 'USD', total: 10, _homeCurrency: { currency: 'CRC', values: { total: '5000' } } }];
  assert.deepEqual(getReportHomeCurrencyColumnConfig('invoices', rows), { currency: 'CRC', metricKey: 'total' });
  assert.deepEqual(getReportHomeCurrencyColumnConfig('sales', rows, null, 'customerCurrency'), { currency: 'CRC', metricKey: 'netSales' });
  assert.deepEqual(getReportHomeCurrencyColumnConfig('total-billing', rows), { currency: 'CRC', metricKey: 'total' });
  assert.deepEqual(getReportHomeCurrencyColumnConfig('accounts-receivable-aging', rows), { currency: 'CRC', metricKey: 'totalBalance' });
  assert.equal(getReportHomeCurrencyColumnConfig('sales', rows, null, 'consolidated'), undefined);
  assert.equal(getReportHomeCurrencyColumnConfig('billing-payments-by-customer', rows), undefined);
  assert.equal(getReportHomeCurrencyColumnConfig('customer-list', rows), undefined);
});

test('base currency column displays USD rows using the server base currency symbol and handles unavailable values', () => {
  const { AMOUNT_IN_BASE_CURRENCY_FIELD } = require('@ikxvxn/databi-sharedtypes');
  const { attachReportHomeCurrencyColumnValues, buildReportColumns } = require('../src/components/reports/reportColumnUtils');
  const { calculateLocalSummary } = require('../src/components/reports/reportViewUtils');
  const rows = attachReportHomeCurrencyColumnValues([
    { customerName: 'USD Co', currency: 'USD', total: 10, _homeCurrency: { currency: 'CRC', values: { total: '5000' } } },
    { customerName: 'Missing Co', currency: 'USD', total: 20, _homeCurrency: { currency: 'CRC', values: { total: null }, reasons: { total: 'missing-data' } } },
  ], 'total');
  assert.equal(rows[0][AMOUNT_IN_BASE_CURRENCY_FIELD], 5000);
  assert.equal(rows[1][AMOUNT_IN_BASE_CURRENCY_FIELD], null);

  const report = {
    key: 'invoices',
    name: 'Facturas',
    endpoint: '',
    filters: [],
    columns: [
      { key: 'customerName', label: 'Cliente' },
      { key: 'total', label: 'Total', type: 'number', format: 'currency' },
    ],
  };
  const formatter = new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const builtColumns = buildReportColumns(report, [], formatter, true, { currency: 'CRC', metricKey: 'total' });
  const baseColumn = builtColumns.find(col => col.key === AMOUNT_IN_BASE_CURRENCY_FIELD);
  assert.ok(baseColumn);
  assert.equal(baseColumn.label, 'Monto CRC');
  assert.equal(baseColumn.exportFormat, 'number');
  assert.match(baseColumn.render(rows[0][AMOUNT_IN_BASE_CURRENCY_FIELD], rows[0]), /^₡/);
  assert.equal(baseColumn.render(rows[1][AMOUNT_IN_BASE_CURRENCY_FIELD], rows[1]), locale.unavailableAmount);

  const localSummary = calculateLocalSummary(
    { label: 'Total general', values: {}, valuesByCurrency: { USD: { total: 30 } } },
    rows,
    [...report.columns, { key: AMOUNT_IN_BASE_CURRENCY_FIELD, label: 'Monto CRC', type: 'number' }]
  );
  const summaryRows = buildSummaryRows(builtColumns, localSummary, ['CRC', 'USD', 'consolidated']);
  const usdSummary = summaryRows.find(row => !row.homeCurrencySummary && row.currency === 'USD');
  const consolidatedSummary = summaryRows.find(row => row.homeCurrencySummary);
  assert.equal(usdSummary[AMOUNT_IN_BASE_CURRENCY_FIELD], 5000);
  assert.equal(consolidatedSummary[AMOUNT_IN_BASE_CURRENCY_FIELD], '5000');

  const section = buildExportSections(rows, localSummary, null, builtColumns, [], sectionLabels, false, ['CRC', 'USD', 'consolidated'])[0];
  const exportedConsolidated = section.rows.find(row => row.customerName?.includes('Total consolidado'));
  assert.equal(exportedConsolidated[AMOUNT_IN_BASE_CURRENCY_FIELD], 5000);
  assert.doesNotMatch(formatExportText(exportedConsolidated[AMOUNT_IN_BASE_CURRENCY_FIELD], baseColumn.exportFormat, exportedConsolidated), /\$/);
});

test('base currency column uses dynamic base currency label, preserves acronyms, and sits right after its primary metric', () => {
  const { AMOUNT_IN_BASE_CURRENCY_FIELD, formatBaseCurrencyAmountLabel } = require('@ikxvxn/databi-sharedtypes');
  const { buildReportColumns } = require('../src/components/reports/reportColumnUtils');
  const { toSentenceCase } = require('../src/lib/utils');
  const formatter = new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  for (const code of ['CRC', 'USD', 'EUR']) {
    const label = formatBaseCurrencyAmountLabel(code);
    assert.equal(label, `Monto ${code}`);
    assert.equal(toSentenceCase(label), `Monto ${code}`);
  }

  const cases = [
    {
      key: 'invoices',
      metricKey: 'total',
      columns: [
        { key: 'customerName', label: 'Cliente' },
        { key: 'subtotal', label: 'Subtotal', type: 'number' },
        { key: 'iva', label: 'IVA', type: 'number' },
        { key: 'total', label: 'Total', type: 'number' },
        { key: 'customerHierarchy', label: 'Jerarquía del cliente', type: 'string' },
      ],
      expected: ['currency', 'customerName', 'subtotal', 'iva', 'total', AMOUNT_IN_BASE_CURRENCY_FIELD, 'customerHierarchy'],
    },
    {
      key: 'sales',
      metricKey: 'netSales',
      columns: [
        { key: 'currency', label: 'Moneda' },
        { key: 'customerName', label: 'Cliente' },
        { key: 'netSales', label: 'Monto Venta', type: 'number' },
        { key: 'customerHierarchy', label: 'Jerarquía del cliente', type: 'string' },
      ],
      expected: ['currency', 'customerName', 'netSales', AMOUNT_IN_BASE_CURRENCY_FIELD, 'customerHierarchy'],
    },
    {
      key: 'total-billing',
      metricKey: 'total',
      columns: [
        { key: 'date', label: 'Fecha' },
        { key: 'number', label: 'Número' },
        { key: 'customer', label: 'Cliente' },
        { key: 'subtotal', label: 'Facturas', type: 'number' },
        { key: 'iva', label: 'Notas de crédito', type: 'number' },
        { key: 'total', label: 'Total', type: 'number' },
        { key: 'customerHierarchy', label: 'Jerarquía del cliente', type: 'string' },
      ],
      expected: ['currency', 'date', 'number', 'customer', 'subtotal', 'iva', 'total', AMOUNT_IN_BASE_CURRENCY_FIELD, 'customerHierarchy'],
    },
    {
      key: 'accounts-receivable-aging',
      metricKey: 'totalBalance',
      columns: [
        { key: 'customer', label: 'Cliente' },
        { key: 'invoices', label: 'Facturas' },
        { key: 'totalAmount', label: 'Monto total', type: 'number' },
        { key: 'totalPayments', label: 'Pagos totales', type: 'number' },
        { key: 'totalBalance', label: 'Saldo total', type: 'number' },
        { key: 'customerHierarchy', label: 'Jerarquía del cliente', type: 'string' },
      ],
      expected: ['currency', 'customer', 'invoices', 'totalAmount', 'totalPayments', 'totalBalance', AMOUNT_IN_BASE_CURRENCY_FIELD, 'customerHierarchy'],
    },
  ];

  for (const item of cases) {
    const built = buildReportColumns(
      { key: item.key, name: item.key, endpoint: '', filters: [], columns: item.columns },
      [],
      formatter,
      true,
      { currency: 'CRC', metricKey: item.metricKey }
    );
    assert.deepEqual(built.map(col => col.key), item.expected, item.key);
    assert.equal(built.find(col => col.key === AMOUNT_IN_BASE_CURRENCY_FIELD)?.label, 'Monto CRC');
  }
});

test('all-null base currency values stay unavailable in summaries instead of becoming zero', () => {
  const { AMOUNT_IN_BASE_CURRENCY_FIELD } = require('@ikxvxn/databi-sharedtypes');
  const { attachReportHomeCurrencyColumnValues, buildReportColumns } = require('../src/components/reports/reportColumnUtils');
  const { calculateLocalSummary } = require('../src/components/reports/reportViewUtils');
  const formatter = new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rows = attachReportHomeCurrencyColumnValues([
    { customerName: 'Missing Co', currency: 'USD', total: 20, _homeCurrency: { currency: 'CRC', values: { total: null }, reasons: { total: 'missing-data' } } },
  ], 'total');
  const report = {
    key: 'invoices',
    name: 'Facturas',
    endpoint: '',
    filters: [],
    columns: [
      { key: 'customerName', label: 'Cliente' },
      { key: 'total', label: 'Total', type: 'number', format: 'currency' },
    ],
  };
  const builtColumns = buildReportColumns(report, [], formatter, true, { currency: 'CRC', metricKey: 'total' });
  const baseColumn = builtColumns.find(col => col.key === AMOUNT_IN_BASE_CURRENCY_FIELD);
  const localSummary = calculateLocalSummary(
    { label: 'Total general', values: {}, valuesByCurrency: { USD: { total: 20 } } },
    rows,
    [...report.columns, { key: AMOUNT_IN_BASE_CURRENCY_FIELD, label: 'Monto CRC', type: 'number' }]
  );
  const summaryRows = buildSummaryRows(builtColumns, localSummary, ['CRC', 'USD', 'consolidated']);
  const usdSummary = summaryRows.find(row => !row.homeCurrencySummary && row.currency === 'USD');
  assert.equal(usdSummary[AMOUNT_IN_BASE_CURRENCY_FIELD], '-');
  assert.equal(baseColumn.render(usdSummary[AMOUNT_IN_BASE_CURRENCY_FIELD], usdSummary), locale.unavailableAmount);
});

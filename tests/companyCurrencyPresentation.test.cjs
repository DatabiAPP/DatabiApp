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

import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReportComparisonResponse } from '../src/api/reportServices';
import { filterComparisonRows } from '../src/components/reports/reportComparisonUtils';
import { buildComparisonColumns, buildMultiComparisonResponse } from '../src/components/reports/reportColumnUtils';
import { buildExportSections } from '../src/components/reports/reportExportSections';
import { applyLocalFilters } from '../src/components/reports/reportViewUtils';
import type { TableColumn } from '../src/types/tableViewer';

const periods = {
  current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
  previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
};
const columns: TableColumn[] = [
  { key: 'comparisonLabel', label: 'Comparacion' },
  { key: 'currency', label: 'Moneda' },
  { key: 'current_total', label: 'Total actual', type: 'number', exportFormat: 'currency' },
  { key: 'previous_total_2025', label: 'Total 2025', type: 'number', exportFormat: 'currency' },
];
const detail = (name: string, currency: string, current: number, previous: number) => ({
  comparisonType: 'row',
  comparisonLabel: name,
  currency,
  filterValues: { customer: name, location: { provincia: 'San Jose' } },
  current_total: current,
  previous_total_2025: previous,
  change_total_2025: current - previous,
  changePercent_total_2025: previous ? ((current - previous) / previous) * 100 : null,
});
const comparison: ReportComparisonResponse = {
  periods,
  data: [
    { ...detail('Total', 'CRC', 150, 125), comparisonType: 'total' },
    { ...detail('Total', 'USD', 30, 0), comparisonType: 'total' },
    detail('Ana', 'CRC', 100, 50),
    detail('Beto', 'CRC', 50, 75),
    detail('Carla', 'USD', 30, 0),
  ],
};

test('normal report keeps using the existing column filters', () => {
  assert.deepEqual(applyLocalFilters(
    [{ customer: 'Ana', total: 100 }, { customer: 'Beto', total: 50 }],
    { filters: [{ key: 'total', operator: 'greaterThan', value: '75' }], search: '' }
  ), [{ customer: 'Ana', total: 100 }]);
});

test('comparison applies descriptive filters and recalculates totals', () => {
  const result = filterComparisonRows(comparison, [
    { key: 'customer', operator: 'equals', value: 'Ana' },
  ], '', columns);
  assert.equal(result?.data.length, 2);
  assert.equal(result?.data[0].current_total, 100);
  assert.equal(result?.data[0].previous_total_2025, 50);
  assert.equal(result?.data[0].changePercent_total_2025, 100);
  assert.equal(result?.data[1].comparisonLabel, 'Ana');
});

test('comparison supports nested parameters and numeric filters together with search', () => {
  const result = filterComparisonRows(comparison, [
    { key: 'location.provincia', operator: 'contains', value: 'san jose' },
    { key: 'current_total', operator: 'between', value: '90', secondValue: '110' },
  ], 'ana', columns);
  assert.equal(result?.data.length, 2);
  assert.equal(result?.data[1].comparisonLabel, 'Ana');
});

test('comparison filters historical values, negative changes and null percentages', () => {
  const result = filterComparisonRows(comparison, [
    { key: 'change_total_2025', operator: 'lessThan', value: '0' },
  ], '', columns);
  assert.equal(result?.data[1].comparisonLabel, 'Beto');
  assert.equal(result?.data[0].change_total_2025, -25);
  const zeroBase = filterComparisonRows(comparison, [], 'Carla', columns);
  assert.equal(zeroBase?.data[0].changePercent_total_2025, null);
  const definedPercentages = filterComparisonRows(comparison, [
    { key: 'changePercent_total_2025', operator: 'lessThanOrEqual', value: '0' },
  ], '', columns);
  assert.deepEqual(
    definedPercentages?.data.filter((row) => row.comparisonType === 'row').map((row) => row.comparisonLabel),
    ['Beto']
  );
});

test('search uses visible comparison columns, not hidden source metadata', () => {
  assert.equal(filterComparisonRows(comparison, [], 'San Jose', columns)?.data.length, 0);
  assert.equal(filterComparisonRows(comparison, [], 'USD', columns)?.data.length, 2);
});

test('no filters preserve the response and an empty search result stays empty', () => {
  assert.equal(filterComparisonRows(comparison, [], ' ', columns), comparison);
  assert.equal(filterComparisonRows(comparison, [], 'not-found', columns)?.data.length, 0);
});

test('combining years preserves fields required by advanced filters', () => {
  const row = { ...detail('Ana', 'CRC', 100, 50), previous_total: 50 };
  const merged = buildMultiComparisonResponse([
    { year: 2025, result: { periods, data: [row] } },
  ]);
  assert.deepEqual(merged?.data[0].filterValues, row.filterValues);
  assert.equal(merged?.data[0].previous_total_2025, 50);
});

test('comparison filter columns are available before applying the comparison', () => {
  const report = {
    key: 'test', name: 'Test', endpoint: '/reports/test/run', filters: [],
    columns: [{ key: 'total', label: 'Total', type: 'number' }],
  };
  const result = buildComparisonColumns(
    report, null,
    { comparison: 'Comparison', currentPeriod: 'Current', previousPeriod: 'Previous', change: 'Change', changePercent: '%' },
    new Intl.NumberFormat('es-CR'), undefined, [2025, 2024]
  );
  assert.ok(result.some((column) => column.key === 'previous_total_2024'));
  assert.ok(result.some((column) => column.key === 'changePercent_total_2025'));
});

test('empty comparisons never export the hidden normal report', () => {
  const sections = buildExportSections(
    [{ total: 999 }], null, { periods, data: [] },
    [{ key: 'total', label: 'Original' }], columns,
    { title: 'Original', comparison: 'Comparison' }, true
  );
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, 'Comparison');
  assert.deepEqual(sections[0].rows, []);
});

test('exported comparison rows omit metadata used only for local filtering', () => {
  const sections = buildExportSections(
    [], null, comparison, [], columns,
    { title: 'Original', comparison: 'Comparison' }, true
  );
  assert.equal(sections[0].rows[2].comparisonLabel, 'Ana');
  assert.equal(sections[0].rows[2].currency, 'CRC');
  assert.ok(!('filterValues' in sections[0].rows[2]));
});

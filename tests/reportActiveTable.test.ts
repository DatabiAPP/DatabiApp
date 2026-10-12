import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReportComparisonResponse } from '../src/api/reportServices';
import { filterComparisonRows } from '../src/components/reports/reportComparisonUtils';
import {
  buildComparisonColumns,
  buildMultiComparisonResponse,
  buildReportColumns,
  buildPivotReport,
  buildReportGroupingOptions,
} from '../src/components/reports/reportColumnUtils';
import { mapReportAliases } from '../src/components/reports/reportCatalogUtils';
import { buildExportSections } from '../src/components/reports/reportExportSections';
import { applyLocalFilters } from '../src/components/reports/reportViewUtils';
import type { TableColumn } from '../src/types/tableViewer';
import { hasLogicalOperation, toSentenceCase } from '../src/lib/utils';
import { getLocaleTexts } from '../src/i18n';

test('report dialogs have localized labels and actions', () => {
  const labels = getLocaleTexts().pages.clientReports;
  for (const key of [
    'savedConfiguration', 'savedReport', 'savedDateRange', 'savedCurrency',
    'savedAdvancedFilters', 'viewSavedTemplates', 'createTemplateFromCurrent',
    'viewGeneratedReports', 'actionsMenu', 'reportsMenu', 'saveAs',
    'reportFileFailureDetails', 'reportFileName', 'generateFileTitle',
    'generateFileDescription', 'generateFile', 'confirmGenerateFile', 'saveTemplateTitle',
    'templateName', 'templateNamePlaceholder', 'confirmLoadTemplate',
    'confirmDeleteTemplate', 'saveWithDifferentName', 'loadTemplate', 'deleteTemplate',
    'close', 'applyFilters',
  ] as const) {
    assert.ok(labels[key].trim(), `${key} must have visible text`);
  }
  assert.equal(labels.actionsMenu, 'Más acciones');
  assert.equal(labels.saveTemplateTitle, 'Crear plantilla');
  assert.equal(labels.loadTemplateTitle, 'Cargar plantilla');
  assert.equal(labels.saveTemplate, 'Crear');
  assert.equal(labels.saveTemplateDescription, 'Guarda los distintos filtros seleccionados para reutilizarlos en el futuro');
  assert.equal(labels.loadTemplateDescription, 'Carga la configuración de la plantilla para generar su reporte');
  assert.equal(labels.generateFileTitle, 'Generar archivo de reporte');
  assert.equal(labels.generateFileDescription, 'Genere un archivo de reporte según la configuración seleccionada');
  assert.equal(labels.confirmGenerateFile, 'Generar');
  assert.equal(labels.savedConfiguration, 'Configuración seleccionada');
  assert.equal(labels.savedReport, 'Nombre del reporte');
  assert.equal(labels.close, 'Cerrar');
  assert.equal(labels.applyFilters, 'Aplicar filtros');
  assert.match(getLocaleTexts().common.confirmModal.deleteDescription, /Esta acción no se puede deshacer/);
});

test('table headers use sentence case and preserve uppercase acronyms', () => {
  assert.equal(toSentenceCase('Facturación de Notas de Crédito'), 'Facturación de notas de crédito');
  assert.equal(toSentenceCase('Σ(Notas de Crédito)'), 'Σ(Notas de crédito)');
  assert.equal(toSentenceCase('iva en usd'), 'Iva en usd');
  assert.equal(toSentenceCase('IVA en USD'), 'IVA en USD');
});

const periods = {
  current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
  previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
};

test('grouping options preserve parameters, exclude numeric measures and localize currency', () => {
  const report = {
    key: 'sales',
    name: 'Sales',
    endpoint: '',
    filters: [],
    parameters: [{ key: 'customer', name: 'Cliente', type: 'string', tableName: 'Invoice' }],
    columns: [
      { key: 'customer', label: 'Cliente' },
      { key: 'region', label: 'Region' },
      { key: 'netSales', label: 'Ventas', type: 'numeric_continuous' },
    ],
  };
  const options = buildReportGroupingOptions(report, [{ currency: 'USD' }], 'Currency');
  assert.deepEqual(
    options.map((option) => option.key),
    ['customer', 'region', 'currency']
  );
  assert.equal(options.at(-1)?.name, 'Currency');
  assert.deepEqual(
    buildReportGroupingOptions(report, [], 'Currency').map((option) => option.key),
    ['customer', 'region']
  );
  assert.equal(
    buildReportGroupingOptions(
      { ...report, columns: [...report.columns, { key: 'currency', label: 'Moneda' }] },
      [{ currency: 'USD' }],
      'Currency'
    ).filter((option) => option.key === 'currency').length,
    1
  );
});

test('composite operands stay visible when also listed as grouping parameters', () => {
  const report = mapReportAliases(
    {
      key: 'sales',
      name: 'Sales',
      endpoint: '',
      filters: [],
      parameters: ['invoiceBilling', 'salesReceiptBilling', 'creditMemoBilling'].map((key) => ({
        key,
        name: key,
        type: 'number',
        tableName: 'Invoice',
      })),
      columns: [
        {
          key: 'invoiceBilling',
          label: 'Invoices',
          type: 'number',
          logicalExpression: 'sum(Invoice.invoiceBilling)',
        },
        {
          key: 'salesReceiptBilling',
          label: 'Receipts',
          type: 'number',
          logicalExpression: 'sum(SalesReceipt.salesReceiptBilling)',
        },
        {
          key: 'creditMemoBilling',
          label: 'Credits',
          type: 'number',
          logicalExpression: 'sum(CreditMemo.creditMemoBilling)',
        },
        {
          key: 'netSales',
          label: 'Net sales',
          type: 'number',
          logicalExpression:
            'sum(Invoice.invoiceBilling) + sum(SalesReceipt.salesReceiptBilling) - sum(CreditMemo.creditMemoBilling)',
          dependsOn: ['invoiceBilling', 'salesReceiptBilling', 'creditMemoBilling'],
        },
      ],
    },
    {
      columns: {
        invoiceBilling: 'Facturas',
        salesReceiptBilling: 'Recibos de venta',
        creditMemoBilling: 'Notas de crédito',
      },
      formulaOperands: {
        invoiceBilling: 'Facturas',
        salesReceiptBilling: 'Recibos de Venta',
        creditMemoBilling: 'Notas de Crédito',
      },
      aggregateColumns: ['invoiceBilling', 'salesReceiptBilling', 'creditMemoBilling'],
    }
  );
  const result = buildReportColumns(report, [], new Intl.NumberFormat('es-CR'), true);
  assert.deepEqual(
    result.map((column) => column.key),
    ['currency', 'invoiceBilling', 'salesReceiptBilling', 'creditMemoBilling', 'netSales']
  );
  assert.equal(result[1].label, 'Σ(Facturas)');
  assert.equal(result[1].logicalExpression, undefined);
  assert.equal(result[2].label, 'Σ(Recibos de Venta)');
  assert.equal(result[3].label, 'Σ(Notas de Crédito)');
  assert.equal(
    result[4].logicalExpression,
    'Σ(Facturas) + Σ(Recibos de Venta) - Σ(Notas de Crédito)'
  );
});

test('jargon headers keep their name without an aggregate tooltip', () => {
  const report = mapReportAliases(
    {
      key: 'billing',
      name: 'Billing',
      endpoint: '',
      filters: [],
      columns: [
        {
          key: 'subtotal',
          label: 'Subtotal',
          type: 'number',
          logicalExpression: 'sum(Invoice.invoiceBilling)',
        },
      ],
    },
    { formulaOperands: { invoiceBilling: 'Facturas' } }
  );
  assert.equal(report.columns?.[0].label, 'Subtotal');
  assert.equal(report.columns?.[0].logicalExpression, undefined);
});

test('direct amount aliases do not have a formula tooltip', () => {
  assert.equal(hasLogicalOperation('TotalAmount'), false);
  assert.equal(hasLogicalOperation('(TotalAmount)'), false);
  assert.equal(hasLogicalOperation(undefined), false);
  assert.equal(hasLogicalOperation('Subtotal + SalesTaxTotal'), true);
});

test('pivot totals retain separate currency dimensions', () => {
  const result = buildPivotReport(
    [
      { currency: 'CRC', category: 'A', amount: 100 },
      { currency: 'USD', category: 'A', amount: 10 },
      { currency: 'CRC', category: 'A', amount: 50 },
    ],
    { key: 'category', label: 'Category' },
    [{ key: 'currency', label: 'Moneda' }],
    [{ key: 'amount', label: 'Amount', type: 'number' }],
    '-',
    'Total',
    'sum',
    false,
    new Intl.NumberFormat('es-CR')
  );
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows.find((row) => row.currency === 'CRC')?.pivot_A_amount, 150);
  assert.equal(result.rows.find((row) => row.currency === 'USD')?.pivot_A_amount, 10);
});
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
  assert.deepEqual(
    applyLocalFilters(
      [
        { customer: 'Ana', total: 100 },
        { customer: 'Beto', total: 50 },
      ],
      { filters: [{ key: 'total', operator: 'greaterThan', value: '75' }], search: '' }
    ),
    [{ customer: 'Ana', total: 100 }]
  );
});

test('comparison applies descriptive filters and recalculates totals', () => {
  const result = filterComparisonRows(
    comparison,
    [{ key: 'customer', operator: 'equals', value: 'Ana' }],
    '',
    columns
  );
  assert.equal(result?.data.length, 2);
  assert.equal(result?.data[0].current_total, 100);
  assert.equal(result?.data[0].previous_total_2025, 50);
  assert.equal(result?.data[0].changePercent_total_2025, 100);
  assert.equal(result?.data[1].comparisonLabel, 'Ana');
});

test('comparison supports nested parameters and numeric filters together with search', () => {
  const result = filterComparisonRows(
    comparison,
    [
      { key: 'location.provincia', operator: 'contains', value: 'san jose' },
      { key: 'current_total', operator: 'between', value: '90', secondValue: '110' },
    ],
    'ana',
    columns
  );
  assert.equal(result?.data.length, 2);
  assert.equal(result?.data[1].comparisonLabel, 'Ana');
});

test('comparison filters historical values, negative changes and null percentages', () => {
  const result = filterComparisonRows(
    comparison,
    [{ key: 'change_total_2025', operator: 'lessThan', value: '0' }],
    '',
    columns
  );
  assert.equal(result?.data[1].comparisonLabel, 'Beto');
  assert.equal(result?.data[0].change_total_2025, -25);
  const zeroBase = filterComparisonRows(comparison, [], 'Carla', columns);
  assert.equal(zeroBase?.data[0].changePercent_total_2025, null);
  const definedPercentages = filterComparisonRows(
    comparison,
    [{ key: 'changePercent_total_2025', operator: 'lessThanOrEqual', value: '0' }],
    '',
    columns
  );
  assert.deepEqual(
    definedPercentages?.data
      .filter((row) => row.comparisonType === 'row')
      .map((row) => row.comparisonLabel),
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
  const merged = buildMultiComparisonResponse([{ year: 2025, result: { periods, data: [row] } }]);
  assert.deepEqual(merged?.data[0].filterValues, row.filterValues);
  assert.equal(merged?.data[0].previous_total_2025, 50);
});

test('comparison filter columns are available before applying the comparison', () => {
  const report = {
    key: 'test',
    name: 'Test',
    endpoint: '/reports/test/run',
    filters: [],
    columns: [{ key: 'total', label: 'Total', type: 'number' }],
  };
  const result = buildComparisonColumns(
    report,
    null,
    {
      comparison: 'Comparison',
      currentPeriod: 'Current',
      previousPeriod: 'Previous',
      change: 'Change',
      changePercent: '%',
    },
    new Intl.NumberFormat('es-CR'),
    undefined,
    [2025, 2024]
  );
  assert.ok(result.some((column) => column.key === 'previous_total_2024'));
  assert.ok(result.some((column) => column.key === 'changePercent_total_2025'));
});

test('empty comparisons never export the hidden normal report', () => {
  const sections = buildExportSections(
    [{ total: 999 }],
    null,
    { periods, data: [] },
    [{ key: 'total', label: 'Original' }],
    columns,
    { title: 'Original', comparison: 'Comparison' },
    true
  );
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, 'Comparison');
  assert.deepEqual(sections[0].rows, []);
});

test('exported comparison rows omit metadata used only for local filtering', () => {
  const sections = buildExportSections(
    [],
    null,
    comparison,
    [],
    columns,
    { title: 'Original', comparison: 'Comparison' },
    true
  );
  assert.equal(sections[0].rows[2].comparisonLabel, 'Ana');
  assert.equal(sections[0].rows[2].currency, 'CRC');
  assert.ok(!('filterValues' in sections[0].rows[2]));
});

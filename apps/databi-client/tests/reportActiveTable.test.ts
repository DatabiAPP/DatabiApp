import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReportPrintTable from '../src/components/reports/ReportPrintTable';
import type { ReportComparisonResponse, ReportSummary } from '../src/api/reportServices';
import { filterComparisonRows } from '../src/components/reports/reportComparisonUtils';
import { createReportAmountFormatter } from '../src/components/reports/reportNumberFormat';
import {
  buildComparisonColumns,
  buildMultiComparisonResponse,
  buildReportColumns,
  buildPivotReport,
  buildReportGroupingOptions,
  getDefaultHiddenReportColumnKeys,
} from '../src/components/reports/reportColumnUtils';
import {
  filterReportCatalog,
  getReportFieldLabel,
  buildReportConfigurationSummary,
  restoreReportTemplateConfiguration,
  sanitizeReportTemplateFilters,
  getReportSummaryFieldLabel,
  mapReportAliases,
} from '../src/components/reports/reportCatalogUtils';
import { reportsSchema, reportCategoryKeys } from '../src/config/reportsSchema';
import {
  defaultTablesByExternalDb,
  getTableAliasesForOrigin,
  getModelAliasEntry,
  getReportTexts,
  normalizeReportViewConfiguration,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import { buildExportSections } from '../src/components/reports/reportExportSections';
import {
  applyLocalFilters,
  buildLocalReportRows,
  calculateLocalSummary,
  getGroupColumnKey,
  getRowValue,
  getReportFilterValues,
  buildSummaryRows,
  rankReportRows,
  getReportVisibleRows,
  filterReportTotalRows,
} from '../src/components/reports/reportViewUtils';
import {
  validateReportFilter,
  normalizeReportViewConfiguration as normalizeAdvancedConfiguration,
} from '../src/app/validators/clientReportValidation';
import type { TableColumn } from '../src/types/tableViewer';
import { hasLogicalOperation, toSentenceCase } from '../src/lib/utils';
import { getLocaleTexts } from '../src/i18n';
import { getFieldAliasForSource, getParamAliasForSource } from '../src/i18n/sourceAliases';

test('el cliente reutiliza el vocabulario compartido de reportes', () => {
  const labels = getLocaleTexts().pages.clientReports;
  const texts = getReportTexts('es');
  assert.equal(labels.reportAliases, texts.reportAliases);
  assert.equal(
    labels.consolidatedHomeCurrencyApproximateCalculation,
    texts.consolidatedHomeCurrencyApproximateCalculation
  );
  assert.equal(labels.consolidatedHomeCurrency, texts.consolidatedHomeCurrency);
});

test('las categorías de reportes clasifican clientes y artículos por clave de reporte', () => {
  const reports = [
    { key: 'sales', name: 'Ventas', endpoint: '', filters: [] },
    { key: 'item-list', name: 'Listado de artículos', endpoint: '', filters: [] },
    { key: 'items-without-sales', name: 'Artículos sin ventas', endpoint: '', filters: [] },
  ];

  assert.deepEqual(reportCategoryKeys, ['clients', 'articles', 'providers']);
  assert.deepEqual(
    filterReportCatalog(reports, reportsSchema.clients.reportKeys).map(({ key }) => key),
    ['sales']
  );
  assert.deepEqual(
    filterReportCatalog(reports, reportsSchema.articles.reportKeys).map(({ key }) => key),
    ['item-list', 'items-without-sales']
  );
  assert.equal(getLocaleTexts().pages.reports.availableReports.clients.title, 'Clientes - Ventas');
  assert.equal(getLocaleTexts().pages.reports.availableReports.articles.title, 'Artículos');
  assert.equal(
    getLocaleTexts().pages.reports.availableReports.providers.title,
    'Proveedores - Compras'
  );
});

test('No Ventas y Facturación Pagos localizan los encabezados del catálogo', () => {
  const aliases = getLocaleTexts().pages.clientReports.reportAliases;
  for (const [key, columns, expected] of [
    ['customers-without-sales',
      ['alias', 'customerName', 'lastPurchaseDate', 'lastPurchaseAmount'],
      ['Alias', 'Cliente', 'Última compra', 'Monto última compra']],
    ['items-without-sales',
      ['code', 'description', 'lastSaleDate', 'lastSaleQuantity', 'lastPurchaseDate', 'lastPurchaseQuantity'],
      ['Código', 'Descripción', 'Fecha última venta', 'Cantidad última venta', 'Fecha última compra', 'Cantidad última compra']],
    ['billing-payments-by-customer',
      ['customer', 'totalBilling', 'paymentsReceived', 'paymentRelationPercentage'],
      ['Cliente', 'Monto facturado', 'Monto pagado', 'Tasa pagos']],
  ] as const) {
    const localized = mapReportAliases({
      key, name: key, endpoint: '', filters: [],
      columns: columns.map(column => ({ key: column, label: column })),
    }, aliases[key]);
    assert.deepEqual(localized.columns?.map(column => column.label), [...expected]);
  }
});

test('el formato de cifras se aplica al render de importes sin modificar el total exportado', () => {
  const report = {
    key: 'invoices',
    name: 'Facturas',
    endpoint: '/reports/invoices/run',
    filters: [],
    columns: [{ key: 'total', label: 'Total', type: 'number' }],
  } satisfies Parameters<typeof buildReportColumns>[0];
  const row = { currency: 'CRC', total: -9000.5 };
  for (const [format, display] of [
    ['whole', '₡-9\u00a0001'],
    ['accounting', '(₡9\u00a0000,50)'],
    ['whole-accounting', '(₡9\u00a0001)'],
  ] as const) {
    const columns = buildReportColumns(report, [], createReportAmountFormatter(format));
    assert.equal(columns[0].render?.(row.total, row), display);
    const [section] = buildExportSections([row], null, null, columns, [], {
      title: 'Facturas', comparison: '',
    });

    assert.equal(section.rows[0].total, -9000.5);
  }
});

test('la escala cambia importes, no cantidades ni porcentajes y conserva los valores exportados', () => {
  const report = {
    key: 'items', name: 'Artículos', endpoint: '', filters: [],
    columns: [
      { key: 'price', label: 'Precio', type: 'number', format: 'currency' },
      { key: 'quantity', label: 'Cantidad', type: 'number', format: 'number' },
      { key: 'rate', label: 'Tasa', type: 'number', format: 'percent' },
    ],
  } satisfies Parameters<typeof buildReportColumns>[0];
  const row = { currency: 'CRC', price: 1250000, quantity: 3000, rate: 10 };
  const formatter = createReportAmountFormatter('standard', 'millions');
  const columns = buildReportColumns(report, [], formatter);
  assert.equal(columns[0].render?.(row.price, row), '₡1,25');
  const wholeAccountingColumns = buildReportColumns(report, [], createReportAmountFormatter('whole-accounting', 'millions'));
  assert.equal(wholeAccountingColumns[0].render?.(-1250000, row), '(₡1)');
  assert.equal(columns[1].render, undefined);
  assert.equal(columns[2].render?.(row.rate, row), '10.00%');
  const [section] = buildExportSections([row], null, null, columns, [], { title: 'Artículos', comparison: '' });
  assert.equal(section.rows[0].price, 1250000);
  const pivot = buildPivotReport(
    [{ ...row, segment: 'A' }], { key: 'segment', label: 'Segmento' }, [], report.columns,
    'Sin grupo', 'Total', 'sum', false, formatter
  );
  const amount = pivot.columns.find(column => column.key === 'pivot_A_price');
  const quantity = pivot.columns.find(column => column.key === 'pivot_A_quantity');
  assert.equal(amount?.render?.(1250000, row), '₡1,25');
  assert.equal(quantity?.render?.(3000, row), '3\u00a0000,00');
  assert.equal(quantity?.exportFormat, 'number');
});

test('total visibility independently selects currency and consolidated rows without hiding details', () => {
  const rows = [
    { rowType: 'summary', currency: 'CRC', total: 10 },
    { rowType: 'summary', currency: 'USD', total: 20 },
    { rowType: 'summary', currency: 'CRC', homeCurrencySummary: true, total: '10010' },
    { rowType: 'subtotal', currency: 'CRC', total: 5 },
    { currency: 'USD', total: 3 },
  ];
  assert.deepEqual(filterReportTotalRows(rows, []), rows.slice(3));
  assert.deepEqual(filterReportTotalRows(rows, ['CRC']), [rows[0], ...rows.slice(3)]);
  assert.deepEqual(filterReportTotalRows(rows, ['USD']), [rows[1], ...rows.slice(3)]);
  assert.deepEqual(filterReportTotalRows(rows, ['consolidated']), rows.slice(2));
  assert.deepEqual(filterReportTotalRows(rows, ['CRC', 'USD', 'consolidated']), rows);
  assert.equal(rows.length, 5);
  const comparisonRows = rows.slice(0, 3).map(({ rowType, ...row }) => ({ ...row, comparisonType: 'total' }));
  assert.deepEqual(filterReportTotalRows(comparisonRows, []), []);
  assert.deepEqual(filterReportTotalRows(comparisonRows, ['USD', 'consolidated']), comparisonRows.slice(1));
});

test('selected totals stay consistent in table rows, print and export', () => {
  const columns: TableColumn[] = [
    { key: 'customer', label: 'Cliente', type: 'string' },
    { key: 'total', label: 'Total', type: 'number' },
  ];
  const summary: ReportSummary = {
    label: 'Total', values: {},
    valuesByCurrency: { CRC: { total: 10 }, USD: { total: 20 } },
    homeCurrency: { currency: 'CRC', values: { total: '10010' } },
  };
  assert.deepEqual(buildSummaryRows(columns, summary, []), []);
  const selected = buildSummaryRows(columns, summary, ['consolidated']);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].homeCurrencySummary, true);
  assert.equal(selected[0].total, '10010');
  const hidden = buildExportSections([], summary, null, columns, [], { title: '', comparison: '' }, false, []);
  assert.deepEqual(hidden[0].rows, []);
  const exported = buildExportSections([], summary, null, columns, [], { title: '', comparison: '' }, false, ['USD']);
  assert.equal(exported[0].rows.length, 1);
  assert.equal(exported[0].rows[0].total, 20);
  const comparisonExport = buildExportSections([], null, {
    ...comparison,
    data: [
      { comparisonType: 'row', currency: 'USD', current_total: 20 },
      { comparisonType: 'total', currency: 'USD', current_total: 20 },
      { comparisonType: 'total', currency: 'CRC', homeCurrencySummary: true, current_total: 10010 },
    ],
  }, columns, columns, { title: '', comparison: '' }, true, []);
  assert.equal(comparisonExport[0].rows.length, 1);
  assert.equal(comparisonExport[0].rows[0].comparisonType, 'row');
  const html = renderToStaticMarkup(createElement(ReportPrintTable, {
    columns, rows: [], summary, visibleTotals: [], boolLabels: { true: 'Sí', false: 'No' },
  }));
  assert.equal(html.includes('report-print-summary'), false);
});

test('report dialogs have localized labels and actions', () => {
  const labels = getLocaleTexts().pages.clientReports;
  for (const key of [
    'savedConfiguration',
    'savedReport',
    'savedDateRange',
    'savedCurrency',
    'savedAdvancedFilters',
    'viewSavedTemplates',
    'createTemplateFromCurrent',
    'viewGeneratedReports',
    'actionsMenu',
    'totalsMenu',
    'showTotals',
    'reportsMenu',
    'saveAs',
    'reportFileFailureDetails',
    'reportFileName',
    'generateFileTitle',
    'generateFileDescription',
    'generateFile',
    'confirmGenerateFile',
    'saveTemplateTitle',
    'templateName',
    'templateNamePlaceholder',
    'confirmLoadTemplate',
    'confirmDeleteTemplate',
    'saveWithDifferentName',
    'loadTemplate',
    'deleteTemplate',
    'close',
    'applyFilters',
    'groupingLevel',
    'moveGroupingUp',
    'moveGroupingDown',
    'groupingDisabledByPivot',
    'groupingPivotDimension',
    'comparisonYearsSelect',
    'comparisonYearsSelectAll',
    'comparisonYearsClear',
    'templateSearchLabel',
    'templateSearchPlaceholder',
    'noMatchingTemplates',
    'hideControls',
    'showControls',
  ] as const) {
    assert.ok(labels[key].trim(), `${key} must have visible text`);
  }
  assert.equal(labels.actionsMenu, 'Más acciones');
  assert.equal(labels.hideControls, 'Ocultar controles');
  assert.equal(getLocaleTexts().common.viewerMenu, 'Visor');
  assert.equal(labels.saveTemplateTitle, 'Crear plantilla');
  assert.equal(labels.templates, 'Plantillas');
  assert.equal(getLocaleTexts().common.confirmModal.actionTitle, 'Confirmar acción');
  assert.equal(labels.saveTemplate, 'Crear');
  assert.equal(
    labels.saveTemplateDescription,
    'Guarda los distintos filtros seleccionados para reutilizarlos en el futuro'
  );
  assert.equal(labels.generateFileTitle, 'Generar archivo de reporte');
  assert.equal(
    labels.generateFileDescription,
    'Genere un archivo de reporte según la configuración seleccionada'
  );
  assert.equal(labels.confirmGenerateFile, 'Generar');
  assert.equal(labels.savedConfiguration, 'Configuración seleccionada');
  assert.equal(labels.savedReport, 'Nombre del reporte');
  assert.equal(labels.close, 'Cerrar');
  assert.equal(labels.applyFilters, 'Aplicar filtros');
  assert.match(
    getLocaleTexts().common.confirmModal.deleteDescription,
    /Esta acción no se puede deshacer/
  );
});

test('table headers use sentence case and preserve uppercase acronyms', () => {
  assert.equal(
    toSentenceCase('Facturación de Notas de Crédito'),
    'Facturación de notas de crédito'
  );
  assert.equal(toSentenceCase('Σ(Notas de Crédito)'), 'Σ(Notas de crédito)');
  assert.equal(toSentenceCase('iva en usd'), 'Iva en usd');
  assert.equal(toSentenceCase('IVA en USD'), 'IVA en USD');
});

test('report fields use shared aliases without requiring the report catalog', () => {
  const origin = TypeOfOriginEnum.quickbooks_desktop;
  assert.equal(getReportFieldLabel(undefined, undefined, 'segment', origin), 'Segmento');
  const geographicFields = ['provincia', 'canton', 'distrito'];
  const geographicLabels = geographicFields.map(
    (field) => getTableAliasesForOrigin(origin)?.Customer.paramAliases?.[`location.${field}`]
  );
  geographicFields.forEach((field, index) => {
    assert.ok(geographicLabels[index]);
    assert.equal(
      getReportFieldLabel(undefined, undefined, `location.${field}`, origin),
      geographicLabels[index]
    );
  });
  assert.equal(
    getReportFieldLabel(
      undefined,
      { parameters: { segment: 'Segmentación comercial' } },
      'segment',
      origin
    ),
    'Segmentación comercial'
  );
  assert.equal(getReportFieldLabel(undefined, undefined, 'miCampo', origin), 'miCampo');
  const geographicReport = {
    key: 'customers',
    name: 'Clientes',
    endpoint: '',
    filters: [],
    parameters: geographicFields.map((field) => ({
      key: `location.${field}`,
      name: field,
      type: 'text',
      tableName: 'Customer',
    })),
    columns: [{ key: 'location.provincia', label: 'provincia' }],
  };
  const mapped = mapReportAliases(geographicReport, undefined, origin);
  assert.deepEqual(
    mapped.parameters?.map((parameter) => parameter.name),
    geographicLabels
  );
  assert.equal(mapped.columns?.[0].label, geographicLabels[0]);
  geographicFields.forEach((field, index) => {
    const label = geographicLabels[index];
    assert.equal(getParamAliasForSource(origin, 'Customer', `location.${field}`), label);
    assert.equal(getFieldAliasForSource(origin, 'Customer', `location.${field}`), label);
  });
});

test('shared alias catalog covers every default table, field and parameter', () => {
  for (const [origin, tables] of Object.entries(defaultTablesByExternalDb)) {
    const aliases = getTableAliasesForOrigin(Number(origin));
    for (const table of tables) {
      const entry = aliases?.[table.table];
      assert.ok(entry?.alias, table.table);
      for (const field of table.fields)
        assert.ok(entry.fields?.[field.name], `${table.table}.${field.name}`);
      for (const parameter of table.defaultParams ?? [])
        assert.ok(entry.paramAliases?.[parameter.name!], `${table.table}.${parameter.name}`);
    }
  }
  assert.equal(getModelAliasEntry('Provincia')?.fields?.nombre, 'Nombre de Provincia');
  assert.equal(getModelAliasEntry('Canton')?.alias, 'Cantón');
  assert.equal(getModelAliasEntry('Distrito')?.fields?.codigoPostal, 'Código Postal');
});

test('report catalog uses the aliases of its own source table and keeps custom names', () => {
  const origin = TypeOfOriginEnum.quickbooks_desktop;
  const report = {
    key: 'items',
    name: 'Artículos',
    endpoint: '/items',
    filters: [],
    requiredSourceTable: 'ItemInventory',
    parameters: [
      { key: 'brand', name: 'brand', type: 'text', tableName: 'ItemInventory' },
      { key: 'miCampo', name: 'Notas internas', type: 'text', tableName: 'ItemInventory' },
    ],
    columns: [
      { key: 'Name', label: 'Name' },
      { key: 'SalesPrice', label: 'SalesPrice' },
    ],
  };
  const mapped = mapReportAliases(report, undefined, origin);
  assert.equal(mapped.parameters?.[0].name, 'Marca');
  assert.equal(mapped.parameters?.[1].name, 'Notas internas');
  assert.equal(mapped.columns?.[0].label, 'Código Articulo');
  assert.equal(mapped.columns?.[1].label, 'Precio de Venta');
  assert.equal(report.parameters[0].name, 'brand');
  assert.equal(mapped.parameters?.[0].key, 'brand');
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

test('province grouping accepts both flat report fields and nested parameters', () => {
  const rows = [
    { 'location.provincia': 'Alajuela', segment: 'A', total: 10 },
    { location: { provincia: 'Alajuela' }, segment: 'B', total: 20 },
    { 'location.provincia': 'Heredia', segment: 'A', total: 30 },
  ];
  const grouped = buildLocalReportRows(
    rows,
    {
      groupBy: [{ key: 'location.provincia', direction: 'asc' }],
      sortState: null,
      groupTotalLabel: 'Total',
      emptyGroupLabel: 'Sin grupo',
    },
    [{ key: 'total', label: 'Total', type: 'number' }]
  );
  const groupKey = getGroupColumnKey(0);
  assert.deepEqual(
    grouped.filter((row) => row.rowType === 'subtotal').map((row) => [row[groupKey], row.total]),
    [
      ['Total Alajuela', 30],
      ['Total Heredia', 30],
    ]
  );
  assert.equal(
    getRowValue(
      { 'location.provincia': null, location: { provincia: 'Heredia' } },
      'location.provincia'
    ),
    null
  );
});

test('province pivot keeps its dimensions readable in the resulting flat rows', () => {
  const sourceRows = [
    { 'location.provincia': 'Alajuela', segment: 'A', total: 10 },
    { location: { provincia: 'Alajuela' }, segment: 'B', total: 20 },
    { 'location.provincia': 'Heredia', segment: 'A', total: 30 },
  ];
  const result = buildPivotReport(
    sourceRows,
    { key: 'segment', label: 'Segmento' },
    [{ key: 'location.provincia', label: 'Provincia', type: 'string' }],
    [{ key: 'total', label: 'Total', type: 'number' }],
    'Sin grupo',
    'Total',
    'sum',
    false,
    new Intl.NumberFormat('es-CR')
  );
  assert.deepEqual(
    result.rows.map((row) => getRowValue(row, 'location.provincia')),
    ['Alajuela', 'Heredia']
  );
  assert.equal(result.rows[0].pivot_A_total, 10);
  assert.equal(result.rows[0].pivot_B_total, 20);
  assert.equal(result.rows[1].pivot_A_total, 30);
  const provinceColumns = buildPivotReport(
    sourceRows,
    { key: 'location.provincia', label: 'Provincia' },
    [{ key: 'segment', label: 'Segmento', type: 'string' }],
    [{ key: 'total', label: 'Total', type: 'number' }],
    'Sin grupo',
    'Total',
    'sum',
    false,
    new Intl.NumberFormat('es-CR')
  );
  assert.deepEqual(
    provinceColumns.columns.map((column) => column.key),
    ['segment', 'pivot_Alajuela_total', 'pivot_Heredia_total']
  );
  assert.equal(provinceColumns.rows[0].pivot_Alajuela_total, 10);
  assert.equal(provinceColumns.rows[0].pivot_Heredia_total, 30);
  assert.equal(provinceColumns.rows[1].pivot_Alajuela_total, 20);
});

test('column sorting supports ascending, descending and clearing text, numbers and dates', () => {
  const rows = [
    { name: 'Zeta', amount: 2, lastPurchase: '2024-02-14' },
    { name: 'Alfa', amount: 10, lastPurchase: '2022-11-01' },
    { name: 'Beta', amount: 1, lastPurchase: null },
  ];
  const columns = [
    { key: 'name', label: 'Cliente', type: 'string' },
    { key: 'amount', label: 'Importe', type: 'number' },
    { key: 'lastPurchase', label: 'Ultima compra', type: 'date' },
  ];
  const options = { groupBy: [], groupTotalLabel: 'Total', emptyGroupLabel: 'Sin grupo' };
  for (const [key, ascending, descending] of [
    ['name', ['Alfa', 'Beta', 'Zeta'], ['Zeta', 'Beta', 'Alfa']],
    ['amount', ['Beta', 'Zeta', 'Alfa'], ['Alfa', 'Zeta', 'Beta']],
    ['lastPurchase', ['Alfa', 'Zeta', 'Beta'], ['Zeta', 'Alfa', 'Beta']],
  ] as const) {
    assert.deepEqual(
      buildLocalReportRows(rows, { ...options, sortState: { key, direction: 'asc' } }, columns).map(
        (row) => row.name
      ),
      ascending
    );
    assert.deepEqual(
      buildLocalReportRows(
        rows,
        { ...options, sortState: { key, direction: 'desc' } },
        columns
      ).map((row) => row.name),
      descending
    );
  }
  assert.deepEqual(buildLocalReportRows(rows, { ...options, sortState: null }, columns), rows);
  assert.deepEqual(
    rows.map((row) => row.name),
    ['Zeta', 'Alfa', 'Beta']
  );
});

test('grouped column sorting preserves province order and subtotal placement', () => {
  const rows = [
    { province: 'Heredia', name: 'Beta', amount: 2 },
    { province: 'Alajuela', name: 'Zeta', amount: 10 },
    { province: 'Alajuela', name: 'Alfa', amount: 1 },
  ];
  const columns = [
    { key: 'name', label: 'Cliente' },
    { key: 'amount', label: 'Importe', type: 'number' },
  ];
  for (const direction of ['asc', 'desc'] as const) {
    const result = buildLocalReportRows(
      rows,
      {
        groupBy: [{ key: 'province', direction }],
        sortState: { key: 'name', direction: 'desc' },
        groupTotalLabel: 'Total',
        emptyGroupLabel: 'Sin grupo',
      },
      columns
    );
    assert.deepEqual(
      result.filter((row) => row.rowType === 'detail').map((row) => row.name),
      direction === 'asc' ? ['Zeta', 'Alfa', 'Beta'] : ['Beta', 'Zeta', 'Alfa']
    );
    assert.deepEqual(
      result.filter((row) => row.rowType === 'subtotal').map((row) => row[getGroupColumnKey(0)]),
      direction === 'asc'
        ? ['Total Alajuela', 'Total Heredia']
        : ['Total Heredia', 'Total Alajuela']
    );
    assert.equal(result.at(-1)?.rowType, 'subtotal');
  }
});

test('pivot column sorting keeps subtotals attached to their detail rows', () => {
  const pivot = buildPivotReport(
    [
      { province: 'Alajuela', name: 'Zeta', segment: 'A', amount: 2 },
      { province: 'Alajuela', name: 'Alfa', segment: 'A', amount: 10 },
      { province: 'Heredia', name: 'Beta', segment: 'A', amount: 1 },
    ],
    { key: 'segment', label: 'Segmento' },
    [
      { key: 'province', label: 'Provincia', type: 'string' },
      { key: 'name', label: 'Cliente', type: 'string' },
    ],
    [{ key: 'amount', label: 'Importe', type: 'number' }],
    'Sin grupo',
    'Total',
    'sum',
    true,
    new Intl.NumberFormat('es-CR')
  );
  const result = buildLocalReportRows(
    pivot.rows,
    {
      groupBy: [],
      sortState: { key: 'pivot_A_amount', direction: 'desc' },
      groupTotalLabel: 'Total',
      emptyGroupLabel: 'Sin grupo',
    },
    pivot.columns
  );
  assert.deepEqual(
    result.filter((row) => row.rowType !== 'subtotal').map((row) => row.name),
    ['Alfa', 'Zeta', 'Beta']
  );
  assert.deepEqual(
    result.map((row) => (row.rowType === 'subtotal' ? row.province : row.name)),
    ['Alfa', 'Zeta', 'Total Alajuela', 'Beta', 'Total Heredia']
  );
  assert.equal(result.at(-1)?.rowType, 'subtotal');
  for (const [key, direction, expected] of [
    ['pivot_A_amount', 'asc', ['Beta', 'Total Heredia', 'Zeta', 'Alfa', 'Total Alajuela']],
    ['province', 'desc', ['Beta', 'Total Heredia', 'Zeta', 'Alfa', 'Total Alajuela']],
    ['name', 'asc', ['Alfa', 'Zeta', 'Total Alajuela', 'Beta', 'Total Heredia']],
  ] as const) {
    const ordered = buildLocalReportRows(
      pivot.rows,
      {
        groupBy: [],
        sortState: { key, direction },
        groupTotalLabel: 'Total',
        emptyGroupLabel: 'Sin grupo',
      },
      pivot.columns
    );
    assert.deepEqual(
      ordered.map((row) => (row.rowType === 'subtotal' ? row.province : row.name)),
      expected
    );
  }
  assert.deepEqual(
    buildLocalReportRows(
      pivot.rows,
      {
        groupBy: [],
        sortState: null,
        groupTotalLabel: 'Total',
        emptyGroupLabel: 'Sin grupo',
      },
      pivot.columns
    ),
    pivot.rows
  );
  assert.equal(pivot.rows[0].name, 'Zeta');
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
  assert.equal(result[2].label, 'Σ(Recibos de venta)');
  assert.equal(result[3].label, 'Σ(Notas de crédito)');
  assert.equal(
    result[4].logicalExpression,
    'Σ(Facturas) + Σ(Recibos de venta) - Σ(Notas de crédito)'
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
test('pivot detail subtotals preserve labels and never combine currencies', () => {
  const result = buildPivotReport(
    [
      { currency: 'CRC', customer: 'Ana', category: 'A', amount: 100 },
      { currency: 'USD', customer: 'Ana', category: 'A', amount: 10 },
    ],
    { key: 'category', label: 'Category' },
    [
      { key: 'currency', label: 'Currency' },
      { key: 'customer', label: 'Customer' },
    ],
    [{ key: 'amount', label: 'Amount', type: 'number' }],
    '-',
    'Total',
    'sum',
    true,
    new Intl.NumberFormat('en-US')
  );
  const subtotals = result.rows.filter((row) => row.rowType === 'subtotal');
  assert.equal(subtotals.length, 2);
  assert.equal(subtotals[0].customer, 'Total Ana');
  assert.equal(subtotals[0].currency, 'CRC');
  assert.equal(subtotals[0].pivot_A_amount, 100);
  assert.equal(subtotals[1].currency, 'USD');
  assert.equal(subtotals[1].pivot_A_amount, 10);
});

test('pivot rows reuse hierarchical grouping and its sort directions', () => {
  const pivot = buildPivotReport(
    [
      { region: 'North', customer: 'Ana', category: 'A', amount: 100 },
      { region: 'South', customer: 'Beto', category: 'A', amount: 10 },
    ],
    { key: 'category', label: 'Category' },
    [
      { key: 'region', label: 'Region' },
      { key: 'customer', label: 'Customer' },
    ],
    [{ key: 'amount', label: 'Amount', type: 'number' }],
    '-',
    'Total',
    'sum',
    false,
    new Intl.NumberFormat('en-US')
  );
  const rows = buildLocalReportRows(
    pivot.rows,
    {
      groupBy: [
        { key: 'region', direction: 'desc' },
        { key: 'customer', direction: 'asc' },
      ],
      sortState: null,
      groupTotalLabel: 'Total',
      emptyGroupLabel: '-',
    },
    pivot.columns
  );
  assert.equal(rows[0].region, 'South');
  assert.equal(rows[0][getGroupColumnKey(0)], 'South');
  assert.equal(rows[0][getGroupColumnKey(1)], 'Beto');
  assert.equal(rows[1].pivot_A_amount, 10);
  assert.equal(rows[1][getGroupColumnKey(1)], 'Total Beto');
  assert.equal(rows[2][getGroupColumnKey(0)], 'Total South');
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

test('unfiltered reports reuse their rows without scanning or copying them', () => {
  const rows = [{ customer: 'Ana' }];
  assert.equal(applyLocalFilters(rows, { filters: [], search: ' ' }), rows);
});

test('advanced filters combine multiple conditions on the same field with AND', () => {
  assert.deepEqual(
    applyLocalFilters([{ total: 75 }, { total: 100 }, { total: 125 }], {
      filters: [
        { key: 'total', operator: 'greaterThan', value: '75' },
        { key: 'total', operator: 'lessThanOrEqual', value: '125' },
      ],
      search: '',
    }),
    [{ total: 100 }, { total: 125 }]
  );
});

test('search skips rows rejected by advanced filters', () => {
  const rejected = {
    amount: 1,
    get expensiveField(): string {
      throw new Error('Rejected rows must not be searched');
    },
  };
  const matching = { amount: 2, expensiveField: 'Café' };
  assert.deepEqual(applyLocalFilters([rejected, matching], {
    filters: [{ key: 'amount', operator: 'greaterThan', value: '1' }],
    search: 'cafe',
  }), [matching]);
});

test('published template normalization preserves repeated conditions through save and load', () => {
  const saved = {
    groupBy: [
      { key: 'customer', direction: 'desc' },
      { key: 'category', direction: 'asc' },
    ],
    filterBy: [
      { key: 'total', operator: 'greaterThan', value: '75' },
      { key: 'total', operator: 'lessThanOrEqual', value: '125' },
    ],
    pivotBy: 'category',
    pivotAggregation: 'sum',
    pivotRowMode: 'detail',
  };
  const restored = normalizeReportViewConfiguration(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.filterBy, saved.filterBy);
  assert.deepEqual(restored.groupBy, [{ key: 'customer', direction: 'desc' }]);
  assert.equal(restored.pivotBy, 'category');
  assert.deepEqual(
    applyLocalFilters([{ total: 75 }, { total: 100 }, { total: 125 }, { total: 150 }], {
      filters: restored.filterBy,
      search: '',
    }),
    [{ total: 100 }, { total: 125 }]
  );
});

test('equality preserves text identifiers and respects numeric column types', () => {
  const rows = [
    { code: '001', amount: '01' },
    { code: '1', amount: '1' },
  ];
  assert.deepEqual(
    applyLocalFilters(rows, {
      filters: [{ key: 'code', operator: 'equals', value: '1' }],
      search: '',
      columns: [{ key: 'code', label: 'Code', type: 'text' }],
    }),
    [rows[1]]
  );
  assert.equal(
    applyLocalFilters(rows, {
      filters: [{ key: 'amount', operator: 'equals', value: '1' }],
      search: '',
      columns: [{ key: 'amount', label: 'Amount', type: 'number' }],
    }).length,
    2
  );
});

test('empty operators handle absent, null and blank fields but retain zero and false', () => {
  const rows = [{}, { value: null }, { value: '  ' }, { value: 0 }, { value: false }];
  assert.deepEqual(
    applyLocalFilters(rows, {
      filters: [{ key: 'value', operator: 'isEmpty', value: '' }],
      search: '',
    }),
    rows.slice(0, 3)
  );
  assert.deepEqual(
    applyLocalFilters(rows, {
      filters: [{ key: 'value', operator: 'isNotEmpty', value: '' }],
      search: '',
    }),
    rows.slice(3)
  );
});

test('Zod validates empty conditions and identifies the invalid interval field', () => {
  assert.equal(
    validateReportFilter({ key: 'country', operator: 'isEmpty', value: '' }, 'category').success,
    true
  );
  assert.ok(
    validateReportFilter(
      { key: 'amount', operator: 'between', value: '20', secondValue: '10' },
      'number'
    ).fieldErrors.secondValue
  );
  assert.ok(
    validateReportFilter({ key: 'amount', operator: 'equals', value: '' }, 'number').fieldErrors
      .value
  );
});

test('category values include nested current and historical fields without totals or blanks', () => {
  assert.deepEqual(
    getReportFilterValues(
      [
        { location: { country: 'CR' } },
        { filterValues: { location: { country: 'US' } }, comparisonType: 'row' },
        { location: { country: 'CR' } },
        { location: { country: 'MX' }, rowType: 'subtotal' },
        { location: { country: '' } },
      ],
      'location.country'
    ),
    ['CR', 'US']
  );
});

test('category values preserve direct and nested row precedence over filter metadata', () => {
  assert.deepEqual(getReportFilterValues([
    { 'location.country': 'direct', location: { country: 'row' }, filterValues: { 'location.country': 'metadata' } },
    { location: { country: 'row' }, filterValues: { 'location.country': 'metadata' } },
    { location: undefined, filterValues: { location: { country: 'hidden' } } },
    { filterValues: { location: { country: 'fallback' } } },
  ], 'location.country'), ['direct', 'fallback', 'metadata']);
});

test('hiding descriptive columns does not overwrite monetary totals with their label', () => {
  assert.deepEqual(
    buildSummaryRows([{ key: 'amount', label: 'Amount', type: 'number' }], {
      label: 'Total',
      values: { amount: 50 },
    }),
    [{ rowType: 'summary', amount: 50 }]
  );
});

test('home currency total follows filtered rows and stays after currency totals when currency is hidden', () => {
  const rows = [
    {
      customer: 'A',
      amount: 10,
      currency: 'USD',
      _homeCurrency: { currency: 'CRC', values: { amount: '5200' } },
    },
    {
      customer: 'B',
      amount: 20,
      currency: 'USD',
      _homeCurrency: { currency: 'CRC', values: { amount: '10400' } },
    },
  ];
  const sourceSummary = {
    label: 'Total general',
    values: {},
    valuesByCurrency: { USD: { amount: 30 } },
    homeCurrency: { currency: 'CRC', values: { amount: '15600' } },
  };
  const filteredSummary = calculateLocalSummary(
    sourceSummary,
    [rows[1]],
    [{ key: 'amount', label: 'Monto', type: 'number' }]
  );
  const columns: TableColumn[] = [
    { key: 'customer', label: 'Cliente', type: 'string' },
    {
      key: 'amount',
      label: 'Monto',
      type: 'number',
      render: (value, row) => `${row.currency}:${value ?? '-'}`,
    },
  ];
  const summaryRows = buildSummaryRows(columns, filteredSummary);

  assert.deepEqual(summaryRows, [
    { rowType: 'summary', currency: 'USD', customer: 'Total general (USD)', amount: 20 },
    {
      rowType: 'summary',
      homeCurrencySummary: true,
      _summaryDescription: getLocaleTexts().pages.clientReports.consolidatedHomeCurrencyCalculation,
      currency: 'CRC',
      customer: 'Total consolidado en CRC',
      amount: '10400',
    },
  ]);
  assert.equal(columns[1].render?.(summaryRows[1].amount, summaryRows[1]), 'CRC:10400');
});

test('home currency summary shows unavailable instead of treating a missing value as zero', () => {
  const rows = buildSummaryRows([{ key: 'amount', label: 'Monto', type: 'number' }], {
    label: 'Total general',
    values: {},
    valuesByCurrency: { USD: { amount: 10 } },
    homeCurrency: {
      currency: 'CRC',
      values: { amount: null },
      reasons: { amount: 'missing-data' },
    },
  });

  assert.equal(rows.at(-1)?.amount, 'No disponible');
  assert.equal(rows.at(-1)?.homeCurrencySummary, true);
});

test('comparison ranks detail rows and recalculates totals from the selected records', () => {
  const result = filterComparisonRows(comparison, [], '', columns, {
    mode: 'top',
    key: 'current_total',
    count: 1,
  });
  const detailRows = result?.data.filter((row) => row.comparisonType === 'row') ?? [];
  const totalRows = result?.data.filter((row) => row.comparisonType === 'total') ?? [];
  for (const total of totalRows) {
    const detailTotal = detailRows
      .filter((row) => total.currency === undefined || row.currency === total.currency)
      .reduce((sum, row) => sum + Number(row.current_total ?? 0), 0);
    assert.equal(total.current_total, detailTotal);
  }
  assert.ok(detailRows.length > 0);
});

test('ranking selects highest or lowest detail values per currency without mutating input', () => {
  const rows = [
    { name: 'A', amount: 10, currency: 'CRC' },
    { name: 'B', amount: 30, currency: 'CRC' },
    { name: 'C', amount: 20, currency: 'USD' },
    { name: 'D', amount: 5, currency: 'USD' },
    { amount: 100, currency: 'CRC', rowType: 'subtotal' },
    { amount: null, currency: 'CRC' },
  ];
  assert.deepEqual(
    rankReportRows(rows, { mode: 'top', key: 'amount', count: 1 }).map((row) => row.name),
    ['B', 'C']
  );
  assert.deepEqual(
    rankReportRows(rows, { mode: 'bottom', key: 'amount', count: 1 }).map((row) => row.name),
    ['A', 'D']
  );
  assert.equal(rows[0].name, 'A');
  assert.deepEqual(getReportVisibleRows(rows, 'subtotals'), [rows[4]]);
  assert.deepEqual(getReportVisibleRows(rows, 'totals'), []);
});

test('advanced template settings preserve empty filters, ranking and hidden columns', () => {
  const saved = {
    filterBy: [{ key: 'country', operator: 'isNotEmpty', value: '' }],
    ranking: { mode: 'bottom', key: 'amount', count: 5 },
    hiddenColumnKeys: ['country', 'country'],
    rowVisibility: 'subtotals',
  };
  const restored = normalizeAdvancedConfiguration(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.filterBy, saved.filterBy);
  assert.deepEqual(restored.ranking, saved.ranking);
  assert.deepEqual(restored.hiddenColumnKeys, ['country']);
  assert.equal(restored.rowVisibility, 'subtotals');
  const locale = getLocaleTexts();
  const labels = locale.pages.clientReports;
  const fields = buildReportConfigurationSummary(
    {
      ...saved,
      groupBy: [
        { key: 'country', direction: 'desc' },
        { key: 'customer', direction: 'asc' },
      ],
      pivotBy: 'category',
      pivotRowMode: 'detail',
    },
    ['currency', getGroupColumnKey(0), 'amount'],
    labels,
    (key) => key
  );
  const field = (label: string) => fields.find((item) => item.label === label)?.value;
  assert.match(field(labels.savedGrouping)!, /^1\. country .*; 2\. customer /);
  assert.ok(field(labels.savedGrouping)!.includes('\u2193'));
  assert.ok(field(labels.savedGrouping)!.includes('\u2191'));
  assert.equal(
    field(labels.savedGrouping)!.includes(locale.common.ariaLabels.sortDescending),
    false
  );
  assert.ok(field(labels.savedPivot)!.includes(labels.pivotRowModes.detail));
  assert.ok(field(labels.savedRanking)!.includes(labels.rankingBottom));
  assert.equal(field(labels.savedHiddenColumns), 'country');
  assert.equal(field(labels.columnVisibility), `${labels.currency}, country, amount`);
  assert.equal(getReportFieldLabel(undefined, undefined, 'currency'), labels.currency);
  assert.equal(field(labels.savedView), labels.rowVisibilitySummary);
  assert.equal(field(labels.savedAdvancedFilters), `country: ${labels.filterOperators.isNotEmpty}`);
  const template = {
    ...saved,
    startDate: '01-01-2026',
    endDate: '30-06-2026',
    datePreset: 'currentYear',
    customPeriodActive: false,
    sortBy: 'amount',
    sortDirection: 'desc',
    comparison: { enabled: true, years: [2025, 2024] },
    activeComparisonYear: 2024,
    showAllComparisonYears: false,
  };
  const loaded = restoreReportTemplateConfiguration(JSON.parse(JSON.stringify(template)), {
    startDate: '',
    endDate: '',
  });
  assert.equal(loaded.startDate, '2026-01-01');
  assert.equal(loaded.endDate, '2026-06-30');
  assert.equal(loaded.datePreset, 'currentYear');
  assert.equal(loaded.customPeriodActive, false);
  assert.deepEqual(loaded.sortState, { key: 'amount', direction: 'desc' });
  assert.equal(loaded.activeComparisonYear, 2024);
  assert.equal(loaded.showAllComparisonYears, false);
  assert.deepEqual(loaded.groupBy, restored.groupBy);
  assert.deepEqual(loaded.filterBy, restored.filterBy);
  assert.deepEqual(loaded.ranking, restored.ranking);
  assert.deepEqual(loaded.hiddenColumnKeys, restored.hiddenColumnKeys);
  assert.equal(loaded.pivotRowMode, restored.pivotRowMode);
  const legacy = restoreReportTemplateConfiguration(
    { startDate: template.startDate, endDate: template.endDate },
    { startDate: '', endDate: '' }
  );
  assert.equal(legacy.customPeriodActive, true);
  const report = mapReportAliases(
    {
      key: 'customers',
      name: 'Clientes',
      endpoint: '',
      filters: [],
      columns: [
        {
          key: 'amount',
          label: 'Amount',
          type: 'number',
          logicalExpression: 'sum(Customer.amount)',
        },
      ],
      parameters: [{ key: 'route', name: 'Route', type: 'text', tableName: 'Customer' }],
    },
    {
      parameters: { route: 'Ruta' },
      columns: { amount: 'Importe' },
      aggregateColumns: ['amount'],
      formulaOperands: { amount: 'Saldo' },
    }
  );
  assert.equal(getReportSummaryFieldLabel('amount', report), '\u03a3(Importe)');
  assert.equal(
    getReportSummaryFieldLabel('pivot_Ruta%20principal_amount', report),
    '\u03a3(Importe) \u00b7 Ruta principal'
  );
  assert.equal(
    getReportSummaryFieldLabel('previous_amount_2025', report),
    `\u03a3(Importe) \u00b7 2025`
  );
  const clean = sanitizeReportTemplateFilters(template, report);
  for (const key of [
    'startDate',
    'endDate',
    'datePreset',
    'customPeriodActive',
    'comparison',
    'activeComparisonYear',
    'showAllComparisonYears',
  ]) {
    assert.equal(Object.hasOwn(clean, key), false);
  }
  assert.deepEqual(clean.ranking, template.ranking);
  const summary = buildReportConfigurationSummary(
    { ...template, groupBy: [{ key: 'route', direction: 'asc' }] },
    ['currency', getGroupColumnKey(0), 'amount'],
    labels,
    (key) => getReportSummaryFieldLabel(key, report),
    report
  );
  assert.equal(
    summary.find((item) => item.label === labels.columnVisibility)?.value,
    `${labels.currency}, Ruta, \u03a3(Importe)`
  );
  assert.equal(
    summary.some(
      (item) =>
        item.label === labels.savedDateRange ||
        item.label === labels.datePreset ||
        item.label === labels.savedComparison
    ),
    false
  );
  const datedReport = {
    ...report,
    filters: [{ key: 'startDate', type: 'date' as const, required: true }],
  };
  assert.deepEqual(sanitizeReportTemplateFilters(template, datedReport), template);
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

test('comparison consolidates normalized values per period after local filters', () => {
  const withHomeCurrency: ReportComparisonResponse = {
    ...comparison,
    data: [
      {
        comparisonType: 'total',
        comparisonLabel: 'Total',
        currency: 'CRC',
        current_total: 100,
        previous_total_2025: 80,
      },
      {
        comparisonType: 'total',
        comparisonLabel: 'Total',
        currency: 'USD',
        current_total: 10,
        previous_total_2025: 5,
      },
      {
        ...detail('Ana', 'CRC', 100, 80),
        _homeCurrency: {
          currency: 'CRC',
          values: { current_total: '100', previous_total_2025: '80' },
        },
      },
      {
        ...detail('Beto', 'USD', 10, 5),
        _homeCurrency: {
          currency: 'CRC',
          values: { current_total: '5200', previous_total_2025: '2550' },
        },
      },
    ],
  };
  const allRows = filterComparisonRows(withHomeCurrency, [], '', columns);
  const consolidated = allRows?.data[2];
  assert.equal(consolidated?.homeCurrencySummary, true);
  assert.equal(consolidated?.currency, 'CRC');
  assert.equal(consolidated?.current_total, 5300);
  assert.equal(consolidated?.previous_total_2025, 2630);
  assert.equal(consolidated?.change_total_2025, 2670);

  assert.deepEqual(filterComparisonRows(allRows, [], '', columns), allRows);

  const filtered = filterComparisonRows(
    withHomeCurrency,
    [{ key: 'customer', operator: 'equals', value: 'Ana' }],
    '',
    columns
  );
  assert.equal(filtered?.data[1]?.homeCurrencySummary, true);
  assert.equal(filtered?.data[1]?.current_total, 100);
  assert.equal(filtered?.data[1]?.previous_total_2025, 80);
  assert.equal(filtered?.data[1]?.change_total_2025, 20);
  assert.deepEqual(
    filterComparisonRows(allRows, [{ key: 'customer', operator: 'equals', value: 'Ana' }], '', columns),
    filtered
  );
});

test('comparison conserva como no disponible un periodo sin conversion fiable', () => {
  const result = filterComparisonRows(
    {
      ...comparison,
      data: [
        {
          comparisonType: 'total',
          comparisonLabel: 'Total',
          currency: 'USD',
          current_total: 10,
          previous_total_2025: 5,
        },
        {
          ...detail('Ana', 'USD', 10, 5),
          _homeCurrency: {
            currency: 'CRC',
            values: { current_total: null, previous_total_2025: '2500' },
            reasons: { current_total: 'missing-data' },
          },
        },
      ],
    },
    [],
    '',
    columns
  );
  const consolidated = result?.data[1];
  assert.equal(consolidated?.current_total, null);
  assert.equal(consolidated?.previous_total_2025, 2500);
  assert.equal(consolidated?.change_total_2025, null);
  assert.equal(
    consolidated?._homeCurrency &&
      (consolidated._homeCurrency as { reasons?: Record<string, string> }).reasons
        ?.change_total_2025,
    'missing-data'
  );
});

test('search uses visible comparison columns, not hidden source metadata', () => {
  assert.equal(filterComparisonRows(comparison, [], 'San Jose', columns)?.data.length, 0);
  assert.equal(filterComparisonRows(comparison, [], 'USD', columns)?.data.length, 2);
  const visibleColumns = columns.filter((column) => column.key !== 'currency');
  assert.equal(
    filterComparisonRows(comparison, [], 'USD', columns, undefined, visibleColumns)?.data.length,
    0
  );
  const filtered = filterComparisonRows(
    comparison,
    [{ key: 'current_total', operator: 'equals', value: '0100' }],
    'Ana',
    columns,
    undefined,
    visibleColumns.filter((column) => column.key !== 'current_total')
  );
  assert.equal(filtered?.data[1].comparisonLabel, 'Ana');
});

test('no filters preserve the response and an empty search result stays empty', () => {
  assert.equal(filterComparisonRows(comparison, [], ' ', columns), comparison);
  assert.equal(filterComparisonRows(comparison, [], 'not-found', columns)?.data.length, 0);
});

test('combining years preserves fields required by advanced filters', () => {
  const row = {
    ...detail('Ana', 'CRC', 100, 50),
    previous_total: 50,
    _homeCurrency: { currency: 'CRC', values: { current_total: '100', previous_total: '50' } },
  };
  const merged = buildMultiComparisonResponse([{ year: 2025, result: { periods, data: [row] } }]);
  assert.deepEqual(merged?.data[0].filterValues, row.filterValues);
  assert.equal(merged?.data[0].previous_total_2025, 50);
  assert.deepEqual(merged?.data[0]._homeCurrency, {
    currency: 'CRC',
    values: { current_total: '100', previous_total_2025: '50' },
  });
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

const agingReport = {
  key: 'accounts-receivable-aging',
  name: 'Antigüedad de cuentas por cobrar',
  endpoint: '/reports/accounts-receivable-aging/run',
  filters: [],
  columns: [
    { key: 'invoices', label: 'Facturas' },
    { key: 'totalBalance', label: 'Saldo total', type: 'number' },
  ],
};

test('aging invoices show only their numbers on screen, print and export without mutating rows', () => {
  const invoices = [
    {
      number: '0000015756',
      balance: 124509.05,
      date: '2026-06-11',
      agingCategory: 'fuera-de-rango',
    },
    { number: '0000015757', balance: 13695.6, date: '2026-06-11', agingCategory: 'fuera-de-rango' },
  ];
  const row = { invoices, totalBalance: 138204.65, currency: 'CRC' };
  const original = structuredClone(row);
  const reportColumns = buildReportColumns(agingReport, [], new Intl.NumberFormat('es-CR'));
  const invoiceColumn = reportColumns.find((column) => column.key === 'invoices')!;
  const expected = '0000015756, 0000015757';
  assert.equal(invoiceColumn.render?.(invoices, row), expected);

  const markup = renderToStaticMarkup(
    createElement(ReportPrintTable, {
      columns: reportColumns,
      rows: [row],
      summary: null,
      boolLabels: { true: 'Sí', false: 'No' },
    })
  );
  assert.ok(markup.includes(expected));
  assert.ok(!markup.includes('agingCategory'));

  const sections = buildExportSections([row], null, null, reportColumns, [], {
    title: agingReport.name,
    comparison: 'Comparación',
  });
  assert.equal(sections[0].rows[0].invoices, expected);
  assert.equal(sections[0].rows[0].totalBalance, row.totalBalance);
  assert.ok(!JSON.stringify(sections).includes('agingCategory'));
  assert.deepEqual(row, original);
  assert.equal(row.invoices, invoices);
});

test('aging invoice numbers handle empty or malformed details without exposing objects', () => {
  const invoiceColumn = buildReportColumns(agingReport, [], new Intl.NumberFormat('es-CR'))[0];
  for (const value of [
    null,
    undefined,
    [],
    {},
    'invalid',
    [null, {}, { number: ' ' }, { number: {} }],
  ]) {
    assert.equal(invoiceColumn.render?.(value, {}), '—');
    assert.equal(invoiceColumn.exportValue?.(value, {}), '—');
  }
  assert.equal(invoiceColumn.render?.([{ number: ' 00001 ' }, { number: 0 }], {}), '00001, 0');
});

test('invoice formatting does not affect other reports or numeric amounts', () => {
  const reportColumns = buildReportColumns(
    { ...agingReport, key: 'other-report' },
    [],
    new Intl.NumberFormat('es-CR')
  );
  const invoiceColumn = reportColumns[0];
  assert.equal(invoiceColumn.render, undefined);
  assert.equal(invoiceColumn.exportValue, undefined);
  const row = { invoices: [{ number: '00001', balance: 100 }], totalBalance: 100, currency: 'CRC' };
  const sections = buildExportSections([row], null, null, reportColumns, [], {
    title: 'Otro reporte',
    comparison: 'Comparación',
  });
  assert.equal(sections[0].rows[0], row);
  assert.equal(reportColumns[1].exportFormat, 'currency');
  assert.equal(reportColumns[1].exportValue, undefined);
  assert.match(String(reportColumns[1].render?.(100, row)), /100/);
});

test('percentage report columns keep percentage formatting and stay out of currency summaries', () => {
  const report = {
    key: 'billing-payments-by-customer',
    name: 'Billing and payments',
    endpoint: '',
    filters: [],
    columns: [
      {
        key: 'paymentRelationPercentage',
        label: 'Payment relation',
        type: 'number',
        format: 'percent' as const,
      },
    ],
  };
  const [column] = buildReportColumns(report, [], new Intl.NumberFormat('es-CR'));
  assert.equal(column.exportFormat, 'percent');
  assert.equal(column.render?.(12.345, {}), '12.35%');
  assert.equal(
    calculateLocalSummary(
      { label: 'Total', values: { paymentRelationPercentage: 12.345 } },
      [{ paymentRelationPercentage: 12.345 }],
      report.columns
    )?.values.paymentRelationPercentage,
    undefined
  );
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
  const comparisonWithMetadata: ReportComparisonResponse = {
    ...comparison,
    data: comparison.data.map((row) => ({
      ...row,
      _homeCurrency: { currency: 'CRC', values: { current_total: '1' } },
      homeCurrencySummary: row.comparisonType === 'total',
    })),
  };
  const sections = buildExportSections(
    [],
    null,
    comparisonWithMetadata,
    [],
    columns,
    { title: 'Original', comparison: 'Comparison' },
    true
  );
  assert.equal(sections[0].rows[2].comparisonLabel, 'Ana');
  assert.equal(sections[0].rows[2].currency, 'CRC');
  assert.ok(!('filterValues' in sections[0].rows[2]));
  assert.ok(!('_homeCurrency' in sections[0].rows[2]));
  assert.ok(!('homeCurrencySummary' in sections[0].rows[2]));
});

test('partial consolidation sums recovered amounts and labels them as approximate', () => {
  const report = {
    key: 'test',
    name: 'Test',
    endpoint: '/test',
    filters: [],
    columns: [
      { key: 'customer', label: 'Cliente', type: 'string' },
      { key: 'total', label: 'Total', type: 'number', format: 'currency' as const },
    ],
  };
  const summary = { label: 'Total', values: {}, valuesByCurrency: { USD: { total: 10 } } };
  const source = [
    {
      customer: 'Ana',
      currency: 'USD',
      total: 10,
      _homeCurrency: { currency: 'CRC', values: { total: '5000' } },
    },
    {
      customer: 'Beto',
      currency: 'USD',
      total: 2,
      _homeCurrency: {
        currency: 'CRC',
        values: { total: null },
        reasons: { total: 'missing-data' as const },
      },
    },
  ];
  const tableColumns = buildReportColumns(report, [], new Intl.NumberFormat('es-CR'));
  const partial = calculateLocalSummary(summary, source, report.columns);
  const [last] = buildSummaryRows(tableColumns, partial).slice(-1);
  assert.equal(last.total, '5000');
  assert.equal(last.customer, 'Total consolidado en CRC (aproximado)');
  const labels = getLocaleTexts().pages.clientReports;
  assert.equal(
    last._summaryDescription,
    `${labels.consolidatedHomeCurrencyCalculation} − Σ(Excluidos)`
  );
  assert.equal(
    labels.consolidatedHomeCurrencyApproximateCalculation('Σ(Prueba)'),
    'Σ(Prueba) − Σ(Excluidos)'
  );
  const sections = buildExportSections(
    source,
    partial,
    null,
    tableColumns,
    [],
    { title: 'Reporte', comparison: 'Comparativa' },
    false
  );
  assert.ok(JSON.stringify(sections).includes('Total consolidado en CRC (aproximado)'));
  assert.equal(sections[0].rows[1].total, 5000);
  const filtered = calculateLocalSummary(summary, source.slice(0, 1), report.columns);
  assert.equal(
    buildSummaryRows(tableColumns, filtered).at(-1)?.customer,
    getLocaleTexts().pages.clientReports.consolidatedHomeCurrency
  );
  const missing = buildSummaryRows(
    tableColumns,
    calculateLocalSummary(summary, source.slice(1), report.columns)
  ).at(-1)!;
  assert.equal(tableColumns[1].render?.(missing.total, missing), 'No disponible');
});

test('partial comparison shows approximate amounts and differences without percentages', () => {
  const input: ReportComparisonResponse = {
    ...comparison,
    data: [
      {
        ...detail('Ana', 'USD', 10, 5),
        _homeCurrency: {
          currency: 'CRC',
          values: { current_total: '5000', previous_total_2025: '2500' },
          reasons: { current_total: 'missing-data' },
        },
      },
    ],
  };
  const result = filterComparisonRows(input, [], '', columns);
  const consolidated = result?.data.find((row) => row.homeCurrencySummary);
  assert.equal(consolidated?.current_total, 5000);
  assert.equal(consolidated?.previous_total_2025, 2500);
  assert.equal(consolidated?.change_total_2025, 2500);
  assert.equal(consolidated?.changePercent_total_2025, null);
  assert.equal(
    consolidated?._summaryDescription,
    getLocaleTexts().pages.clientReports.consolidatedHomeCurrencyApproximateCalculation(
      getLocaleTexts().pages.clientReports.consolidatedHomeCurrencyCalculation
    )
  );
  assert.equal(consolidated?.comparisonLabel, 'Total consolidado en CRC (aproximado)');
});

test('unconverted credit memos mark the recoverable consolidated total as approximate', () => {
  const reportColumns: TableColumn[] = [
    { key: 'customer', label: 'Cliente', type: 'string' },
    { key: 'subtotal', label: 'Facturas', type: 'number' },
    { key: 'iva', label: 'Notas de credito', type: 'number' },
    { key: 'total', label: 'Total', type: 'number' },
  ];
  const source = [
    {
      currency: 'USD',
      subtotal: 265468,
      iva: 97586.8,
      total: 167881.2,
      _homeCurrency: {
        currency: 'CRC',
        values: { subtotal: '120949875.48', iva: null, total: '120949875.48' },
        reasons: { iva: 'missing-data' as const, total: 'missing-data' as const },
      },
    },
    {
      currency: 'CRC',
      subtotal: 122020488.75,
      iva: 0,
      total: 122020488.75,
      _homeCurrency: {
        currency: 'CRC',
        values: { subtotal: '122020488.75', iva: '0', total: '122020488.75' },
      },
    },
  ];
  const summary = calculateLocalSummary(
    { label: 'Total', values: {}, valuesByCurrency: {} },
    source,
    reportColumns
  );
  const consolidated = buildSummaryRows(reportColumns, summary).at(-1)!;
  assert.equal(consolidated.subtotal, '242970364.23');
  assert.equal(consolidated.customer, 'Total consolidado en CRC (aproximado)');
  assert.equal(consolidated.iva, '0');
  assert.equal(consolidated.total, '242970364.23');
  const sections = buildExportSections(source, summary, null, reportColumns, [], {
    title: 'Reporte',
    comparison: 'Comparativa',
  });
  assert.equal(sections[0].rows[2].customer, 'Total consolidado en CRC (aproximado)');
  assert.equal(sections[0].rows[2].iva, '0');
  assert.equal(sections[0].rows[2].total, '242970364.23');
});

test('la ayuda de cálculo se localiza y se conserva en detalle, comparación y pivote', () => {
  const labels = getLocaleTexts().pages.clientReports;
  const original = {
    key: 'sales',
    name: 'Sales',
    endpoint: '',
    filters: [],
    columns: [
      {
        key: 'netSales',
        label: 'Net sales',
        type: 'number',
        logicalExpression:
          'sum(Invoice.invoiceBilling) + sum(SalesReceipt.salesReceiptBilling) - sum(CreditMemo.creditMemoBilling)',
      },
    ],
  };
  const localized = mapReportAliases(original, labels.reportAliases.sales);
  const formula = localized.columns?.[0].logicalExpression;
  assert.equal(formula, 'Σ(Facturas) + Σ(Recibos de venta) - Σ(Notas de crédito)');
  assert.equal('description' in original.columns[0], false);
  assert.equal(
    buildReportColumns(localized, [], new Intl.NumberFormat('es-CR'), true)[1].logicalExpression,
    formula
  );
  const comparison = buildComparisonColumns(
    localized,
    null,
    {
      comparison: 'Comparación',
      currentPeriod: 'Actual',
      previousPeriod: 'Anterior',
      change: 'Cambio',
      changePercent: '%',
    },
    new Intl.NumberFormat('es-CR'),
    undefined,
    [2025]
  );
  assert.equal(
    comparison.find((column) => column.key === 'current_netSales')?.logicalExpression,
    formula
  );
  assert.equal(
    comparison.find((column) => column.key === 'previous_netSales_2025')?.logicalExpression,
    formula
  );
  assert.equal(
    comparison.find((column) => column.key === 'change_netSales_2025')?.description,
    labels.changeCalculation
  );
  const pivot = buildPivotReport(
    [{ region: 'Norte', currency: 'CRC', netSales: 10 }],
    { key: 'region', label: 'Región' },
    [{ key: 'currency', label: 'Moneda' }],
    localized.columns!,
    'Sin valor',
    'Subtotal',
    'sum',
    false,
    new Intl.NumberFormat('es-CR')
  );
  assert.equal(
    pivot.columns.find((column) => column.key.startsWith('pivot_'))?.description,
    labels.pivotCalculation('sum', formula!)
  );
  assert.equal(labels.reportAliases['total-billing']?.columns?.subtotal, 'Subtotal');
  assert.equal(
    'totalPayments' in (labels.reportAliases['accounts-receivable-aging']?.columnDescriptions ?? {}),
    false
  );
});

test('localiza los subtotales de cada tabla en la ayuda del Composite de ventas', () => {
  const aliases = getLocaleTexts().pages.clientReports.reportAliases.sales;
  const report = {
    key: 'sales',
    name: 'Sales',
    endpoint: '',
    filters: [],
    columns: [
      {
        key: 'netSales',
        label: 'Sales amount',
        type: 'number',
        description:
          'Σ({Invoice.Subtotal}) + Σ({SalesReceipt.Subtotal}) − Σ({CreditMemo.Subtotal})',
      },
    ],
  };
  const localized = mapReportAliases(report, aliases);
  const description = localized.columns?.[0].description;

  assert.equal(
    description,
    'Σ(Subtotal de facturas) + Σ(Subtotal de recibos de venta) − Σ(Subtotal de notas de crédito)'
  );
  assert.equal(
    buildReportColumns(localized, [], new Intl.NumberFormat('es-CR'), true)
      .find((column) => column.key === 'netSales')?.description,
    description
  );
});

test('las ayudas resuelven los nombres actuales y las monedas no tienen ayuda', () => {
  const labels = getLocaleTexts().pages.clientReports;
  const rawReport = {
    key: 'customer-list',
    name: '',
    endpoint: '',
    filters: [],
    columns: [
      { key: 'currency', label: 'Moneda', type: 'string' },
      { key: 'balance', label: 'Balance', type: 'number' },
      { key: 'creditLimit', label: 'Limit', type: 'number' },
      { key: 'available', label: 'Available', type: 'number' },
    ],
  };
  const report = mapReportAliases(rawReport, labels.reportAliases['customer-list']);
  assert.equal(report.columns?.find((column) => column.key === 'balance')?.description, undefined);
  assert.equal(
    report.columns?.find((column) => column.key === 'available')?.description,
    'Límite de Crédito - Saldo'
  );
  const renamed = mapReportAliases(rawReport, {
    ...labels.reportAliases['customer-list'],
    columns: { balance: 'Deuda', creditLimit: 'Cupo', available: 'Disponible' },
  });
  assert.equal(
    renamed.columns?.find((column) => column.key === 'available')?.description,
    'Cupo - Deuda'
  );
  const columns = buildReportColumns(report, [], new Intl.NumberFormat('es-CR'), true);
  assert.equal(columns[0].description, undefined);
  assert.equal(columns[0].logicalExpression, undefined);
  const comparison = buildComparisonColumns(
    report,
    null,
    {
      comparison: 'Comparación',
      currentPeriod: 'Actual',
      previousPeriod: 'Anterior',
      change: 'Cambio',
      changePercent: '%',
    },
    new Intl.NumberFormat('es-CR'),
    undefined,
    [2025]
  );
  assert.equal(comparison.find((column) => column.key === 'currency')?.description, undefined);
  assert.ok(comparison.some((column) => column.key === 'currency'));
  const pivot = buildPivotReport(
    [{ region: 'Norte', currency: 'CRC', balance: 10 }],
    { key: 'region', label: 'Región' },
    [{ key: 'currency', label: 'Moneda' }],
    report.columns!,
    'Sin valor',
    'Subtotal',
    'sum',
    false,
    new Intl.NumberFormat('es-CR')
  );
  assert.equal(pivot.columns.find((column) => column.key === 'currency')?.description, undefined);
  assert.equal(
    pivot.columns.find((column) => column.key === 'currency')?.logicalExpression,
    undefined
  );
});

test('el listado de artículos muestra sus columnas predeterminadas y parámetros adicionales', () => {
  const defaultKeys = [
    'Id', 'code', 'salesDescription', 'price', 'availableQuantity',
    'IsActive', 'suggestedPrice', 'totalQuantity',
  ];
  const report = {
    key: 'item-list', name: 'Artículos', endpoint: '', filters: [],
    parameters: [{ key: 'family', name: 'Familia', type: 'category', tableName: 'Items' }],
    columns: [
      ...defaultKeys.map(key => ({ key, label: key, defaultVisible: true })),
      ...['family', 'PurchaseDesc'].map(key => ({ key, label: key })),
    ],
  };
  assert.deepEqual(
    buildReportColumns(report, [], new Intl.NumberFormat('es-CR')).map(column => column.key),
    [...defaultKeys, 'family', 'PurchaseDesc']
  );
  assert.deepEqual(
    getDefaultHiddenReportColumnKeys(report, TypeOfOriginEnum.quickbooks_desktop),
    ['family', 'PurchaseDesc']
  );
  assert.deepEqual(
    getDefaultHiddenReportColumnKeys({ ...report, columns: [{ key: 'code', label: 'Código' }] }, undefined),
    []
  );
  const localized = mapReportAliases(
    { ...report, requiredSourceTable: 'Items' },
    getLocaleTexts().pages.clientReports.reportAliases['item-list'],
    TypeOfOriginEnum.quickbooks_desktop
  );
  assert.equal(localized.columns?.find(column => column.key === 'price')?.label, 'Precio de Venta');
  assert.equal(localized.columns?.find(column => column.key === 'suggestedPrice')?.label, 'Precio Público');
  assert.equal(localized.columns?.find(column => column.key === 'totalQuantity')?.label, 'Cantidad Total');
});

test('el listado de clientes muestra columnas dinámicas y usa los defaults compartidos', () => {
  const report = {
    key: 'customer-list',
    name: 'Listado de Clientes',
    endpoint: '',
    filters: [],
    parameters: [
      { key: 'country', name: 'País', type: 'string', tableName: 'Customer' },
      { key: 'customSegment', name: 'Segmento', type: 'string', tableName: 'Customer' },
    ],
    columns: [
      { key: 'Id', label: 'Id Cliente', type: 'string' },
      { key: 'Name', label: 'Código Cliente', type: 'string' },
      { key: 'FullName', label: 'Nombre Completo', type: 'string' },
      { key: 'IsActive', label: 'Activo', type: 'boolean' },
      { key: 'Phone', label: 'Teléfono', type: 'string' },
      { key: 'Email', label: 'Correo Facturación', type: 'string' },
      { key: 'currency', label: 'Moneda', type: 'string' },
      { key: 'customSegment', label: 'Segmento', type: 'string' },
    ],
  } satisfies Parameters<typeof buildReportColumns>[0];

  assert.deepEqual(
    buildReportColumns(report, [], new Intl.NumberFormat('es-CR')).map((column) => column.key),
    ['Id', 'Name', 'FullName', 'IsActive', 'Phone', 'Email', 'customSegment']
  );
  assert.deepEqual(
    getDefaultHiddenReportColumnKeys(report, TypeOfOriginEnum.quickbooks_desktop),
    ['customSegment']
  );
});

test('la fórmula documental del servidor tiene prioridad y resuelve sus operandos', () => {
  const report = mapReportAliases(
    {
      key: 'invoices',
      name: '',
      endpoint: '',
      filters: [],
      columns: [{ key: 'total', label: 'Total', type: 'number', description: 'Σ({Subtotal} * 2)' }],
    },
    {
      ...getLocaleTexts().pages.clientReports.reportAliases.invoices,
      parameters: { Subtotal: 'Base configurable' },
    }
  );
  assert.equal(report.columns?.[0].description, 'Σ(Base configurable * 2)');
});

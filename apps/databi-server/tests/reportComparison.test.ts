import assert from 'node:assert/strict';
import test from 'node:test';
import { buildComparisonResult } from '../reports/comparisonData.js';
import {
  getComparisonPeriod,
  isReportComparisonRequested,
  getAvailableReportComparisonYears,
} from '../reports/reportComparison.js';
import type { ReportStrategy, ReportContext } from '../reports/reportTypes.js';
import { evaluateComparisonMetrics } from '../reports/comparisonMetrics.js';
import type { ServerReportDefinition } from '../reports/reportTypes.js';

const definition: ServerReportDefinition = {
  key: 'test',
  name: 'test',
  endpoint: '/reports/test/run',
  columns: [
    { key: 'customer', label: 'Customer' },
    { key: 'total', label: 'Total', type: 'number' },
  ],
  filters: [],
};

test('la consulta sin filtros reutiliza filas sin copiar y conserva paginación y resumen', async () => {
  const { applyReportQuery } = await import('../reports/reportQuery.js');
  const rows = [
    { customer: 'Ana', total: 10 },
    { customer: 'Luis', total: 20 },
  ];
  const report = { report: 'test', filters: {}, data: rows };
  const all = applyReportQuery(report, { currency: 'all' }, definition, undefined, { paginate: false });
  assert.equal(all.data, rows);
  assert.equal(all.pagination.totalItems, 2);
  assert.equal(all.summary?.values.total, 30);
  const filtered = applyReportQuery(report, { search: 'ana' }, definition, undefined, { paginate: false });
  assert.deepEqual(filtered.data, [rows[0]]);
  assert.equal(filtered.summary?.values.total, 10);
});

test('la exportación conserva las etiquetas de notas de crédito sin confundirlas con IVA', async () => {
  const { generateReportFile } = await import('../reports/exportPipeline.js');
  const file = await generateReportFile(
    {
      ...definition,
      key: 'total-billing',
      columns: [{ key: 'iva', label: 'Notas de crédito', type: 'number' }],
    },
    { report: 'total-billing', filters: {}, data: [{ currency: 'USD', iva: 10 }] },
    'print'
  );
  const html = file.body.toString('utf8');
  assert.ok(html.includes('<th>Notas de crédito</th>'));
  assert.ok(!html.includes('<th>IVA</th>'));
  assert.ok(html.includes('Facturación total'));
});

test('la exportación localiza por reporte y respeta los encabezados explícitos', async () => {
  const { getReportTexts } = await import('@ikxvxn/databi-sharedtypes');
  const { generateReportFile } = await import('../reports/exportPipeline.js');
  for (const [key, aliases] of Object.entries(getReportTexts().reportAliases)) {
    const file = await generateReportFile(
      {
        ...definition,
        key,
        columns: Object.keys(aliases.columns).map(columnKey => ({
          key: columnKey,
          label: columnKey,
        })),
      },
      { report: key, filters: {}, data: [] },
      'print'
    );
    const html = file.body.toString('utf8');
    for (const label of Object.values(aliases.columns))
      assert.ok(html.includes(`<th>${label}</th>`), `${key}: ${label}`);
  }
  const file = await generateReportFile(
    { ...definition, key: 'invoices' },
    { report: 'invoices', filters: {}, data: [] },
    'print',
    undefined,
    'Mi reporte',
    undefined,
    [{ key: 'total', label: 'Mi importe', format: 'number' }]
  );
  const html = file.body.toString('utf8');
  assert.ok(html.includes('<th>Mi importe</th>'));
  assert.ok(html.includes('Mi reporte'));
});

test('el servidor reutiliza el catálogo y reconoce tipos numéricos al exportar y consultar', async () => {
  const { getReportTexts } = await import('@ikxvxn/databi-sharedtypes');
  const { getServerTexts } = await import('../i18n/index.js');
  const { generateReportFile } = await import('../reports/exportPipeline.js');
  const { applyReportQuery } = await import('../reports/reportQuery.js');
  assert.deepEqual(getServerTexts().REPORT_ALIASES, getReportTexts().reportAliases);
  assert.deepEqual(getServerTexts().REPORT_COLUMN_LABELS, getReportTexts().columnLabels);
  const numericDefinition = {
    ...definition,
    columns: [
      { key: 'total', label: 'Monto personalizado', type: 'numeric_continuous' },
      { key: 'customer', label: 'Cliente personalizado' },
    ],
  };
  const result = applyReportQuery(
    {
      report: 'test',
      filters: {},
      data: [
        { customer: 'Ana', currency: 'CRC', total: 10 },
        { customer: 'Luis', currency: 'CRC', total: 2 },
      ],
    },
    { sortBy: 'total', sortDirection: 'asc' },
    numericDefinition
  );
  assert.deepEqual(
    result.data.map(row => row.total),
    [2, 10]
  );
  const file = await generateReportFile(numericDefinition, result, 'print');
  const html = file.body.toString('utf8');
  assert.ok(html.includes('<th>Monto personalizado</th>'));
  assert.ok(html.includes('<th>Cliente personalizado</th>'));
  assert.ok(html.includes('₡10,00'));
  assert.ok(html.includes('₡12,00'));
  assert.ok(html.includes('>Total general (CRC)<'));
});

test('la carga inicial no pide historicos y los reportes sin filtro temporal nunca los ejecutan', () => {
  const dated = { ...definition, filters: [{ key: 'startDate', type: 'date' as const }] };
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  assert.equal(isReportComparisonRequested(filters, dated), false);
  assert.equal(
    isReportComparisonRequested({ ...filters, comparison: { enabled: false } }, dated),
    false
  );
  assert.equal(
    isReportComparisonRequested({ ...filters, comparison: { enabled: true, years: [] } }, dated),
    true
  );
  assert.equal(
    isReportComparisonRequested(
      { ...filters, comparison: { enabled: true, years: [2025] } },
      dated
    ),
    true
  );
  assert.equal(
    isReportComparisonRequested({ ...filters, comparison: { enabled: true } }, definition),
    false
  );
  assert.equal(
    isReportComparisonRequested(
      { ...filters, comparison: { enabled: true } },
      { ...dated, columns: [] }
    ),
    false
  );
});

test('la disponibilidad ligera no ejecuta el reporte actual ni los historicos completos', async context => {
  const year = new Date().getUTCFullYear();
  const execute = context.mock.fn(async () => ({ report: 'test', data: [] }));
  const discover = context.mock.fn(async () => [year - 1]);
  const strategy: ReportStrategy<Record<string, unknown>, unknown> = {
    definition: { ...definition, filters: [{ key: 'startDate', type: 'date' }] },
    validateFilters: filters => filters,
    execute,
    getAvailableComparisonYears: discover,
  };
  const reportContext = {} as ReportContext;
  const filters = { startDate: `01-01-${year}`, endDate: `31-01-${year}` };
  assert.deepEqual(await getAvailableReportComparisonYears(strategy, filters, reportContext), [
    year - 1,
  ]);
  assert.equal(execute.mock.callCount(), 0);
  assert.equal(discover.mock.callCount(), 1);
  assert.deepEqual(
    await getAvailableReportComparisonYears(
      { ...strategy, definition: { ...strategy.definition, columns: [] } },
      filters,
      reportContext
    ),
    []
  );
  assert.equal(discover.mock.callCount(), 1);
});

test('el fallback historico no ejecuta el periodo actual y conserva los diez periodos previos', async context => {
  const year = new Date().getUTCFullYear();
  const execute = context.mock.fn(async (filters: Record<string, unknown>) => ({
    report: 'test',
    data: String(filters.startDate).endsWith(String(year - 1)) ? [{ total: 1 }] : [],
  }));
  const strategy: ReportStrategy<Record<string, unknown>, unknown> = {
    definition: { ...definition, filters: [{ key: 'startDate', type: 'date' }] },
    validateFilters: filters => filters,
    execute,
  };
  assert.deepEqual(
    await getAvailableReportComparisonYears(
      strategy,
      { startDate: `01-01-${year}`, endDate: `31-01-${year}` },
      {} as ReportContext
    ),
    [year - 1]
  );
  assert.equal(execute.mock.callCount(), 10);
  assert.ok(
    execute.mock.calls.every(call => !String(call.arguments[0].startDate).endsWith(String(year)))
  );
});

test('evalúa fórmulas compuestas de comparación', () => {
  assert.deepEqual(
    evaluateComparisonMetrics(
      [
        {
          key: 'change_total',
          currentKey: 'current_total',
          comparedKey: 'previous_total',
          formula: 'difference',
        },
        {
          key: 'changePercent_total',
          currentKey: 'current_total',
          comparedKey: 'previous_total',
          formula: 'percentageChange',
        },
      ],
      { current_total: 120, previous_total: 100 }
    ),
    { change_total: 20, changePercent_total: 20 }
  );
});

test('desplaza un rango al año anterior', () => {
  assert.deepEqual(getComparisonPeriod({ startDate: '01-01-2026', endDate: '31-03-2026' }, -1), {
    key: '2025',
    startDate: '01-01-2025',
    endDate: '31-03-2025',
  });
});

test('ajusta el 29 de febrero al último día del año no bisiesto', () => {
  assert.deepEqual(getComparisonPeriod({ startDate: '29-02-2024', endDate: '29-02-2024' }, -1), {
    key: '2023',
    startDate: '28-02-2023',
    endDate: '28-02-2023',
  });
});

test('las comparaciones reconocen los tipos numéricos compartidos', () => {
  for (const type of ['numeric_discrete', 'numeric_continuous', 'NUMBER']) {
    const result = buildComparisonResult(
      [{ customer: 'A', total: 120 }],
      [{ customer: 'A', total: 100 }],
      { ...definition, columns: [{ key: 'customer', label: 'Cliente' }, { key: 'total', label: 'Total', type }] },
      'Total general',
      {
        current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
        previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
      }
    );
    const row = result.data.find(row => row.comparisonType === 'row')!;
    assert.equal(row.current_total, 120);
    assert.equal(row.change_total, 20);
  }
});

test('calcula totales y variación absoluta y porcentual', () => {
  const result = buildComparisonResult(
    [
      { customer: 'A', total: 120 },
      { customer: 'B', total: 50 },
    ],
    [
      { customer: 'A', total: 100 },
      { customer: 'C', total: 40 },
    ],
    definition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.deepEqual(result?.data, [
    {
      comparisonLabel: 'Total general',
      current_total: 170,
      previous_total: 140,
      change_total: 30,
      changePercent_total: (30 / 140) * 100,
      comparisonType: 'total',
    },
    {
      comparisonLabel: 'A',
      filterValues: { customer: 'A', total: 120 },
      current_total: 120,
      previous_total: 100,
      change_total: 20,
      changePercent_total: 20,
      comparisonType: 'row',
    },
    {
      comparisonLabel: 'B',
      filterValues: { customer: 'B', total: 50 },
      current_total: 50,
      previous_total: 0,
      change_total: 50,
      changePercent_total: null,
      comparisonType: 'row',
    },
    {
      comparisonLabel: 'C',
      filterValues: { customer: 'C', total: 40 },
      current_total: 0,
      previous_total: 40,
      change_total: -40,
      changePercent_total: -100,
      comparisonType: 'row',
    },
  ]);
});

test('suma varias filas del mismo grupo antes de comparar', () => {
  const result = buildComparisonResult(
    [
      { customer: 'A', total: 70 },
      { customer: 'A', total: 50 },
    ],
    [{ customer: 'A', total: 100 }],
    definition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.equal(result?.data[0]?.current_total, 120);
  assert.equal(result?.data[0]?.change_total, 20);
});

test('compara cada moneda en una fila independiente', () => {
  const currencyDefinition: ServerReportDefinition = {
    ...definition,
    columns: [
      { key: 'customer', label: 'Customer' },
      { key: 'currency', label: 'Currency' },
      { key: 'total', label: 'Total', type: 'number' },
    ],
  };
  const result = buildComparisonResult(
    [
      { customer: 'A', currency: 'CRC', total: 120 },
      { customer: 'A', currency: 'USD', total: 50 },
    ],
    [
      { customer: 'A', currency: 'CRC', total: 100 },
      { customer: 'A', currency: 'USD', total: 40 },
    ],
    currencyDefinition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.deepEqual(result?.data, [
    {
      comparisonLabel: 'Total general',
      currency: 'CRC',
      current_total: 120,
      previous_total: 100,
      change_total: 20,
      changePercent_total: 20,
      comparisonType: 'total',
    },
    {
      comparisonLabel: 'Total general',
      currency: 'USD',
      current_total: 50,
      previous_total: 40,
      change_total: 10,
      changePercent_total: 25,
      comparisonType: 'total',
    },
    {
      comparisonLabel: 'A',
      currency: 'CRC',
      filterValues: { customer: 'A', currency: 'CRC', total: 120 },
      current_total: 120,
      previous_total: 100,
      change_total: 20,
      changePercent_total: 20,
      comparisonType: 'row',
    },
    {
      comparisonLabel: 'A',
      currency: 'USD',
      filterValues: { customer: 'A', currency: 'USD', total: 50 },
      current_total: 50,
      previous_total: 40,
      change_total: 10,
      changePercent_total: 25,
      comparisonType: 'row',
    },
  ]);
});

test('preserva importes normalizados por periodo para recalcular comparativas', () => {
  const currencyDefinition: ServerReportDefinition = {
    ...definition,
    columns: [
      { key: 'customer', label: 'Customer' },
      { key: 'currency', label: 'Currency' },
      { key: 'total', label: 'Total', type: 'number' },
      { key: 'paymentRelationPercentage', label: 'Payment relation', type: 'number', format: 'percent' },
    ],
  };
  const result = buildComparisonResult(
    [
      {
        customer: 'A', currency: 'CRC', total: 100,
        paymentRelationPercentage: 25,
        _homeCurrency: { currency: 'CRC', values: { total: '100' } },
      },
      {
        customer: 'B', currency: 'USD', total: 10,
        paymentRelationPercentage: 50,
        _homeCurrency: { currency: 'CRC', values: { total: '5200' } },
      },
    ],
    [
      {
        customer: 'A', currency: 'CRC', total: 80,
        paymentRelationPercentage: 20,
        _homeCurrency: { currency: 'CRC', values: { total: '80' } },
      },
      {
        customer: 'B', currency: 'USD', total: 5,
        paymentRelationPercentage: 10,
        _homeCurrency: { currency: 'CRC', values: { total: '2550' } },
      },
    ],
    currencyDefinition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.deepEqual(result?.data.filter(row => row.comparisonType === 'row').map(row => row._homeCurrency), [
    { currency: 'CRC', values: { current_total: '100', previous_total: '80' } },
    { currency: 'CRC', values: { current_total: '5200', previous_total: '2550' } },
  ]);
  assert.equal(result?.data[0]?.current_paymentRelationPercentage, undefined);
  assert.equal(result?.data[2]?.current_paymentRelationPercentage, 25);
});

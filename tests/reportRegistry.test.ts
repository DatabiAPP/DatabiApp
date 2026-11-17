import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReportContext } from '../reports/reportTypes.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const {
  getReportCatalog,
  getReportCatalogForTables: getReportCatalogForOrigin,
  getReportStrategy: getReportStrategyForOrigin,
  getReportProvider,
} = await import(
  '../reports/reportRegistry.js'
);
const { parseReportDate } = await import('../reports/dateUtils.js');
const { getServerTexts } = await import('../i18n/index.js');
const { reportColumnKeys } = await import('@ikxvxn/databi-sharedtypes');
const { TypeOfOriginEnum } = await import('@ikxvxn/databi-sharedtypes');
const { getReportProviderFromHandler } = await import('../externalDbHelpers/originStrategyHandlers.js');
const quickBooksDesktopOrigin = 'quickbooks_desktop';
const getReportCatalogForTables = (tableNames: Iterable<string>, lang?: string) =>
  getReportCatalogForOrigin(quickBooksDesktopOrigin, tableNames, lang);
const getReportStrategy = (reportKey: string, lang?: string) =>
  getReportStrategyForOrigin(reportKey, quickBooksDesktopOrigin, lang);
const { GeoDataCache } = await import('../utils/geoDataCache.js');
const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');

test('expone el catálogo de reportes registrados', () => {
  const catalog = getReportCatalog();

  assert.deepEqual(
    catalog.map(report => report.key),
    [
      'invoices',
      'total-billing',
      'sales',
      'billing-payments-by-customer',
      'customer-list',
      'accounts-receivable-aging',
      'customers-without-sales',
      'item-list',
      'item-costs',
      'items-without-sales',
    ]
  );
  assert.equal(catalog[0]?.filters.length, 2);
  assert.equal(catalog[1]?.filters.length, 2);
  assert.equal(catalog[2]?.filters.length, 2);
  assert.equal(catalog[3]?.filters.length, 2);
  assert.equal(catalog[4]?.filters.length, 0);
  assert.equal(catalog[5]?.filters.length, 2);
  assert.equal(catalog[6]?.filters.length, 2);
  assert.equal(catalog[7]?.filters.length, 0);
  assert.equal(catalog[8]?.filters.length, 0);
  assert.equal(catalog[9]?.filters.length, 2);
  assert.deepEqual(catalog[0], {
    key: 'invoices',
    name: 'invoices',
    endpoint: '/reports/invoices/run',
    requiredSourceTable: 'Invoice',
    columns: [
      {
        key: reportColumnKeys.customerName,
        label: getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.customerName],
      },
      {
        key: reportColumnKeys.subtotal,
        label: getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.subtotal],
        type: 'number',
      },
      {
        key: reportColumnKeys.tax,
        label: getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.tax],
        type: 'number',
      },
      {
        key: reportColumnKeys.total,
        label: getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.total],
        type: 'number',
      },
    ],
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  });
  assert.ok(catalog.every(report => (report.columns?.length ?? 0) > 0));
});

test('requiere proveedor de reportes explícito y no usa QBD como fallback', () => {
  const fakeProvider = {
    getReportStrategy: () => ({}),
    getReportCatalog: () => [],
    getReportCatalogForTables: () => [],
  };
  assert.equal(getReportProviderFromHandler({ reports: fakeProvider as never }), fakeProvider);
  assert.throws(
    () => getReportStrategyForOrigin('invoices', 'unknown-origin'),
    (error: { status?: number; message?: string }) =>
      error.status === 404 && error.message === getServerTexts().REPORT_SOURCE_UNSUPPORTED
  );
  assert.equal(
    getReportProvider(quickBooksDesktopOrigin).getReportCatalog().length,
    10
  );
});

test('valida fechas compartidas en formato DD-MM-YYYY', () => {
  assert.equal(
    parseReportDate('12-03-2026', 'startDate').toISOString(),
    '2026-03-12T00:00:00.000Z'
  );
  assert.throws(() => parseReportDate('2026-03-12', 'startDate'));
  assert.throws(() => parseReportDate('31-02-2026', 'startDate'));
});

test('el catálogo deriva los operandos necesarios desde la regla compuesta', () => {
  const catalog = getReportCatalog();
  const sales = catalog.find(report => report.key === 'sales');
  const billing = catalog.find(report => report.key === 'total-billing');
  assert.deepEqual(sales?.columns?.find(column => column.key === 'netSales')?.dependsOn, [
    'invoiceBilling',
    'salesReceiptBilling',
    'creditMemoBilling',
  ]);
  assert.deepEqual(billing?.columns?.find(column => column.key === 'total')?.dependsOn, [
    'subtotal',
    'iva',
  ]);
  assert.deepEqual(sales?.columns?.find(column => column.key === 'invoiceBilling')?.dependsOn, []);
});

test('la ayuda de facturas refleja la fórmula configurada sin mutar el catálogo', async () => {
  const provider = getReportProvider(quickBooksDesktopOrigin)!;
  const catalog = getReportCatalog();
  const externalDb = { typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop } as ReportContext['externalDb'];
  for (const [parameters, expected] of [
    [[], 'Σ({Subtotal} + {SalesTaxTotal})'],
    [[{ name: 'invoiceBilling', tableName: 'Invoice', populationMethod: 'logical_rule',
      expression: 'Subtotal * 2' }], 'Σ({Subtotal} * 2)'],
  ] as const) {
    const enriched = await provider.enrichReportCatalog!(catalog, externalDb, [...parameters]);
    for (const [reportKey, columnKey] of [['invoices', 'total'], ['billing-payments-by-customer', 'totalBilling']]) {
      assert.equal(enriched.find(report => report.key === reportKey)?.columns
        ?.find(column => column.key === columnKey)?.description, expected);
    }
  }
  assert.equal(catalog[0].columns?.find(column => column.key === 'total')?.description, undefined);
});

test('filtra el catálogo según las tablas de la fuente', () => {
  const catalog = getReportCatalogForTables(['Invoice']);

  assert.deepEqual(
    catalog.map(report => report.key),
    ['invoices', 'billing-payments-by-customer', 'accounts-receivable-aging']
  );

  assert.ok(
    getReportCatalogForTables(['Invoice', 'CreditMemo']).some(
      report => report.key === 'total-billing'
    )
  );
  assert.equal(
    getReportCatalogForTables(['Invoice', 'CreditMemo']).some(report => report.key === 'sales'),
    false
  );
  assert.ok(
    getReportCatalogForTables(['Invoice', 'SalesReceipt', 'CreditMemo']).some(
      report => report.key === 'sales'
    )
  );
});

test('resuelve la Strategy de invoices por su clave pública', () => {
  const strategy = getReportStrategy('invoices');

  assert.equal(strategy.definition.key, 'invoices');
  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

test('rechaza una Strategy inexistente con 404', () => {
  assert.throws(
    () => getReportStrategy('missing'),
    (error: { status?: number; message?: string }) =>
      error.status === 404 && error.message === 'Reporte no encontrado'
  );
});

test('rechaza rangos de fechas inválidos', () => {
  const strategy = getReportStrategy('invoices');

  assert.throws(() =>
    strategy.validateFilters({
      startDate: '01-02-2026',
      endDate: '31-01-2026',
    })
  );
});

test('valida los filtros de facturación total', () => {
  const strategy = getReportStrategy('total-billing');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

test('valida los filtros de Ventas Netas', () => {
  const strategy = getReportStrategy('sales');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

test('valida los filtros de análisis de facturación y pagos por cliente', () => {
  const strategy = getReportStrategy('billing-payments-by-customer');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

test('mantiene abiertos los filtros del listado de clientes', () => {
  const strategy = getReportStrategy('customer-list');

  assert.deepEqual(strategy.validateFilters({ status: 'active' }), { status: 'active' });
});

test('el listado resuelve las dimensiones geograficas guardadas como identificadores', async context => {
  const geoCache = GeoDataCache.getInstance();
  const load = context.mock.method(geoCache, 'ensureLoaded', async () => {});
  context.mock.method(
    geoCache,
    'resolveGeoRefToAncestry',
    (ref: Parameters<typeof geoCache.resolveGeoRefToAncestry>[0]) => {
      if (ref.districtId !== 20101) return null;
      return {
        provincia: { idProvincia: 2, nombre: 'Alajuela' },
        canton: { idCanton: 201, idProvincia: 2, nombre: 'Alajuela' },
        distrito: { idDistrito: 20101, idCanton: 201, nombre: 'Alajuela' },
      };
    }
  );
  const registry = DynamicModelRegistry.getInstance();
  context.mock.method(
    registry,
    'getDynamicModel',
    () =>
      ({
        aggregate: () => ({
          exec: async () => [
            {
              name: 'Ana',
              balance: 10,
              creditLimit: 30,
              available: 20,
              currency: 'CRC',
              location: { provinceId: 2, cantonId: 201, districtId: 20101 },
            },
            {
              name: 'Beto',
              balance: 5,
              creditLimit: 15,
              available: 10,
              currency: 'CRC',
              location: null,
            },
          ],
        }),
      } as unknown as ReturnType<typeof registry.getDynamicModel>)
  );
  const reportContext = {
    externalDb: {
      _id: 'source',
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      tables: [{ name: 'Customer', params: [] }],
    },
    tenantConnection: {},
  } as unknown as ReportContext;
  const result = await getReportStrategy('customer-list').execute({}, reportContext);
  const rows = result.data as Array<Record<string, unknown>>;
  assert.equal(rows[0]._homeCurrency, undefined);
  assert.equal(result.summary?.homeCurrency, undefined);
  assert.deepEqual(rows[0].location, {
    provinceId: 2,
    cantonId: 201,
    districtId: 20101,
    provincia: 'Alajuela',
    canton: 'Alajuela',
    distrito: 'Alajuela',
  });
  assert.equal(rows[1].location, null);
  assert.equal(load.mock.callCount(), 1);
  for (const part of ['provincia', 'canton', 'distrito']) {
    const grouped = await getReportStrategy('customer-list').execute(
      { groupBy: `location.${part}` },
      reportContext
    );
    assert.ok(
      (grouped.data as Array<Record<string, unknown>>).some(
        row => row.groupValue === 'Alajuela' && row.rowType === 'subtotal'
      )
    );
  }
  context.mock.method(
    registry,
    'getDynamicModel',
    () =>
      ({
        aggregate: () => ({
          exec: async () => [
            {
              name: 'Beto',
              balance: 5,
              creditLimit: 15,
              available: 10,
              currency: 'CRC',
              location: null,
            },
          ],
        }),
      } as unknown as ReturnType<typeof registry.getDynamicModel>)
  );
  load.mock.resetCalls();
  const withoutLocation = await getReportStrategy('customer-list').execute({}, reportContext);
  assert.equal((withoutLocation.data as Array<Record<string, unknown>>)[0].location, null);
  assert.equal(load.mock.callCount(), 0);
});

test('valida los filtros de antigüedad de cuentas por cobrar', () => {
  const strategy = getReportStrategy('accounts-receivable-aging');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

test('antigüedad conserva los motivos USD ausentes y abonos sin equivalente', async context => {
  const registry = DynamicModelRegistry.getInstance();
  context.mock.method(
    registry,
    'getDynamicModel',
    () =>
      ({
        aggregate: () => ({
          exec: async () => [
            {
              date: new Date('2026-01-15T00:00:00Z'),
              number: 'INV-1',
              customer: 'Ana',
              currency: 'USD',
              amount: 100,
              payments: 25,
              balance: 75,
              dueDate: new Date('2026-01-10T00:00:00Z'),
              _homeCurrency: {
                currency: 'CRC', values: { totalAmount: null, totalPayments: null, totalBalance: null },
                reasons: { totalAmount: 'missing-data', totalPayments: 'unsupported', totalBalance: 'missing-data' },
              },
            },
          ],
        }),
      } as unknown as ReturnType<typeof registry.getDynamicModel>)
  );
  const reportContext = {
    externalDb: {
      _id: 'source',
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      tables: [{ name: 'Invoice', params: [] }],
    },
    tenantConnection: {},
  } as unknown as ReportContext;
  const result = await getReportStrategy('accounts-receivable-aging').execute(
    { startDate: '01-01-2026', endDate: '31-01-2026' },
    reportContext
  );
  const row = (result.data as Array<Record<string, unknown>>)[0];
  assert.deepEqual(row._homeCurrency, {
    currency: 'CRC',
    values: { totalAmount: null, totalPayments: null, totalBalance: null },
    reasons: {
      totalAmount: 'missing-data',
      totalPayments: 'unsupported',
      totalBalance: 'missing-data',
    },
  });
});

test('valida los filtros de clientes sin ventas', () => {
  const strategy = getReportStrategy('customers-without-sales');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

test('mantiene abiertos los filtros del listado de artículos', () => {
  const strategy = getReportStrategy('item-list');

  assert.deepEqual(strategy.validateFilters({ category: 'inventory' }), {
    category: 'inventory',
  });
});

test('mantiene abiertos los filtros del listado de artículos y costos', () => {
  const strategy = getReportStrategy('item-costs');

  assert.deepEqual(strategy.validateFilters({ family: 'bikes' }), {
    family: 'bikes',
  });
});

test('valida los filtros de artículos sin ventas', () => {
  const strategy = getReportStrategy('items-without-sales');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }
  );
});

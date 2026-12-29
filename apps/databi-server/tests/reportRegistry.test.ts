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
const { default: VirtualParamModel } = await import('../models/virtualParamModel.js');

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
        key: 'customerHierarchy',
        label: getServerTexts().CUSTOMER_HIERARCHY_COLUMN,
        type: 'string',
      },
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

test('el catálogo mantiene las columnas estándar y no ofrece parámetros sin soporte en Ventas', async () => {
  const catalog = getReportCatalog();
  const sales = catalog.find(report => report.key === 'sales');
  const billing = catalog.find(report => report.key === 'total-billing');
  assert.deepEqual(sales?.columns?.map(column => column.key), [
    'customerHierarchy',
    'currency',
    'customerName',
    'netSales',
  ]);
  assert.equal(sales?.viewFeatures?.pivot, false);
  const provider = getReportProvider(quickBooksDesktopOrigin)!;
  const enriched = await provider.enrichReportCatalog!(
    catalog,
    { typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop } as ReportContext['externalDb'],
    []
  );
  assert.deepEqual(enriched.find(report => report.key === 'sales')?.parameters, []);
  assert.deepEqual(billing?.columns?.find(column => column.key === 'total')?.dependsOn, [
    'subtotal',
    'iva',
  ]);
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
    assert.equal(enriched.find(report => report.key === 'invoices')?.columns
      ?.find(column => column.key === 'total')?.description, expected);
    assert.equal(enriched.find(report => report.key === 'billing-payments-by-customer')?.columns
      ?.find(column => column.key === 'totalBilling')?.description,
      `${expected} + Σ({TotalAmount}) − Σ({Subtotal} + {SalesTaxTotal})`);
    assert.equal(enriched.find(report => report.key === 'billing-payments-by-customer')?.columns
      ?.find(column => column.key === 'paymentRelationPercentage')?.description,
      getServerTexts().REPORT_PAYMENT_RATE_DESCRIPTION);
  }
  assert.equal(catalog[0].columns?.find(column => column.key === 'total')?.description, undefined);
  const enriched = await provider.enrichReportCatalog!(catalog, externalDb, [
    { name: 'salesReceiptBilling', tableName: 'SalesReceipt', populationMethod: 'logical_rule', expression: 'TotalAmount * 2' },
    { name: 'creditMemoBilling', tableName: 'CreditMemo', populationMethod: 'logical_rule', expression: 'Subtotal' },
  ]);
  assert.equal(enriched.find(report => report.key === 'billing-payments-by-customer')?.columns
    ?.find(column => column.key === 'totalBilling')?.description,
    'Σ({Subtotal} + {SalesTaxTotal}) + Σ({TotalAmount} * 2) − Σ({Subtotal})');
  assert.equal(enriched.find(report => report.key === 'sales')?.columns
    ?.find(column => column.key === 'netSales')?.description,
    'Σ({Invoice.Subtotal}) + Σ({SalesReceipt.Subtotal}) − Σ({CreditMemo.Subtotal})');
});

test('el listado de clientes enriquece columnas sin ampliar los filtros reportables', async () => {
  const provider = getReportProvider(quickBooksDesktopOrigin)!;
  const report = getReportCatalog().find(item => item.key === 'customer-list')!;
  const externalDb = {
    typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
    tables: [{
      name: 'Customer',
      params: [
        { name: 'configuredRegion', type: 'string' },
        { name: 'internalSetting', type: 'string', configurationParam: true },
      ],
    }],
  } as ReportContext['externalDb'];
  const enriched = await provider.enrichReportCatalog!(
    [report],
    externalDb,
    [{ name: 'customCategory', tableName: 'Customer', parameterType: 'category' }],
    'es'
  );
  const customerList = enriched[0];
  const columnKeys = new Set(customerList.columns?.map(column => column.key));
  const filterParameterKeys = new Set(customerList.parameters?.map(parameter => parameter.key));

  for (const key of [
    'Id',
    'Name',
    'FullName',
    'IsActive',
    'Phone',
    'Email',
    'currency',
    'Sublevel',
    'personalId',
    'configuredRegion',
    'customCategory',
  ]) {
    assert.ok(columnKeys.has(key), `expected customer-list column ${key}`);
  }
  assert.equal(columnKeys.has('EditSequence'), false);
  assert.equal(columnKeys.has('internalSetting'), false);
  assert.equal(customerList.columns?.filter(column => column.key === 'currency').length, 1);
  assert.equal(columnKeys.has('CurrencyName'), false);
  assert.equal(customerList.columns?.find(column => column.key === 'Id')?.label, 'Id Cliente');
  assert.equal(
    customerList.columns?.find(column => column.key === 'FullName')?.label,
    'Nombre Completo'
  );
  assert.equal(filterParameterKeys.has('country'), true);
  assert.equal(filterParameterKeys.has('contact'), false);
  assert.equal(filterParameterKeys.has('configuredRegion'), false);
});

test('filtra el catálogo según las tablas de la fuente', () => {
  const catalog = getReportCatalogForTables(['Invoice']);

  assert.deepEqual(
    catalog.map(report => report.key),
    ['invoices', 'sales', 'accounts-receivable-aging']
  );
  assert.deepEqual(
    getReportCatalogForTables(['Invoice', 'ReceivePayment']).map(report => report.key),
    ['invoices', 'sales', 'billing-payments-by-customer', 'accounts-receivable-aging']
  );

  assert.ok(
    getReportCatalogForTables(['Invoice', 'CreditMemo']).some(
      report => report.key === 'total-billing'
    )
  );
  assert.ok(
    getReportCatalogForTables(['Invoice', 'CreditMemo']).some(report => report.key === 'sales')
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

test('valida el criterio de cliente de Ventas por cliente', () => {
  const strategy = getReportStrategy('sales');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
      salesCustomerMode: 'customerCurrency',
    }
  );
  assert.deepEqual(
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
      salesCustomerMode: 'consolidated',
    }),
    {
      startDate: '01-01-2026',
      endDate: '31-01-2026',
      salesCustomerMode: 'consolidated',
    }
  );
  assert.throws(() =>
    strategy.validateFilters({
      startDate: '01-01-2026',
      endDate: '31-01-2026',
      salesCustomerMode: 'invalid',
    })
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
  assert.deepEqual(strategy.definition.viewFeatures, {
    totals: false,
    pivot: false,
    ranking: false,
  });
});

test('el listado proyecta campos y parámetros visibles y excluye configuración', async context => {
  let pipeline: Record<string, unknown>[] = [];
  const registry = DynamicModelRegistry.getInstance();
  context.mock.method(
    registry,
    'getDynamicModel',
    () =>
      ({
        collection: { find: () => ({ toArray: async () => [] }) },
        aggregate: (nextPipeline: Record<string, unknown>[]) => {
          pipeline = nextPipeline;
          return { exec: async () => [] };
        },
      } as unknown as ReturnType<typeof registry.getDynamicModel>)
  );
  const reportContext = {
    externalDb: {
      _id: 'source',
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      tables: [{
        name: 'Customer',
        params: [
          { name: 'configuredRegion', type: 'string' },
          { name: 'internalSetting', type: 'string', configurationParam: true },
        ],
      }],
    },
    tenantConnection: {},
  } as unknown as ReportContext;

  await getReportStrategy('customer-list').execute({}, reportContext);

  const projection = pipeline[0]?.$project as Record<string, unknown>;
  assert.ok(Object.hasOwn(projection, 'Sublevel'));
  assert.ok(Object.hasOwn(projection, 'personalId'));
  assert.ok(Object.hasOwn(projection, 'configuredRegion'));
  assert.equal(Object.hasOwn(projection, 'EditSequence'), false);
  assert.equal(Object.hasOwn(projection, 'internalSetting'), false);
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
        collection: { find: () => ({ toArray: async () => [] }) },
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
        row => row.groupValue === 'Alajuela' && row.rowType === 'detail'
      )
    );
    assert.ok(
      (grouped.data as Array<Record<string, unknown>>).every(row => row.rowType !== 'subtotal')
    );
  }
  context.mock.method(
    registry,
    'getDynamicModel',
    () =>
      ({
        collection: { find: () => ({ toArray: async () => [] }) },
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

test('No Ventas y Facturación Pagos mantienen período, sin totales ni pivote ni ranking', () => {
  for (const key of ['customers-without-sales', 'items-without-sales', 'billing-payments-by-customer']) {
    const { definition } = getReportStrategy(key);
    assert.deepEqual(definition.viewFeatures, { totals: false, pivot: false, ranking: false });
    assert.deepEqual(definition.filters.map(filter => filter.key), ['startDate', 'endDate']);
  }
  assert.deepEqual(getReportStrategy('customers-without-sales').definition.columns?.map(column => column.key),
    ['customerHierarchy', 'alias', 'customerName', 'lastPurchaseDate', 'lastPurchaseAmount']);
  assert.deepEqual(getReportStrategy('items-without-sales').definition.columns?.map(column => column.key),
    ['code', 'description', 'lastSaleDate', 'lastSaleQuantity', 'lastPurchaseDate', 'lastPurchaseQuantity']);
});

test('mantiene abiertos los filtros del listado de artículos', () => {
  const strategy = getReportStrategy('item-list');

  assert.deepEqual(strategy.validateFilters({ category: 'inventory' }), {
    category: 'inventory',
  });
  assert.deepEqual(strategy.definition.viewFeatures, { totals: false, pivot: false, ranking: false });
});

test('el listado de artículos publica y proyecta campos y parámetros con reglas calculadas', async context => {
  const provider = getReportProvider(quickBooksDesktopOrigin)!;
  const strategy = getReportStrategy('item-list');
  const externalDb = {
    _id: 'source',
    typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
    tables: [{
      name: 'Items',
      params: [
        { name: 'customField', type: 'string' },
        { name: 'internalSetting', type: 'string', configurationParam: true },
      ],
    }],
  } as unknown as ReportContext['externalDb'];
  const virtualParams = [
    { name: 'customField', tableName: 'Items', parameterType: 'text' },
    { name: 'customRule', tableName: 'Items', parameterType: 'numeric_continuous',
      populationMethod: 'logical_rule', expression: 'SalesPrice * 2' },
    { name: 'internalSetting', tableName: 'Items', parameterType: 'text' },
  ];
  const [report] = await provider.enrichReportCatalog!(
    [strategy.definition], externalDb, virtualParams, 'es'
  );
  const keys = report.columns!.map(column => column.key);
  assert.deepEqual(keys.slice(0, 8), [
    'Id', 'code', 'salesDescription', 'price', 'availableQuantity', 'IsActive',
    'suggestedPrice', 'totalQuantity',
  ]);
  assert.deepEqual(report.columns?.filter(column => column.defaultVisible).map(column => column.key), keys.slice(0, 8));
  for (const key of ['PurchaseDesc', 'family', 'customField', 'customRule']) {
    assert.ok(keys.includes(key), key);
  }
  for (const key of ['Name', 'SalesPrice', 'publicPrice', 'EditSequence', 'internalSetting']) {
    assert.equal(keys.includes(key), false, key);
  }
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(report.columns?.find(column => column.key === 'suggestedPrice')?.label, 'Precio Público');
  assert.match(report.columns?.find(column => column.key === 'suggestedPrice')?.description ?? '', /VATRate/);
  const [customPriceReport] = await provider.enrichReportCatalog!([strategy.definition], externalDb, [
    ...virtualParams,
    { name: 'publicPrice', tableName: 'Items', populationMethod: 'logical_rule', expression: 'SalesPrice * 2' },
  ], 'es');
  assert.equal(customPriceReport.columns?.find(column => column.key === 'suggestedPrice')?.description, 'SalesPrice * 2');
  assert.equal(report.parameters?.some(parameter => parameter.key === 'customField'), false);

  context.mock.method(VirtualParamModel, 'find', () => ({
    select: () => ({ lean: () => ({ exec: async () => virtualParams }) }),
  }) as unknown as ReturnType<typeof VirtualParamModel.find>);
  let pipeline: Record<string, unknown>[] = [];
  const registry = DynamicModelRegistry.getInstance();
  context.mock.method(registry, 'getDynamicModel', () => ({
    aggregate: (nextPipeline: Record<string, unknown>[]) => {
      pipeline = nextPipeline;
      return { exec: async () => [] };
    },
  }) as unknown as ReturnType<typeof registry.getDynamicModel>);
  await strategy.execute({}, { externalDb, tenantConnection: {} } as unknown as ReportContext);
  const calculations = pipeline[0].$set as Record<string, unknown>;
  const projection = pipeline[1].$project as Record<string, unknown>;
  for (const key of ['publicPrice', 'totalQuantity', 'customRule']) assert.ok(calculations[key], key);
  for (const key of ['Id', 'IsActive', 'PurchaseDesc', 'customField', 'customRule', 'totalQuantity']) {
    assert.ok(projection[key], key);
  }
  assert.deepEqual(projection.suggestedPrice, { $ifNull: ['$publicPrice', null] });
  assert.equal(Object.hasOwn(projection, 'internalSetting'), false);
  assert.equal(Object.hasOwn(projection, 'EditSequence'), false);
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

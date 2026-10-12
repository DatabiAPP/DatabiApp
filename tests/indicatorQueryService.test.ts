import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { applyReportQuery } from '../reports/reportQuery.js';
import { normalizeCurrency, buildCurrencyNormalizationExpression } from '../reports/currency.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { buildLogicalRuleSetStage } from '../utils/logicalRuleCompiler.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
const { queryBillingTotals, queryIndicatorTotals, queryNetSalesTotals } = await import(
  '../services/indicatorQueryService.js'
);
const { default: invoiceReportStrategy } = await import(
  '../reports/strategies/invoiceReportStrategy.js'
);
const { default: billingPaymentsStrategy } = await import(
  '../reports/strategies/billingPaymentsByCustomerReportStrategy.js'
);
const { queryReportAvailableYears } = await import('../reports/reportModelUtils.js');
const { default: itemsWithoutSalesStrategy } = await import(
  '../reports/strategies/itemsWithoutSalesReportStrategy.js'
);

function source(id: string, tables: string[]): IExternalDb {
  return {
    _id: id,
    typeOfOrigin: 'quickbooks_desktop',
    tables: tables.map(name => ({ name, params: [] })),
  } as unknown as IExternalDb;
}

test('MongoDB calcula el Composite con operandos segregados por moneda y varias fuentes', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  await mongoose.connect(server.getUri(), { dbName: 'indicator_metadata' });
  context.after(() => mongoose.disconnect());
  const connection = await mongoose
    .createConnection(server.getUri(), { dbName: 'indicator_tests' })
    .asPromise();
  context.after(() => connection.close());
  const primary = source('primary', ['Invoice', 'CreditMemo', 'SalesReceipt']);
  const secondary = source('secondary', ['Invoice']);
  const start = new Date('2026-01-01T00:00:00Z');
  const end = new Date('2026-02-01T00:00:00Z');
  const registry = DynamicModelRegistry.getInstance();

  async function seed(externalDb: IExternalDb, tableName: string, rows: Record<string, unknown>[]) {
    const collection = registry.getCollectionName(tableName, String(externalDb._id));
    await connection
      .collection(collection)
      .insertMany(rows.map(row => ({ TxnDate: start, ...row })));
  }
  await seed(primary, 'Invoice', [
    { CurrencyName: 'Colón costarricense', Subtotal: 100, SalesTaxTotal: 13 },
    { CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 0 },
    { CurrencyName: 'CRC', Subtotal: 999, TxnDate: end },
    { CurrencyName: 'CRC', Subtotal: 999, TxnDate: new Date('2025-12-31T23:59:59Z') },
  ]);
  await seed(secondary, 'Invoice', [{ CurrencyId: 'CRC', Subtotal: 50, SalesTaxTotal: 6.5 }]);
  await seed(primary, 'CreditMemo', [
    { CurrencyName: 'CRC', Subtotal: 20, SalesTaxTotal: 2.6 },
    { CurrencyName: 'US Dollar', Subtotal: 10 },
  ]);
  await seed(primary, 'SalesReceipt', [
    { CurrencyName: 'Colones', TotalAmount: 30 },
    { CurrencyName: 'Dólar', TotalAmount: 5 },
  ]);

  const sales = await queryNetSalesTotals([primary, secondary], connection, start, end);
  assert.deepEqual(Object.keys(sales).sort(), ['CRC', 'USD']);
  assert.deepEqual(sales.USD, {
    invoiceBilling: 100,
    salesReceiptBilling: 5,
    creditMemoBilling: 10,
    netSales: 95,
  });
  assert.equal(sales.CRC.invoiceBilling, 169.5);
  assert.equal(sales.CRC.salesReceiptBilling, 30);
  assert.equal(sales.CRC.creditMemoBilling, 22.6);
  assert.ok(Math.abs(sales.CRC.netSales - 176.9) < 1e-9);

  const billing = await queryBillingTotals([primary, secondary], connection, start, end);
  assert.equal(billing.USD.totalBilling, 90);
  assert.ok(Math.abs(billing.CRC.totalBilling - 146.9) < 1e-9);
  const repeated = await queryIndicatorTotals(
    [primary],
    connection,
    start,
    end,
    'sum(Invoice.invoiceBilling) + sum(Invoice.invoiceBilling)',
    'twice'
  );
  assert.equal(repeated.USD.invoiceBilling, 100);
  assert.equal(repeated.USD.twice, 200);
  const missing = await queryNetSalesTotals([secondary], connection, start, end);
  assert.equal(missing.CRC.salesReceiptBilling, 0);
  assert.equal(missing.CRC.creditMemoBilling, 0);
  assert.equal(missing.CRC.netSales, 56.5);
  assert.deepEqual(await queryNetSalesTotals([], connection, start, end), {});

  const result = applyReportQuery(
    {
      report: 'sales',
      data: Object.entries(sales).map(([currency, values]) => ({ currency, ...values })),
    },
    {},
    {
      key: 'sales',
      name: 'sales',
      endpoint: '',
      filters: [],
      columns: [{ key: 'netSales', label: 'Net sales', type: 'number' }],
    }
  );
  const summary = result.summary as {
    values: Record<string, number>;
    valuesByCurrency: Record<string, Record<string, number>>;
  };
  assert.deepEqual(summary.values, {});
  assert.equal(summary.valuesByCurrency.USD.netSales, 95);
  assert.ok(Math.abs(summary.valuesByCurrency.CRC.netSales - 176.9) < 1e-9);

  const names = [
    'CRC',
    'Colón',
    'COLONES',
    'Costa Rica',
    'USD',
    'Dólar',
    'US Dollar',
    ' desconocida ',
  ];
  await connection.collection('currency_cases').insertMany(names.map(value => ({ value })));
  const normalized = await connection
    .collection('currency_cases')
    .aggregate<{ value: string; currency: string }>([
      { $project: { value: 1, currency: buildCurrencyNormalizationExpression('$value') } },
    ])
    .toArray();
  for (const row of normalized) assert.equal(row.currency, normalizeCurrency(row.value));

  await VirtualParamModel.create([
    {
      externalDbId: 'primary',
      tableName: 'SalesReceipt',
      name: 'receiptBase',
      parameterType: 'numeric_continuous',
      populationMethod: 'logical_rule',
      expression: 'TotalAmount * 2',
    },
    {
      externalDbId: 'primary',
      tableName: 'SalesReceipt',
      name: 'salesReceiptBilling',
      parameterType: 'numeric_continuous',
      populationMethod: 'logical_rule',
      expression: 'receiptBase + 1',
    },
  ]);
  const overridden = await queryNetSalesTotals([primary], connection, start, end);
  assert.equal(overridden.USD.salesReceiptBilling, 11);
  assert.equal(overridden.USD.netSales, 101);
  const nestedRules = new Map([
    ['receiptBase', 'TotalAmount * 2'],
    ['salesReceiptBilling', 'receiptBase + 1'],
  ]);
  const viewerRows = await connection
    .collection(registry.getCollectionName('SalesReceipt', 'primary'))
    .aggregate([
      buildLogicalRuleSetStage(nestedRules, { databaseId: 'primary', tableName: 'SalesReceipt' })!,
    ])
    .toArray();
  assert.deepEqual(
    viewerRows.map(row => row.salesReceiptBilling).sort((left, right) => left - right),
    [11, 61]
  );
  await assert.rejects(
    queryIndicatorTotals(
      [primary],
      connection,
      start,
      end,
      'sum(SalesReceipt.unknownAmount)',
      'total'
    ),
    /Campo o regla no configurado/
  );

  const customerSource = source('customer_source', ['Invoice', 'ReceivePayment']);
  customerSource.tables[1].params = ['TxnDate', 'CustomerName', 'TotalAmount', 'CurrencyName'].map(
    name => ({ name, type: 'string' })
  );
  await seed(customerSource, 'Invoice', [
    {
      CustomerName: 'A',
      CurrencyName: 'CRC',
      Subtotal: 100,
      SalesTaxTotal: 13,
      SalesTaxPercentage: 99,
    },
    { CustomerName: 'A', CurrencyName: 'Colones', Subtotal: 50, SalesTaxTotal: 6.5 },
  ]);
  await seed(customerSource, 'ReceivePayment', [
    { CustomerName: 'A', CurrencyName: 'CRC', TotalAmount: 10 },
    { CustomerName: 'A', CurrencyName: 'Colones', TotalAmount: 20 },
  ]);
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const reportContext = { externalDb: customerSource, tenantConnection: connection };
  const invoiceRows = await invoiceReportStrategy.execute(filters, reportContext);
  assert.deepEqual(invoiceRows.data, [
    { customerName: 'A', currency: 'CRC', subtotal: 150, iva: 19.5, total: 169.5 },
  ]);
  const paymentRows = await billingPaymentsStrategy.execute(filters, reportContext);
  assert.equal(paymentRows.data.length, 1);
  assert.equal(paymentRows.data[0].totalBilling, 169.5);
  assert.equal(paymentRows.data[0].paymentsReceived, 30);
  await seed(customerSource, 'Invoice', [
    { CurrencyName: 'CRC', TxnDate: new Date('2025-01-15T00:00:00Z'), Subtotal: 1 },
    { CurrencyName: 'USD', TxnDate: new Date('2024-01-15T00:00:00Z'), Subtotal: 1 },
    { CurrencyName: 'CRC', TxnDate: new Date('2023-02-01T00:00:00Z'), Subtotal: 1 },
  ]);
  assert.deepEqual(
    await queryReportAvailableYears([customerSource], connection, ['Invoice'], filters),
    [2025, 2024]
  );
  assert.deepEqual(
    await queryReportAvailableYears([customerSource], connection, ['Invoice'], {
      ...filters,
      currency: 'CRC',
    }),
    [2025]
  );
  const incomplete = source('incomplete_receipts', ['SalesReceipt']);
  await seed(incomplete, 'SalesReceipt', [
    { CurrencyName: 'CRC' },
    { CurrencyName: 'USD', TotalAmount: 'invalid' },
  ]);
  await assert.rejects(
    queryNetSalesTotals([incomplete], connection, start, end),
    (error: Error & { status?: number }) =>
      error.status === 422 &&
      /SalesReceipt.salesReceiptBilling.*monto ausente o no numérico/.test(error.message)
  );
  const zeroReceipts = source('zero_receipts', ['SalesReceipt']);
  await seed(zeroReceipts, 'SalesReceipt', [{ CurrencyName: 'CRC', TotalAmount: 0 }]);
  assert.equal((await queryNetSalesTotals([zeroReceipts], connection, start, end)).CRC.netSales, 0);
});

test('articulos sin ventas agrupa lineas por factura y consulta la actividad una sola vez', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose
    .createConnection(server.getUri(), { dbName: 'items_without_sales_tests' })
    .asPromise();
  context.after(() => connection.close());
  const externalDb = source('inventory_source', ['ItemInventory', 'InvoiceLineItem', 'Invoice']);
  const registry = DynamicModelRegistry.getInstance();
  const collection = (name: string) =>
    connection.collection(registry.getCollectionName(name, String(externalDb._id)));
  await collection('ItemInventory').insertMany([
    { Id: 'old', Name: 'Old', SalesDesc: 'Historico' },
    { Id: 'current', Name: 'Current' },
    { Id: 'end', Name: 'End' },
    { Id: 'future', Name: 'Future' },
    { Id: 'never', Name: 'Never' },
    { Name: 'Fallback' },
  ]);
  await collection('Invoice').insertMany([
    ...Array.from({ length: 200 }, (_, index) => ({
      Id: `history-${index}`,
      TxnDate: new Date('2025-12-15T00:00:00Z'),
    })),
    { Id: 'latest', TxnDate: new Date('2025-12-31T23:59:59Z') },
    { Id: 'start', TxnDate: new Date('2026-01-01T00:00:00Z') },
    { Id: 'end', TxnDate: new Date('2026-01-31T23:59:59Z') },
    { Id: 'future', TxnDate: new Date('2026-02-01T00:00:00Z') },
  ]);
  await collection('InvoiceLineItem').insertMany([
    ...Array.from({ length: 2000 }, (_, index) => ({
      InvoiceId: `history-${Math.floor(index / 10)}`,
      ItemId: 'old',
      ItemName: 'Old',
    })),
    { InvoiceId: 'latest', ItemId: 'old', ItemName: 'Old' },
    { InvoiceId: 'latest', ItemName: 'Fallback' },
    { InvoiceId: 'start', ItemId: 'current', ItemName: 'Current' },
    { InvoiceId: 'end', ItemId: 'end', ItemName: 'End' },
    { InvoiceId: 'future', ItemId: 'future', ItemName: 'Future' },
    { InvoiceId: 'missing-invoice', ItemId: 'never', ItemName: 'Never' },
  ]);
  const lineModel = registry.getDynamicModel(
    connection,
    registry.getCollectionName('InvoiceLineItem', String(externalDb._id))
  );
  const aggregateSpy = context.mock.method(lineModel, 'aggregate');
  const startedAt = performance.now();
  const result = await itemsWithoutSalesStrategy.execute(
    { startDate: '01-01-2026', endDate: '31-01-2026' },
    { companyId: 'test', externalDb, externalDbs: [externalDb], tenantConnection: connection }
  );
  context.diagnostic(
    `2006 lineas, 204 facturas: ${(performance.now() - startedAt).toFixed(
      1
    )} ms en MongoDB local de prueba`
  );
  assert.deepEqual(result.data, [
    { code: 'Fallback', description: null, lastSaleDate: new Date('2025-12-31T23:59:59Z') },
    { code: 'Future', description: null, lastSaleDate: null },
    { code: 'Never', description: null, lastSaleDate: null },
    { code: 'Old', description: 'Historico', lastSaleDate: new Date('2025-12-31T23:59:59Z') },
  ]);
  assert.equal(aggregateSpy.mock.callCount(), 1);
  const pipeline = aggregateSpy.mock.calls[0].arguments[0] as mongoose.PipelineStage[];
  assert.ok('$group' in pipeline[0]);
  assert.equal(pipeline.filter(stage => '$lookup' in stage).length, 1);
  const explanation = await collection('InvoiceLineItem')
    .aggregate(pipeline)
    .explain('executionStats');
  const lookup = explanation.stages.find((stage: Record<string, unknown>) => '$lookup' in stage);
  assert.equal(Number(lookup.nReturned), 203);
  const legacyPlans = await Promise.all(
    [
      { $gte: new Date('2026-01-01T00:00:00Z'), $lt: new Date('2026-02-01T00:00:00Z') },
      { $lt: new Date('2026-01-01T00:00:00Z') },
    ].map(dateFilter =>
      collection('InvoiceLineItem')
        .aggregate([
          {
            $lookup: {
              from: registry.getCollectionName('Invoice', String(externalDb._id)),
              localField: 'InvoiceId',
              foreignField: 'Id',
              as: 'invoice',
            },
          },
          { $unwind: '$invoice' },
          { $match: { 'invoice.TxnDate': dateFilter } },
          {
            $group: {
              _id: { itemId: '$ItemId', itemName: '$ItemName' },
              lastSaleDate: { $max: '$invoice.TxnDate' },
            },
          },
        ])
        .explain('executionStats')
    )
  );
  const legacyExamined = legacyPlans.reduce(
    (total, plan) =>
      total +
      Number(
        plan.stages.find((stage: Record<string, unknown>) => '$lookup' in stage).totalDocsExamined
      ),
    0
  );
  const optimizedExamined = Number(lookup.totalDocsExamined);
  assert.ok(optimizedExamined < legacyExamined);
  context.diagnostic(
    `Documentos examinados por lookup sin indice secundario: anterior=${legacyExamined}, optimizado=${optimizedExamined}`
  );
});

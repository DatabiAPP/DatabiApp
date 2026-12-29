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
import { buildReportSummary } from '../reports/reportSummary.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
const {
  queryBillingTotals: queryBillingTotalsForOrigin,
  queryIndicatorTotals: queryIndicatorTotalsForOrigin,
  queryNetSalesTotals: queryNetSalesTotalsForOrigin,
} = await import(
  '../services/indicatorQueryService.js'
);
const { default: invoiceReportStrategy } = await import(
  '../reports/strategies/invoiceReportStrategy.js'
);
const { default: totalBillingReportStrategy } = await import(
  '../reports/strategies/totalBillingReportStrategy.js'
);
const { default: billingPaymentsStrategy } = await import(
  '../reports/strategies/billingPaymentsByCustomerReportStrategy.js'
);
const { default: salesReportStrategy } = await import(
  '../reports/strategies/salesReportStrategy.js'
);
const { queryReportAvailableYears: queryReportAvailableYearsForOrigin } = await import(
  '../reports/reportModelUtils.js'
);
const { quickBooksDesktopBillingSourceFields } = await import(
  '../reports/origins/quickbooksDesktop/sourceFields.js'
);
const { buildQuickBooksHomeCurrencyValuation } = await import(
  '../reports/origins/quickbooksDesktop/homeCurrency.js'
);
const queryBillingTotals = (
  externalDbs: IExternalDb[],
  connection: mongoose.Connection,
  start: Date,
  end: Date
) =>
  queryBillingTotalsForOrigin(
    externalDbs,
    connection,
    start,
    end,
    quickBooksDesktopBillingSourceFields,
    buildQuickBooksHomeCurrencyValuation
  );
const queryIndicatorTotals = (
  externalDbs: IExternalDb[],
  connection: mongoose.Connection,
  start: Date,
  end: Date,
  expression: string,
  resultKey: string
) =>
  queryIndicatorTotalsForOrigin(
    externalDbs,
    connection,
    start,
    end,
    expression,
    resultKey,
    quickBooksDesktopBillingSourceFields,
    buildQuickBooksHomeCurrencyValuation
  );
const queryNetSalesTotals = (
  externalDbs: IExternalDb[],
  connection: mongoose.Connection,
  start: Date,
  end: Date
) =>
  queryNetSalesTotalsForOrigin(
    externalDbs,
    connection,
    start,
    end,
    quickBooksDesktopBillingSourceFields,
    buildQuickBooksHomeCurrencyValuation
  );
const queryReportAvailableYears = (
  externalDbs: IExternalDb[],
  connection: mongoose.Connection,
  tableNames: string[],
  filters: Record<string, unknown>
) =>
  queryReportAvailableYearsForOrigin(
    externalDbs,
    connection,
    tableNames,
    filters,
    quickBooksDesktopBillingSourceFields
  );
const { default: itemsWithoutSalesStrategy } = await import(
  '../reports/strategies/itemsWithoutSalesReportStrategy.js'
);
const { default: itemListStrategy } = await import(
  '../reports/strategies/itemListReportStrategy.js'
);
const { default: customersWithoutSalesStrategy } = await import(
  '../reports/strategies/customersWithoutSalesReportStrategy.js'
);

function source(id: string, tables: string[]): IExternalDb {
  return {
    _id: id,
    typeOfOrigin: 'quickbooks_desktop',
    tables: tables.map(name => ({ name, params: [] })),
  } as unknown as IExternalDb;
}

test('No Ventas respeta actividad en aplicación, inventario y últimas operaciones', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose.createConnection(server.getUri(), { dbName: 'no_sales_tests' }).asPromise();
  context.after(() => connection.close());
  const externalDb = source('no_sales', [
    'Customer', 'Items', 'Invoice', 'InvoiceLineItem', 'SalesReceipt', 'SalesReceiptLineItem', 'Bill', 'BillLineItem',
  ]);
  const registry = DynamicModelRegistry.getInstance();
  const collection = (name: string) => connection.collection(registry.getCollectionName(name, String(externalDb._id)));
  context.mock.method(VirtualParamModel, 'find', () => ({ lean: async () => [] }) as unknown as ReturnType<typeof VirtualParamModel.find>);
  await collection('Customer').insertMany([
    { Id: 'c1', FullName: 'Ana', alias: 'A', activeAnalysis: 'Activo', IsActive: false },
    { Id: 'c2', FullName: 'Beto', activeAnalysis: 'Inactivo', IsActive: true },
    { Id: 'c3', FullName: 'Carlos', activeAnalysis: 'Activo' },
    { Id: 'c4', FullName: 'Dora', activeAnalysis: 'Activo' },
    { Id: 'c5', FullName: 'Eva', activeAnalysis: 'Activo' },
    { Id: 'c6', FullName: 'Felipe', activeAnalysis: ' Si ', IsActive: false },
    { Id: 'c7', FullName: 'Gabriela', activeAnalysis: 'SÍ', IsActive: false },
    { Id: 'c8', FullName: 'Hugo', IsActive: true },
    { Id: 'c9', FullName: 'Irene', activeAnalysis: ' ', IsActive: true },
    { Id: 'c10', FullName: 'Julia', activeAnalysis: null, IsActive: false },
    { Id: 'c11', FullName: 'Karla', activeAnalysis: 'No', IsActive: true },
    { Id: 'c12', FullName: 'Luis' },
  ]);
  await collection('Items').insertMany([
    { Id: 'i1', Name: 'A1', SalesDesc: 'Primero', activeAnalysis: 'Activo', QuantityOnHand: 5 },
    { Id: 'i2', Name: 'A2', activeAnalysis: 'Inactivo', QuantityOnHand: 5 },
    { Id: 'i3', Name: 'A3', activeAnalysis: 'Activo', QuantityOnHand: 0 },
    { Id: 'i4', Name: 'A4', activeAnalysis: 'Activo', QuantityOnHand: 2 },
    { Id: 'i5', Name: 'A5', activeAnalysis: 'Activo', QuantityOnHand: -1 },
    { Id: 'i6', Name: 'A6', activeAnalysis: 'Activo', QuantityOnHand: 1 },
    { Id: 'i7', Name: 'A7', activeAnalysis: 'Si', IsActive: false, QuantityOnHand: 1 },
    { Id: 'i8', Name: 'A8', IsActive: true, QuantityOnHand: 1 },
    { Id: 'i9', Name: 'A9', activeAnalysis: '', IsActive: false, QuantityOnHand: 1 },
    { Id: 'i10', Name: 'B0', activeAnalysis: 'No', IsActive: true, QuantityOnHand: 1 },
    { Id: 'i11', Name: 'B1', IsActive: true, QuantityOnHand: 0 },
  ]);
  await collection('Invoice').insertMany([
    { Id: 'old', CustomerId: 'c1', CustomerName: 'Ana', TxnDate: new Date('2025-12-01'), TotalAmount: 113 },
    { Id: 'end', CustomerId: 'c3', CustomerName: 'Carlos', TxnDate: new Date('2026-01-31T23:59:59Z'), TotalAmount: 10 },
  ]);
  await collection('SalesReceipt').insertMany([
    { Id: 'recent', CustomerId: 'c1', CustomerName: 'Ana', TxnDate: new Date('2025-12-30'), TotalAmount: 226 },
    { Id: 'start', CustomerName: 'Dora', TxnDate: new Date('2026-01-01'), TotalAmount: 15 },
  ]);
  await collection('InvoiceLineItem').insertOne({ InvoiceId: 'old', ItemId: 'i1', ItemName: 'A1', Quantity: 1 });
  await collection('SalesReceiptLineItem').insertMany([
    { SalesReceiptId: 'recent', ItemId: 'i1', ItemName: 'A1', Quantity: 2 },
    { SalesReceiptId: 'recent', ItemId: 'i1', ItemName: 'A1', Quantity: 3 },
    { SalesReceiptId: 'start', ItemName: 'A4', Quantity: 1 },
    { SalesReceiptId: 'recent', ItemId: 'i6', ItemName: 'A6' },
  ]);
  await collection('Bill').insertMany([
    { Id: 'purchase', TxnDate: new Date('2026-01-20') },
    { Id: 'future', TxnDate: new Date('2026-02-01') },
  ]);
  await collection('BillLineItem').insertMany([
    { BillId: 'purchase', ItemId: 'i1', ItemName: 'A1', Quantity: 4 },
    { BillId: 'purchase', ItemId: 'i1', ItemName: 'A1', Quantity: 6 },
    { BillId: 'future', ItemId: 'i1', ItemName: 'A1', Quantity: 100 },
    { BillId: 'purchase', ItemId: 'i6', ItemName: 'A6', Quantity: 'invalid' },
  ]);
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const reportContext = { companyId: 'test', externalDb, externalDbs: [externalDb], tenantConnection: connection };
  const customers = await customersWithoutSalesStrategy.execute(filters, reportContext);
  assert.deepEqual(customers.data.map(customer => customer.customerName),
    ['Ana', 'Eva', 'Felipe', 'Gabriela', 'Hugo', 'Irene']);
  assert.equal(customers.data[0].customerName, 'Ana');
  assert.equal(customers.data[0].lastPurchaseAmount, 226);
  assert.deepEqual(customers.data[0].lastPurchaseDate, new Date('2025-12-30'));
  assert.equal(customers.data[1].customerName, 'Eva');
  assert.equal(customers.data[1].lastPurchaseDate, null);
  assert.equal(customers.data[1].lastPurchaseAmount, null);
  const items = await itemsWithoutSalesStrategy.execute(filters, reportContext);
  assert.deepEqual(items.data, [{
    code: 'A1', description: 'Primero', lastSaleDate: new Date('2025-12-30'),
    lastSaleQuantity: 5, lastPurchaseDate: new Date('2026-01-20'), lastPurchaseQuantity: 10,
  }, {
    code: 'A6', description: null, lastSaleDate: new Date('2025-12-30'),
    lastSaleQuantity: null, lastPurchaseDate: new Date('2026-01-20'), lastPurchaseQuantity: null,
  }, {
    code: 'A7', description: null, lastSaleDate: null,
    lastSaleQuantity: null, lastPurchaseDate: null, lastPurchaseQuantity: null,
  }, {
    code: 'A8', description: null, lastSaleDate: null,
    lastSaleQuantity: null, lastPurchaseDate: null, lastPurchaseQuantity: null,
  }]);
});

test('Facturación Pagos consolida documentos y pagos del período en CRC', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose.createConnection(server.getUri(), { dbName: 'billing_payment_tests' }).asPromise();
  context.after(() => connection.close());
  const externalDb = source('billing_test', [
    'Customer', 'Invoice', 'SalesReceipt', 'CreditMemo',
  ]);
  const reportContext = { companyId: 'test', externalDb, externalDbs: [externalDb], tenantConnection: connection };
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  await assert.rejects(billingPaymentsStrategy.execute(filters, reportContext), /pagos/i);
  externalDb.tables.push({
    name: 'ReceivePayment',
    params: [
      'TxnDate', 'CustomerId', 'CustomerName', 'TotalAmount', 'CurrencyName',
    ].map(name => ({ name, type: 'string' })),
  });
  let rules: Array<{ externalDbId: string; tableName: string; name: string; populationMethod: string; expression: string }> = [];
  context.mock.method(VirtualParamModel, 'find', () => ({ lean: async () => rules }) as unknown as ReturnType<typeof VirtualParamModel.find>);
  const registry = DynamicModelRegistry.getInstance();
  const collection = (name: string) =>
    connection.collection(registry.getCollectionName(name, 'billing_test'));
  await collection('Customer').insertMany([
    { Id: 'c1', FullName: 'Ana', consolidatedCustomer: 'Grupo Alfa' },
    { Id: 'c2', FullName: 'Ana Norte', consolidatedCustomer: 'Grupo Alfa' },
    { Id: 'c3', FullName: 'Pago sin factura' },
    { Id: 'c4', FullName: 'Carlos' },
    { Id: 'c5', FullName: 'Dalia' },
    { Id: 'c6', FullName: 'Elena' },
  ]);
  await collection('Invoice').insertMany([
    {
      CustomerId: 'c1', CustomerName: 'Ana', TxnDate: new Date('2026-01-01'),
      CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 13,
    },
    {
      CustomerId: 'c2', CustomerName: 'Ana Norte', TxnDate: new Date('2026-01-05'),
      CurrencyName: 'USD', ExchangeRate: 2, Subtotal: 20, SalesTaxTotal: 0,
    },
    {
      CustomerId: 'c4', CustomerName: 'Carlos', TxnDate: new Date('2025-12-15'),
      CurrencyName: 'CRC', Subtotal: 900,
    },
    {
      CustomerId: 'c5', CustomerName: 'Dalia', TxnDate: new Date('2026-01-10'),
      CurrencyName: 'USD', Subtotal: 100,
    },
    {
      CustomerId: 'c6', CustomerName: 'Elena', TxnDate: new Date('2026-01-10'),
      CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 0,
    },
  ]);
  await collection('SalesReceipt').insertOne({
    CustomerId: 'c2', CustomerName: 'Ana Norte', TxnDate: new Date('2026-01-31T23:59:59Z'),
    CurrencyName: 'CRC', TotalAmount: 10,
  });
  await collection('CreditMemo').insertMany([{
    CustomerId: 'c1', CustomerName: 'Ana', TxnDate: new Date('2026-01-20'),
    CurrencyName: 'USD', Subtotal: 13, SalesTaxTotal: 0,
    TotalAmount: 13, TotalAmountInHomeCurrency: 13,
  }, {
    CustomerId: 'c6', CustomerName: 'Elena', TxnDate: new Date('2026-01-20'),
    CurrencyName: 'USD', Subtotal: 5, SalesTaxTotal: 0,
  }]);
  await collection('ReceivePayment').insertMany([
    {
      CustomerId: 'c1', CustomerName: 'Ana', TxnDate: new Date('2026-01-15'),
      CurrencyName: 'CRC', TotalAmount: 75,
    },
    {
      CustomerId: 'c3', CustomerName: 'Pago sin factura', TxnDate: new Date('2026-01-18'),
      CurrencyName: 'CRC', TotalAmount: 25,
    },
    {
      CustomerId: 'c4', CustomerName: 'Carlos', TxnDate: new Date('2026-01-19'),
      CurrencyName: 'CRC', TotalAmount: 30,
    },
    {
      CustomerId: 'c5', CustomerName: 'Dalia', TxnDate: new Date('2026-01-20'),
      CurrencyName: 'CRC', TotalAmount: 20,
    },
    {
      CustomerId: 'c1', CustomerName: 'Ana', TxnDate: new Date('2026-02-01'),
      CurrencyName: 'CRC', TotalAmount: 999,
    },
  ]);
  const result = await billingPaymentsStrategy.execute(filters, reportContext);
  assert.deepEqual(result.data.map(row => [
    row.customer, row.currency, row.totalBilling, row.paymentsReceived,
    row.paymentRelationPercentage,
  ]), [
    ['Carlos', 'CRC', 0, 30, null],
    ['Dalia', 'CRC', null, 20, null],
    ['Elena', 'CRC', null, 0, null],
    ['Grupo Alfa', 'CRC', 150, 75, 50],
    ['Pago sin factura', 'CRC', 0, 25, null],
  ]);
  assert.deepEqual(result.data[1]._homeCurrency.values, {
    totalBilling: null,
    paymentsReceived: '20',
  });
  assert.equal(result.data[1]._homeCurrency.reasons?.totalBilling, 'missing-data');
  assert.equal(result.data[2]._homeCurrency.values.totalBilling, '100');
  assert.equal(result.data[2]._homeCurrency.reasons?.totalBilling, 'missing-data');

  await collection('ReceivePayment').updateMany({}, [{ $set: { ReceivedAmount: '$TotalAmount' } }]);
  rules = [
    { externalDbId: 'billing_test', tableName: 'Invoice', name: 'invoiceBilling',
      populationMethod: 'logical_rule', expression: 'Subtotal * 2' },
    { externalDbId: 'billing_test', tableName: 'SalesReceipt', name: 'salesReceiptBilling',
      populationMethod: 'logical_rule', expression: 'TotalAmount * 2' },
    { externalDbId: 'billing_test', tableName: 'CreditMemo', name: 'creditMemoBilling',
      populationMethod: 'logical_rule', expression: 'Subtotal' },
    { externalDbId: 'billing_test', tableName: 'ReceivePayment', name: 'TotalAmount',
      populationMethod: 'logical_rule', expression: 'ReceivedAmount * 2' },
  ];
  const overridden = await billingPaymentsStrategy.execute(filters, reportContext);
  const group = overridden.data.find(row => row.customer === 'Grupo Alfa');
  assert.equal(group?.totalBilling, 287);
  assert.equal(group?.paymentsReceived, 150);
  assert.equal(group?._homeCurrency.values.totalBilling, '287');
});

test('listado de artículos calcula precio público y cantidad total con las reglas configuradas', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose.createConnection(server.getUri(), { dbName: 'item_list_tests' }).asPromise();
  context.after(() => connection.close());
  const externalDb = source('item_list_source', ['Items']);
  const registry = DynamicModelRegistry.getInstance();
  await connection.collection(registry.getCollectionName('Items', String(externalDb._id))).insertOne({
    Id: 'i1', Name: 'A1', SalesDesc: 'Artículo', SalesPrice: 100,
    QuantityOnHand: 3, QuantityOnOrder: 2, IsActive: false, clientMargin: 20, VATRate: 13,
    family: 'Herramientas', customField: 'Valor', EditSequence: 'oculto',
  });
  await connection.collection(registry.getCollectionName('Items', String(externalDb._id))).insertMany([
    { Id: 'i2', Name: 'Cero', SalesPrice: 100, clientMargin: 0, VATRate: 0 },
    { Id: 'i3', Name: 'Sin tasa', SalesPrice: 100, clientMargin: 20 },
    { Id: 'i4', Name: 'Tasa inválida', SalesPrice: 100, clientMargin: 20, VATRate: 'no-numérica' },
    { Id: 'i5', Name: 'Tasa booleana', SalesPrice: 100, clientMargin: 20, VATRate: true },
  ]);
  let publicPrice = 'SalesPrice * (1 + clientMargin / 100)';
  context.mock.method(VirtualParamModel, 'find', () => ({
    select: () => ({ lean: () => ({ exec: async () => [
      { name: 'customField', parameterType: 'text', populationMethod: 'excel' },
      { name: 'publicPrice', parameterType: 'numeric_continuous',
        populationMethod: 'logical_rule', expression: publicPrice },
      { name: 'totalQuantity', parameterType: 'numeric_continuous',
        populationMethod: 'logical_rule', expression: 'QuantityOnHand * 2' },
    ] }) }),
  }) as unknown as ReturnType<typeof VirtualParamModel.find>);
  const result = await itemListStrategy.execute({}, {
    companyId: 'test', externalDb, externalDbs: [externalDb], tenantConnection: connection,
  });
  const row = result.data.find(item => item.Id === 'i1')!;
  assert.equal(row.Id, 'i1');
  assert.equal(row.code, 'A1');
  assert.equal(row.salesDescription, 'Artículo');
  assert.equal(row.price, 100);
  assert.equal(row.availableQuantity, 3);
  assert.equal(row.IsActive, false);
  assert.equal(row.suggestedPrice?.toFixed(2), '135.60');
  assert.equal(result.data.find(item => item.Id === 'i2')?.suggestedPrice, 100);
  assert.equal(result.data.find(item => item.Id === 'i3')?.suggestedPrice, null);
  assert.equal(result.data.find(item => item.Id === 'i4')?.suggestedPrice, null);
  assert.equal(result.data.find(item => item.Id === 'i5')?.suggestedPrice, null);
  assert.equal(row.totalQuantity, 6);
  assert.equal(row.family, 'Herramientas');
  assert.equal(row.customField, 'Valor');
  assert.equal(Object.hasOwn(row, 'EditSequence'), false);
  publicPrice = 'SalesPrice * 2';
  const custom = await itemListStrategy.execute({}, {
    companyId: 'test', externalDb, externalDbs: [externalDb], tenantConnection: connection,
  });
  assert.equal(custom.data.find(item => item.Id === 'i1')?.suggestedPrice, 200);
});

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
    { CurrencyName: 'US Dollar', Subtotal: 10, SalesTaxTotal: 0 },
  ]);
  await seed(primary, 'SalesReceipt', [
    { CurrencyName: 'Colones', TotalAmount: 30 },
    { CurrencyName: 'Dólar', TotalAmount: 5 },
  ]);

  const sales = await queryNetSalesTotals([primary, secondary], connection, start, end);
  assert.deepEqual(Object.keys(sales).sort(), ['CRC', 'USD']);
  const { _homeCurrency: usdSalesHome, ...usdSales } = sales.USD;
  assert.deepEqual(usdSales, {
    invoiceBilling: 100,
    salesReceiptBilling: 5,
    creditMemoBilling: 10,
    netSales: 95,
  });
  assert.deepEqual(usdSalesHome.values, {
    invoiceBilling: null,
    salesReceiptBilling: null,
    creditMemoBilling: null,
    netSales: null,
  });
  assert.equal(usdSalesHome.reasons?.netSales, 'missing-data');
  assert.equal(sales.CRC.invoiceBilling, 169.5);
  assert.equal(sales.CRC.salesReceiptBilling, 30);
  assert.equal(sales.CRC.creditMemoBilling, 22.6);
  assert.ok(Math.abs(sales.CRC.netSales - 176.9) < 1e-9);
  assert.deepEqual(sales.CRC._homeCurrency.values, {
    invoiceBilling: '169.5',
    salesReceiptBilling: '30',
    creditMemoBilling: '22.6',
    netSales: '176.9',
  });
  assert.equal(sales.CRC._homeCurrency.reasons, undefined);

  const missingRateSource = source('missing_rate_composite', ['Invoice', 'SalesReceipt']);
  await seed(missingRateSource, 'Invoice', [
    { CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 13 },
  ]);
  await seed(missingRateSource, 'SalesReceipt', [
    { CurrencyName: 'USD', TotalAmount: 10 },
  ]);
  const incompleteComposite = await queryIndicatorTotals(
    [missingRateSource],
    connection,
    start,
    end,
    'sum(Invoice.invoiceBilling) + sum(SalesReceipt.salesReceiptBilling)',
    'combined'
  );
  assert.equal(incompleteComposite.CRC._homeCurrency.values.combined, '113');
  assert.equal(incompleteComposite.USD._homeCurrency.values.combined, null);
  assert.equal(incompleteComposite.USD._homeCurrency.reasons?.combined, 'missing-data');

  const billing = await queryBillingTotals([primary, secondary], connection, start, end);
  assert.equal(billing.USD.totalBilling, 90);
  assert.equal(billing.USD._homeCurrency.values.totalBilling, null);
  assert.ok(Math.abs(billing.CRC.totalBilling - 146.9) < 1e-9);
  assert.equal(billing.CRC._homeCurrency.values.totalBilling, '146.9');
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
  assert.deepEqual(
    invoiceRows.data.map(({ _homeCurrency: _home, ...row }) => row),
    [{ customerId: null, customerName: 'A', consolidatedCustomer: null, currency: 'CRC', subtotal: 150, iva: 19.5, total: 169.5 }]
  );
  assert.deepEqual(invoiceRows.data[0]._homeCurrency.values, {
    subtotal: '150',
    iva: '19.5',
    total: '169.5',
  });

  const foreignInvoices = source('foreign_invoices', ['Invoice']);
  await seed(foreignInvoices, 'Invoice', [
    { CustomerName: 'B', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 520 },
    { CustomerName: 'B', CurrencyName: 'USD', Subtotal: 50, SalesTaxTotal: 6.5, ExchangeRate: 510 },
    { CustomerName: 'C', CurrencyName: 'USD', Subtotal: 40, SalesTaxTotal: 5.2 },
    { CustomerName: 'D', CurrencyName: 'USD', Subtotal: 0, SalesTaxTotal: 0, ExchangeRate: 0 },
    { CustomerName: 'E', CurrencyName: 'CRC', Subtotal: 0, SalesTaxTotal: 0 },
  ]);
  const foreignRows = await invoiceReportStrategy.execute(filters, {
    externalDb: foreignInvoices,
    tenantConnection: connection,
  });
  const foreignRow = foreignRows.data.find(row => row.customerName === 'B')!;
  assert.deepEqual(foreignRow._homeCurrency.values, {
    subtotal: '77500',
    iva: '10075',
    total: '87575',
  });
  const missingRate = foreignRows.data.find(row => row.customerName === 'C')!;
  assert.deepEqual(missingRate._homeCurrency.values, {
    subtotal: null,
    iva: null,
    total: null,
  });
  assert.deepEqual(missingRate._homeCurrency.reasons, {
    subtotal: 'missing-data',
    iva: 'missing-data',
    total: 'missing-data',
  });
  const zeroRate = foreignRows.data.find(row => row.customerName === 'D')!;
  assert.deepEqual(zeroRate._homeCurrency.values, { subtotal: '0', iva: '0', total: '0' });
  assert.equal(zeroRate._homeCurrency.reasons, undefined);
  const zeroCrc = foreignRows.data.find(row => row.customerName === 'E')!;
  assert.deepEqual(zeroCrc._homeCurrency.values, { subtotal: '0', iva: '0', total: '0' });
  const paymentRows = await billingPaymentsStrategy.execute(filters, reportContext);
  assert.equal(paymentRows.data.length, 1);
  assert.equal(paymentRows.data[0].totalBilling, 169.5);
  assert.equal(paymentRows.data[0].paymentsReceived, 30);
  assert.deepEqual(paymentRows.data[0]._homeCurrency, {
    currency: 'CRC',
    values: { totalBilling: '169.5', paymentsReceived: '30' },
  });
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
  const recoveredSource = source('recovered_credits', ['Invoice', 'CreditMemo']);
  await seed(recoveredSource, 'Invoice', [{ CurrencyName: 'USD', Subtotal: 10, SalesTaxTotal: 0, ExchangeRate: 500 }]);
  await seed(recoveredSource, 'CreditMemo', [{ CurrencyName: 'USD', Subtotal: 5, SalesTaxTotal: 0, TotalAmountInHomeCurrency: 2500 }]);
  const recoveredTotals = await queryNetSalesTotals([recoveredSource], connection, start, end);
  assert.equal(recoveredTotals.USD._homeCurrency.values.netSales, '2500');
  assert.equal(recoveredTotals.USD._homeCurrency.reasons, undefined);
  await seed(recoveredSource, 'Invoice', [{ CurrencyName: 'USD', Subtotal: 2, SalesTaxTotal: 0 }]);
  const partialTotals = await queryNetSalesTotals([recoveredSource], connection, start, end);
  assert.equal(partialTotals.USD.netSales, 7);
  assert.equal(partialTotals.USD._homeCurrency.values.netSales, '2500');
  assert.equal(partialTotals.USD._homeCurrency.reasons?.netSales, 'missing-data');
  const partialRatio = await queryIndicatorTotals([recoveredSource], connection, start, end,
    'sum(Invoice.invoiceBilling) / sum(CreditMemo.creditMemoBilling)', 'ratio');
  assert.equal(partialRatio.USD._homeCurrency.values.ratio, null);
  const issuedDocuments = source('issued_documents', ['Invoice', 'SalesReceipt', 'CreditMemo']);
  await seed(issuedDocuments, 'Invoice', [{ CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 520, AppliedAmount: 113, BalanceRemaining: 0 }]);
  await seed(issuedDocuments, 'SalesReceipt', [{ CurrencyName: 'USD', Subtotal: 50, SalesTaxTotal: 6.5, TotalAmount: 56.5, TotalAmountInHomeCurrency: 28815 }]);
  await seed(issuedDocuments, 'CreditMemo', [{ CurrencyName: 'USD', Subtotal: 20, SalesTaxTotal: 2.6, ExchangeRate: 515, CreditRemaining: 0 }]);
  const issuedTotals = (await queryNetSalesTotals([issuedDocuments], connection, start, end)).USD;
  assert.equal(issuedTotals.invoiceBilling, 113);
  assert.equal(issuedTotals.salesReceiptBilling, 56.5);
  assert.equal(issuedTotals.creditMemoBilling, 22.6);
  assert.equal(issuedTotals.netSales, 146.9);
  assert.equal(issuedTotals._homeCurrency.values.netSales, '75936');
  assert.equal(issuedTotals._homeCurrency.reasons, undefined);
  const totalOnly = source('total_only', ['Invoice', 'CreditMemo']);
  await seed(totalOnly, 'Invoice', [{ CurrencyName: 'USD', TotalAmount: 20, ExchangeRate: 500 }]);
  await seed(totalOnly, 'CreditMemo', [{ CurrencyName: 'USD', TotalAmount: 5, ExchangeRate: 510,
    CreditRemaining: 0, CreditRemainingInHomeCurrency: 0 }]);
  const recoveredBilling = (await queryBillingTotals([totalOnly], connection, start, end)).USD;
  assert.equal(recoveredBilling.invoiceBilling, 20);
  assert.equal(recoveredBilling.creditMemoBilling, 5);
  assert.equal(recoveredBilling.totalBilling, 15);
  assert.deepEqual(recoveredBilling._homeCurrency.values, {
    invoiceBilling: '10000', creditMemoBilling: '2550', totalBilling: '7450',
  });
  const missingCreditRate = source('credit_without_rate', ['Invoice', 'CreditMemo']);
  await seed(missingCreditRate, 'Invoice', [{ CurrencyName: 'USD', TotalAmount: 20, ExchangeRate: 500 }]);
  await seed(missingCreditRate, 'CreditMemo', [{ CurrencyName: 'USD', TotalAmount: 5,
    CreditRemaining: 0, CreditRemainingInHomeCurrency: 0 }]);
  const partialBilling = (await queryBillingTotals([missingCreditRate], connection, start, end)).USD;
  assert.equal(partialBilling.creditMemoBilling, 5);
  assert.equal(partialBilling._homeCurrency.values.creditMemoBilling, null);
  assert.equal(partialBilling._homeCurrency.reasons?.creditMemoBilling, 'missing-data');
  assert.equal(partialBilling._homeCurrency.values.totalBilling, '10000');
  assert.equal(partialBilling._homeCurrency.reasons?.totalBilling, 'missing-data');
  const partialSales = (await queryNetSalesTotals([missingCreditRate], connection, start, end)).USD;
  assert.equal(partialSales.netSales, 15);
  assert.equal(partialSales._homeCurrency.reasons?.netSales, 'missing-data');
  await connection.collection(registry.getCollectionName('CreditMemo', 'credit_without_rate'))
    .updateMany({}, { $set: { ExchangeRate: 510 } });
  const completeSales = (await queryNetSalesTotals([missingCreditRate], connection, start, end)).USD;
  assert.equal(completeSales.netSales, 15);
  assert.equal(completeSales._homeCurrency.values.creditMemoBilling, '2550');
  assert.equal(completeSales._homeCurrency.values.netSales, '7450');
  assert.equal(completeSales._homeCurrency.reasons, undefined);
  await context.test('el consolidado resta las notas recuperables y conserva la cobertura parcial', async () => {
    const partialSource = source('partial_billing_contract', ['Invoice', 'CreditMemo']);
    await seed(partialSource, 'Invoice', [
      { CurrencyName: 'CRC', TotalAmount: 100 },
      { CurrencyName: 'USD', TotalAmount: 20, ExchangeRate: 500 },
    ]);
    await seed(partialSource, 'CreditMemo', [
      { CurrencyName: 'CRC', TotalAmount: 0 },
      { CurrencyName: 'USD', TotalAmount: 5 },
    ]);
    const consolidate = async () => {
      const result = await totalBillingReportStrategy.execute(filters, {
        companyId: 'contract-test', externalDb: partialSource,
        externalDbs: [partialSource], tenantConnection: connection,
      });
      return buildReportSummary(result.data, {
        label: 'Total', numericKeys: ['subtotal', 'iva', 'total'],
      });
    };
    const withoutConvertedCredits = await consolidate();
    assert.deepEqual(withoutConvertedCredits.homeCurrency, {
      currency: 'CRC',
      values: { subtotal: '10100', iva: '0', total: '10100' },
      reasons: { iva: 'missing-data', total: 'missing-data' },
    });
    assert.equal(withoutConvertedCredits.valuesByCurrency?.USD.total, 15);

    await seed(partialSource, 'CreditMemo', [
      { CurrencyName: 'USD', TotalAmount: 2, ExchangeRate: 510 },
    ]);
    const withSomeConvertedCredits = await consolidate();
    assert.deepEqual(withSomeConvertedCredits.homeCurrency, {
      currency: 'CRC',
      values: { subtotal: '10100', iva: '1020', total: '9080' },
      reasons: { iva: 'missing-data', total: 'missing-data' },
    });
    assert.equal(withSomeConvertedCredits.valuesByCurrency?.USD.total, 13);

    await connection.collection(registry.getCollectionName('CreditMemo', 'partial_billing_contract'))
      .updateMany({ CurrencyName: 'USD', ExchangeRate: { $exists: false } }, {
        $set: { ExchangeRate: 530 },
      });
    const complete = await consolidate();
    assert.deepEqual(complete.homeCurrency, {
      currency: 'CRC', values: { subtotal: '10100', iva: '3670', total: '6430' },
    });
    assert.equal(complete.valuesByCurrency?.USD.total, 13);
  });
  const zeroReceipts = source('zero_receipts', ['SalesReceipt']);
  await seed(zeroReceipts, 'SalesReceipt', [{ CurrencyName: 'CRC', TotalAmount: 0 }]);
  assert.equal((await queryNetSalesTotals([zeroReceipts], connection, start, end)).CRC.netSales, 0);
});

test('Ventas por cliente recupera total o impuesto faltante en ambos criterios', async context => {
  context.mock.method(VirtualParamModel, 'find', () => ({
    lean: async () => [],
  }) as unknown as ReturnType<typeof VirtualParamModel.find>);
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose
    .createConnection(server.getUri(), { dbName: 'sales_by_customer_tests' })
    .asPromise();
  context.after(() => connection.close());

  const externalDb = source('sales_by_customer', [
    'Invoice',
    'SalesReceipt',
    'CreditMemo',
    'Customer',
  ]);
  const registry = DynamicModelRegistry.getInstance();
  const collection = (tableName: string) =>
    connection.collection(registry.getCollectionName(tableName, String(externalDb._id)));
  const start = new Date('2026-01-01T00:00:00.000Z');
  const end = new Date('2026-01-31T00:00:00.000Z');

  await collection('Invoice').insertMany([
    {
      TxnDate: start,
      CustomerId: 'customer-1',
      CustomerName: 'Acme',
      CurrencyName: 'CRC',
      // Synthetic case: total reflects a 10 discount; net pre-tax amount is 103 - 13 = 90.
      Subtotal: 100,
      SalesTaxTotal: 13,
      TotalAmount: 103,
    },
    {
      TxnDate: start,
      CustomerId: 'customer-1',
      CustomerName: 'Acme',
      CurrencyName: 'USD',
      Subtotal: 8,
      SalesTaxTotal: 1,
      TotalAmount: 9,
      ExchangeRate: 500,
    },
    {
      TxnDate: new Date('2026-02-01T00:00:00.000Z'),
      CustomerId: 'customer-1',
      CustomerName: 'Acme',
      CurrencyName: 'CRC',
      Subtotal: 900,
    },
  ]);
  await collection('SalesReceipt').insertOne({
    TxnDate: start,
    CustomerId: 'customer-1',
    CustomerName: 'Acme',
    CurrencyName: 'CRC',
    Subtotal: 20,
    TotalAmount: 23,
  });
  await collection('CreditMemo').insertOne({
    TxnDate: start,
    CustomerId: 'customer-1',
    CustomerName: 'Acme',
    CurrencyName: 'CRC',
    Subtotal: 5,
    SalesTaxTotal: 1,
  });
  await collection('Customer').insertOne({
    Id: 'customer-1',
    FullName: 'Acme',
    consolidatedCustomer: 'Grupo Acme',
  });

  const reportContext = {
    companyId: 'company-1',
    externalDb,
    externalDbs: [externalDb],
    tenantConnection: connection,
  } as unknown as import('../reports/reportTypes.js').ReportContext;
  const filters = {
    startDate: '01-01-2026',
    endDate: '31-01-2026',
  };
  const nativeFilters = salesReportStrategy.validateFilters({
    ...filters,
    salesCustomerMode: 'customerCurrency',
  });
  const native = await salesReportStrategy.execute(nativeFilters, reportContext);
  assert.deepEqual(
    native.data.map(row => [row.currency, row.customerName, row.netSales]),
    [
      ['CRC', 'Acme', 105],
      ['USD', 'Acme', 8],
    ]
  );
  assert.deepEqual(native.data.map(row => row._homeCurrency), [
    { currency: 'CRC', values: { netSales: '105' } },
    { currency: 'CRC', values: { netSales: '4000' } },
  ]);
  const { buildReportSummary } = await import('../reports/reportSummary.js');
  assert.deepEqual(buildReportSummary(native.data, {
    label: 'Total', numericKeys: ['netSales'],
  }).homeCurrency, { currency: 'CRC', values: { netSales: '4105' } });

  const consolidatedFilters = salesReportStrategy.validateFilters({
    ...filters,
    salesCustomerMode: 'consolidated',
  });
  const consolidated = await salesReportStrategy.execute(consolidatedFilters, reportContext);
  assert.equal(consolidated.data.length, 1);
  assert.equal(consolidated.data[0]?.currency, 'CRC');
  assert.equal(consolidated.data[0]?.customerName, 'Grupo Acme');
  assert.equal(consolidated.data[0]?.netSales, 4105);
  assert.equal(consolidated.data[0]?._homeCurrency?.values.netSales, '4105');

  await collection('Invoice').insertOne({
    TxnDate: start, CustomerId: 'customer-1', CustomerName: 'Acme',
    CurrencyName: 'USD', Subtotal: 4, SalesTaxTotal: 0, TotalAmount: 4,
  });
  const partial = await salesReportStrategy.execute(nativeFilters, reportContext);
  assert.equal(partial.data.find(row => row.currency === 'USD')?.netSales, 12);
  assert.deepEqual(buildReportSummary(partial.data, {
    label: 'Total', numericKeys: ['netSales'],
  }).homeCurrency, {
    currency: 'CRC', values: { netSales: '4105' }, reasons: { netSales: 'missing-data' },
  });
  const partialConsolidated = await salesReportStrategy.execute(consolidatedFilters, reportContext);
  assert.equal(partialConsolidated.data[0]?.netSales, null);
  assert.deepEqual(partialConsolidated.data[0]?._homeCurrency, {
    currency: 'CRC', values: { netSales: '4105' }, reasons: { netSales: 'missing-data' },
  });
});

test('articulos sin ventas agrupa lineas por factura y consulta la actividad una sola vez', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose
    .createConnection(server.getUri(), { dbName: 'items_without_sales_tests' })
    .asPromise();
  context.after(() => connection.close());
  const externalDb = source('inventory_source', ['Items', 'InvoiceLineItem', 'Invoice']);
  const registry = DynamicModelRegistry.getInstance();
  const collection = (name: string) =>
    connection.collection(registry.getCollectionName(name, String(externalDb._id)));
  await collection('Items').insertMany([
    { Id: 'old', Name: 'Old', SalesDesc: 'Historico' },
    { Id: 'current', Name: 'Current' },
    { Id: 'end', Name: 'End' },
    { Id: 'future', Name: 'Future' },
    { Id: 'never', Name: 'Never' },
    { Name: 'Fallback' },
  ].map(item => ({ ...item, activeAnalysis: 'Activo', QuantityOnHand: 1 })));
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
  assert.deepEqual(result.data.map(({ code, description, lastSaleDate }) => ({ code, description, lastSaleDate })), [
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

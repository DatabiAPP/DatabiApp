import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
const { default: invoiceReportStrategy } = await import('../reports/strategies/invoiceReportStrategy.js');
const { default: accountsReceivableAgingReportStrategy } = await import('../reports/strategies/accountsReceivableAgingReportStrategy.js');
const { default: totalBillingReportStrategy } = await import('../reports/strategies/totalBillingReportStrategy.js');
const { default: customersWithoutSalesReportStrategy } = await import('../reports/strategies/customersWithoutSalesReportStrategy.js');
const { queryReportAvailableYears } = await import('../reports/reportModelUtils.js');
const { quickBooksDesktopBillingSourceFields } = await import('../reports/origins/quickbooksDesktop/sourceFields.js');

test('invoice reports apply the selected currencies and USD base before grouping', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  await mongoose.connect(mongo.getUri(), { dbName: 'currency_report_metadata' });
  context.after(() => mongoose.disconnect());
  const connection = await mongoose.createConnection(mongo.getUri(), { dbName: 'currency_report' }).asPromise();
  context.after(() => connection.close());
  const externalDb = {
    _id: 'invoice_source',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Invoice', params: [] }],
  } as unknown as IExternalDb;
  const name = DynamicModelRegistry.getInstance().getCollectionName('Invoice', 'invoice_source');
  await connection.collection(name).insertMany([
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerName: 'A', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 500 },
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerName: 'B', CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 13 },
  ]);
  const result = await invoiceReportStrategy.execute(
    { startDate: '01-01-2026', endDate: '31-01-2026' },
    {
      companyId: 'company',
      externalDb,
      externalDbs: [externalDb],
      tenantConnection: connection,
      companySettings: {
        dataSource: 'quickbooks_desktop',
        multiCurrency: true,
        currencies: ['USD'],
        baseCurrency: 'USD',
        currencyLinks: [],
        consolidatedCustomer: false,
        enabledItemTypes: [],
        sourceHomeCurrencies: [{ sourceId: 'invoice_source', currency: 'USD' }],
      },
    }
  );
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].customerName, 'A');
  assert.equal(result.data[0]._homeCurrency.currency, 'USD');
  assert.equal(result.data[0]._homeCurrency.values.total, '113');
  const defaultSource = await invoiceReportStrategy.execute(
      { startDate: '01-01-2026', endDate: '31-01-2026' },
      {
        companyId: 'company',
        externalDb,
        externalDbs: [externalDb],
        tenantConnection: connection,
        companySettings: {
          dataSource: 'quickbooks_desktop',
          multiCurrency: true,
          currencies: ['USD'],
          baseCurrency: 'USD',
          currencyLinks: [],
          consolidatedCustomer: false,
          enabledItemTypes: [],
          sourceHomeCurrencies: [],
        },
      }
  );
  assert.equal(defaultSource.data[0]._homeCurrency.values.total, '113');
});

test('customers without sales ignores excluded currencies and identifies the last purchase currency', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  await mongoose.connect(mongo.getUri(), { dbName: 'no_sales_currency_metadata' });
  context.after(() => mongoose.disconnect());
  const connection = await mongoose.createConnection(mongo.getUri(), { dbName: 'no_sales_currency' }).asPromise();
  context.after(() => connection.close());
  const externalDb = {
    _id: 'customer_source',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Customer', params: [] }, { name: 'Invoice', params: [] }],
  } as unknown as IExternalDb;
  const registry = DynamicModelRegistry.getInstance();
  await connection.collection(registry.getCollectionName('Customer', 'customer_source')).insertMany([
    { Id: 'a', FullName: 'A', IsActive: true, consolidatedCustomer: 'Grupo' },
    { Id: 'b', FullName: 'B', IsActive: true },
  ]);
  await connection.collection(registry.getCollectionName('Invoice', 'customer_source')).insertMany([
    { TxnDate: new Date('2025-12-15T00:00:00Z'), CustomerId: 'a', CustomerName: 'A', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 0 },
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerId: 'a', CustomerName: 'A', CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 0 },
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerId: 'b', CustomerName: 'B', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 0 },
  ]);
  const result = await customersWithoutSalesReportStrategy.execute(
    { startDate: '01-01-2026', endDate: '31-01-2026' },
    {
      companyId: 'company', externalDb, externalDbs: [externalDb], tenantConnection: connection,
      companySettings: {
        dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['USD'], baseCurrency: 'USD',
        currencyLinks: [], consolidatedCustomer: false, enabledItemTypes: [],
        sourceHomeCurrencies: [{ sourceId: 'customer_source', currency: 'USD' }],
      },
    }
  );
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].customerName, 'A');
  assert.equal(result.data[0].consolidatedCustomer, null);
  assert.equal(result.data[0].lastPurchaseAmount, 100);
  assert.equal(result.data[0].currency, 'USD');
});

test('comparison years use the interpreted and permitted company currencies', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  const connection = await mongoose.createConnection(mongo.getUri(), { dbName: 'comparison_currency' }).asPromise();
  context.after(() => connection.close());
  const externalDb = {
    _id: 'comparison_source',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Invoice', params: [] }],
  } as unknown as IExternalDb;
  const name = DynamicModelRegistry.getInstance().getCollectionName('Invoice', 'comparison_source');
  await connection.collection(name).insertMany([
    { TxnDate: new Date('2025-01-15T00:00:00Z'), CurrencyName: 'USD' },
    { TxnDate: new Date('2024-01-15T00:00:00Z'), CurrencyName: 'CRC' },
  ]);
  const settings = {
    dataSource: 'quickbooks_desktop' as const,
    multiCurrency: true,
    currencies: ['USD' as const],
    baseCurrency: 'USD' as const,
    currencyLinks: [] as Array<{ from: 'CRC'; to: 'USD' }>,
    consolidatedCustomer: false,
    enabledItemTypes: [],
    sourceHomeCurrencies: [{ sourceId: 'comparison_source', currency: 'USD' as const }],
  };
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const years = () => queryReportAvailableYears(
    [externalDb], connection, ['Invoice'], filters, quickBooksDesktopBillingSourceFields, undefined, settings
  );
  assert.deepEqual(await years(), [2025]);
  settings.currencyLinks = [{ from: 'CRC', to: 'USD' }];
  assert.deepEqual(await years(), [2025, 2024]);
  assert.deepEqual(await queryReportAvailableYears(
    [externalDb], connection, ['Invoice'], { ...filters, currency: 'USD' },
    quickBooksDesktopBillingSourceFields, undefined, settings
  ), [2025, 2024]);
});

test('total billing applies company currency settings to each source before aggregating', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  await mongoose.connect(mongo.getUri(), { dbName: 'billing_currency_metadata' });
  context.after(() => mongoose.disconnect());
  const connection = await mongoose.createConnection(mongo.getUri(), { dbName: 'billing_currency' }).asPromise();
  context.after(() => connection.close());
  const externalDb = {
    _id: 'billing_source',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Invoice', params: [] }, { name: 'CreditMemo', params: [] }],
  } as unknown as IExternalDb;
  const name = DynamicModelRegistry.getInstance().getCollectionName('Invoice', 'billing_source');
  await connection.collection(name).insertMany([
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 500 },
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 13 },
  ]);
  const result = await totalBillingReportStrategy.execute(
    { startDate: '01-01-2026', endDate: '31-01-2026' },
    {
      companyId: 'company',
      externalDb,
      externalDbs: [externalDb],
      tenantConnection: connection,
      companySettings: {
        dataSource: 'quickbooks_desktop',
        multiCurrency: true,
        currencies: ['USD'],
        baseCurrency: 'USD',
        currencyLinks: [],
        consolidatedCustomer: false,
        enabledItemTypes: [],
        sourceHomeCurrencies: [{ sourceId: 'billing_source', currency: 'USD' }],
      },
    }
  );
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].currency, 'USD');
  assert.equal(result.data[0]._homeCurrency?.currency, 'USD');
  assert.equal(result.data[0]._homeCurrency?.values.total, '113');
});

test('accounts receivable excludes non-selected currencies and values USD payments in the USD base', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  await mongoose.connect(mongo.getUri(), { dbName: 'aging_currency_metadata' });
  context.after(() => mongoose.disconnect());
  const connection = await mongoose.createConnection(mongo.getUri(), { dbName: 'aging_currency' }).asPromise();
  context.after(() => connection.close());
  const externalDb = {
    _id: 'aging_source',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{ name: 'Invoice', params: [] }],
  } as unknown as IExternalDb;
  const name = DynamicModelRegistry.getInstance().getCollectionName('Invoice', 'aging_source');
  await connection.collection(name).insertMany([
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerName: 'A', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, AppliedAmount: 13, BalanceRemaining: 100, IsPaid: false },
    { TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerName: 'B', CurrencyName: 'CRC', Subtotal: 100, SalesTaxTotal: 13, AppliedAmount: 13, BalanceRemaining: 100, IsPaid: false },
  ]);
  const result = await accountsReceivableAgingReportStrategy.execute(
    { startDate: '01-01-2026', endDate: '31-01-2026' },
    {
      companyId: 'company',
      externalDb,
      externalDbs: [externalDb],
      tenantConnection: connection,
      companySettings: {
        dataSource: 'quickbooks_desktop',
        multiCurrency: false,
        currencies: ['USD', 'CRC'],
        baseCurrency: 'USD',
        currencyLinks: [],
        consolidatedCustomer: false,
        enabledItemTypes: [],
        sourceHomeCurrencies: [{ sourceId: 'aging_source', currency: 'USD' }],
      },
    }
  );
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].customer, 'A');
  assert.equal(result.data[0]._homeCurrency?.currency, 'USD');
  assert.equal(result.data[0]._homeCurrency?.values.totalPayments, '13');
});

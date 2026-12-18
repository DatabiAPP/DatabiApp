import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import VirtualParamModel from '../models/virtualParamModel.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';

const { default: sales } = await import('../reports/strategies/salesReportStrategy.js');
const { default: billing } = await import('../reports/strategies/billingPaymentsByCustomerReportStrategy.js');

test('sales and billing use company currency and keep unconsolidated customers distinct', async t => {
  const mongo = await MongoMemoryServer.create();
  const connection = await mongoose.createConnection(mongo.getUri(), { dbName: 'report_company_currency' }).asPromise();
  t.after(async () => { await connection.close(); await mongo.stop(); });
  t.mock.method(VirtualParamModel, 'find', () => ({
    lean: async () => [],
  }) as unknown as ReturnType<typeof VirtualParamModel.find>);

  const sourceId = 'currency_report_source';
  const externalDb = {
    _id: sourceId,
    typeOfOrigin: 'quickbooks_desktop',
    tables: [
      ...['Invoice', 'SalesReceipt', 'CreditMemo', 'Customer'].map(name => ({ name, params: [] })),
      { name: 'ReceivePayment', params: ['TxnDate', 'CustomerId', 'CustomerName', 'TotalAmount', 'CurrencyName'].map(name => ({ name, type: 'string' })) },
    ],
  } as unknown as IExternalDb;
  const registry = DynamicModelRegistry.getInstance();
  const collection = (name: string) => connection.collection(registry.getCollectionName(name, sourceId));
  const date = new Date('2026-01-15T00:00:00.000Z');
  await collection('Customer').insertMany([
    { Id: 'c1', FullName: 'Cliente', consolidatedCustomer: 'Grupo' },
    { Id: 'c2', FullName: 'Cliente', consolidatedCustomer: 'Grupo' },
  ]);
  await collection('Invoice').insertMany([
    { TxnDate: date, CustomerId: 'c1', CustomerName: 'Cliente', CurrencyName: 'USD', TotalAmount: 100, SalesTaxTotal: 10, ExchangeRate: 2 },
    { TxnDate: date, CustomerId: 'c2', CustomerName: 'Cliente', CurrencyName: 'USD', TotalAmount: 40, SalesTaxTotal: 0 },
    { TxnDate: date, CustomerId: 'c1', CustomerName: 'Cliente', CurrencyName: 'CRC', TotalAmount: 500, SalesTaxTotal: 0 },
    { TxnDate: date, CustomerId: 'c1', CustomerName: 'Cliente', CurrencyName: 'EUR', TotalAmount: 50, SalesTaxTotal: 0, ExchangeRate: 5 },
    { TxnDate: date, CustomerId: 'c3', CustomerName: 'Euro', CurrencyName: 'EUR', TotalAmount: 70, SalesTaxTotal: 0, ExchangeRate: 5 },
  ]);
  await collection('ReceivePayment').insertMany([
    { TxnDate: date, CustomerId: 'c1', CustomerName: 'Cliente', CurrencyName: 'USD', TotalAmount: 20 },
    { TxnDate: date, CustomerId: 'c2', CustomerName: 'Cliente', CurrencyName: 'USD', TotalAmount: 10 },
    { TxnDate: date, CustomerId: 'c1', CustomerName: 'Cliente', CurrencyName: 'CRC', TotalAmount: 300 },
    { TxnDate: date, CustomerId: 'c1', CustomerName: 'Cliente', CurrencyName: 'EUR', TotalAmount: 6, ExchangeRate: 5 },
    { TxnDate: date, CustomerId: 'c3', CustomerName: 'Euro', CurrencyName: 'EUR', TotalAmount: 5, ExchangeRate: 5 },
  ]);
  const companySettings = {
    dataSource: 'quickbooks_desktop' as const,
    multiCurrency: false,
    currencies: ['USD' as const],
    baseCurrency: 'USD' as const,
    currencyLinks: [] as Array<{ from: 'CRC'; to: 'USD' }>,
    consolidatedCustomer: false,
    enabledItemTypes: [],
    sourceHomeCurrencies: [{ sourceId, currency: 'CRC' as const }],
  };
  const reportContext = { companyId: 'test', externalDb, externalDbs: [externalDb], tenantConnection: connection, companySettings };
  const dates = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const salesFilters = sales.validateFilters({ ...dates, salesCustomerMode: 'consolidated' });
  const billingFilters = billing.validateFilters(dates);

  const nativeSales = await sales.execute(salesFilters, reportContext);
  assert.deepEqual(nativeSales.data.map(row => [row.currency, row.netSales]).sort((a, b) => Number(a[1]) - Number(b[1])), [['USD', 40], ['USD', 90]]);
  assert.ok(nativeSales.data.every(row => row._homeCurrency?.currency === 'USD'));
  const nativeBilling = await billing.execute(billingFilters, reportContext);
  assert.deepEqual(nativeBilling.data.map(row => [row.currency, row.totalBilling, row.paymentsReceived]).sort((a, b) => Number(a[1]) - Number(b[1])), [['USD', 40, 10], ['USD', 100, 20]]);

  companySettings.currencyLinks = [{ from: 'CRC', to: 'USD' }];
  const linkedSales = await sales.execute(salesFilters, reportContext);
  assert.deepEqual(linkedSales.data.map(row => row.netSales).sort((a, b) => Number(a) - Number(b)), [40, 590]);
  const linkedBilling = await billing.execute(billingFilters, reportContext);
  assert.deepEqual(linkedBilling.data.map(row => [row.totalBilling, row.paymentsReceived]).sort((a, b) => Number(a[0]) - Number(b[0])), [[40, 10], [600, 320]]);

  const multiContext = {
    ...reportContext,
    companySettings: { ...companySettings, multiCurrency: true, currencies: ['USD', 'EUR'] as ('USD' | 'EUR')[] },
  };
  const multiSales = await sales.execute(salesFilters, multiContext);
  const euroSales = multiSales.data.find(row => row.customerName === 'Euro');
  assert.deepEqual(euroSales?._homeCurrency, { currency: 'USD', values: { netSales: null }, reasons: { netSales: 'unsupported' } });
  const multiBilling = await billing.execute(billingFilters, multiContext);
  const euroBilling = multiBilling.data.find(row => row.customer === 'Euro');
  assert.equal(euroBilling?.totalBilling, null);
  assert.equal(euroBilling?.paymentsReceived, null);
  assert.deepEqual(euroBilling?._homeCurrency.reasons, { totalBilling: 'unsupported', paymentsReceived: 'unsupported' });

  const consolidatedContext = {
    ...multiContext,
    companySettings: { ...multiContext.companySettings, consolidatedCustomer: true },
  };
  const groupSales = (await sales.execute(salesFilters, consolidatedContext)).data.find(row => row.customerName === 'Grupo');
  assert.equal(groupSales?.currency, 'USD');
  assert.equal(groupSales?.netSales, null);
  assert.deepEqual(groupSales?._homeCurrency, { currency: 'USD', values: { netSales: '630' }, reasons: { netSales: 'unsupported' } });
  const groupBilling = (await billing.execute(billingFilters, consolidatedContext)).data.find(row => row.customer === 'Grupo');
  assert.equal(groupBilling?.currency, 'USD');
  assert.equal(groupBilling?.totalBilling, null);
  assert.equal(groupBilling?.paymentsReceived, null);
  assert.deepEqual(groupBilling?._homeCurrency, {
    currency: 'USD',
    values: { totalBilling: '640', paymentsReceived: '330' },
    reasons: { totalBilling: 'unsupported', paymentsReceived: 'unsupported' },
  });

  const secondId = 'currency_report_other_source';
  const secondSource = { ...externalDb, _id: secondId } as unknown as IExternalDb;
  const otherCollection = (name: string) => connection.collection(registry.getCollectionName(name, secondId));
  await otherCollection('Invoice').insertOne({
    TxnDate: date, CustomerId: 'c5', CustomerName: 'Other', CurrencyName: 'USD',
    TotalAmount: 30, SalesTaxTotal: 0, ExchangeRate: 3,
  });
  await otherCollection('ReceivePayment').insertOne({
    TxnDate: date, CustomerId: 'c5', CustomerName: 'Other', CurrencyName: 'USD',
    TotalAmount: 7, ExchangeRate: 3,
  });
  const crcSettings = {
    ...companySettings,
    multiCurrency: true,
    currencies: ['CRC', 'USD'] as ('CRC' | 'USD')[],
    baseCurrency: 'CRC' as const,
    currencyLinks: [],
    sourceHomeCurrencies: [
      { sourceId, currency: 'CRC' as const },
      { sourceId: secondId, currency: 'USD' as const },
    ],
  };
  const multiSourceContext = {
    ...reportContext, externalDbs: [externalDb, secondSource], companySettings: crcSettings,
  };
  const sourceRows = (await sales.execute(salesFilters, multiSourceContext)).data;
  assert.equal(sourceRows.find(row => row.customerName === 'Cliente' && row.currency === 'USD' && row.netSales === 90)?._homeCurrency?.values.netSales, '180');
  assert.equal(sourceRows.find(row => row.customerName === 'Other')?._homeCurrency?.reasons?.netSales, 'unsupported');
  const secondBilling = await billing.execute(billingFilters, {
    ...multiSourceContext, externalDb: secondSource,
  });
  assert.equal(secondBilling.data[0]?.totalBilling, null);
  assert.equal(secondBilling.data[0]?._homeCurrency.reasons?.totalBilling, 'unsupported');
  assert.equal(secondBilling.data[0]?._homeCurrency.reasons?.paymentsReceived, 'unsupported');

  await otherCollection('Invoice').insertMany([
    { TxnDate: date, CustomerName: 'Sin identificador', CurrencyName: 'USD', TotalAmount: 11, SalesTaxTotal: 0 },
    { TxnDate: date, CustomerName: 'Sin identificador', CurrencyName: 'USD', TotalAmount: 12, SalesTaxTotal: 0 },
    { TxnDate: date, CustomerId: '   ', CustomerName: 'Sin identificador', CurrencyName: 'USD', TotalAmount: 13, SalesTaxTotal: 0 },
    { TxnDate: date, CustomerId: '   ', CustomerName: 'Sin identificador', CurrencyName: 'USD', TotalAmount: 14, SalesTaxTotal: 0 },
  ]);
  const unidentified = { ...reportContext, externalDb: secondSource, externalDbs: [secondSource], companySettings: { ...companySettings, sourceHomeCurrencies: [{ sourceId: secondId, currency: 'USD' as const }] } };
  const unknownSales = (await sales.execute(salesFilters, unidentified)).data.filter(row => row.customerName === 'Sin identificador');
  assert.deepEqual(unknownSales.map(row => row.netSales).sort(), [11, 12, 13, 14]);
  const unknownBilling = (await billing.execute(billingFilters, unidentified)).data.filter(row => row.customer === 'Sin identificador');
  assert.deepEqual(unknownBilling.map(row => row.totalBilling).sort(), [11, 12, 13, 14]);

  await collection('Customer').insertMany([
    { Id: 'c6', FullName: 'Nombre repetido' },
    { Id: 'c7', FullName: 'Nombre repetido' },
  ]);
  await collection('Invoice').insertMany([
    { TxnDate: date, CustomerId: 'c6', CustomerName: 'Nombre repetido', CurrencyName: 'USD', TotalAmount: 12, SalesTaxTotal: 0 },
    { TxnDate: date, CustomerId: 'c7', CustomerName: 'Nombre repetido', CurrencyName: 'USD', TotalAmount: 24, SalesTaxTotal: 0 },
  ]);
  const distinctSales = (await sales.execute(salesFilters, consolidatedContext)).data.filter(row => row.customerName === 'Nombre repetido');
  assert.deepEqual(distinctSales.map(row => row.netSales).sort((a, b) => Number(a) - Number(b)), [12, 24]);
  const distinctBilling = (await billing.execute(billingFilters, consolidatedContext)).data.filter(row => row.customer === 'Nombre repetido');
  assert.deepEqual(distinctBilling.map(row => row.totalBilling).sort((a, b) => Number(a) - Number(b)), [12, 24]);
});

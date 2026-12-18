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

const { default: invoiceReport } = await import('../reports/strategies/invoiceReportStrategy.js');
const { default: agingReport } = await import(
  '../reports/strategies/accountsReceivableAgingReportStrategy.js'
);

test('company customer consolidation groups only linked branches per currency', async t => {
  const mongo = await MongoMemoryServer.create();
  const connection = await mongoose
    .createConnection(mongo.getUri(), { dbName: 'customer_consolidation' })
    .asPromise();
  t.after(async () => {
    await connection.close();
    await mongo.stop();
  });
  t.mock.method(
    VirtualParamModel,
    'find',
    () =>
      ({
        lean: async () => [],
      } as unknown as ReturnType<typeof VirtualParamModel.find>)
  );

  const sourceId = 'customer_consolidation_source';
  const externalDb = {
    _id: sourceId,
    typeOfOrigin: 'quickbooks_desktop',
    tables: ['Invoice', 'Customer'].map(name => ({ name, params: [] })),
  } as unknown as IExternalDb;
  const collection = (name: string) =>
    connection.collection(DynamicModelRegistry.getInstance().getCollectionName(name, sourceId));
  await collection('Customer').insertMany([
    { Id: 'c1', FullName: 'Norte', consolidatedCustomer: 'Grupo' },
    { Id: 'c2', FullName: 'Sur', consolidatedCustomer: 'Grupo' },
    { Id: 'u1', FullName: 'Grupo' },
    { Id: 'u2', FullName: 'Grupo' },
  ]);
  const date = new Date('2026-01-15T00:00:00Z');
  await collection('Invoice').insertMany(
    [
      {
        CustomerId: 'c1',
        CustomerName: 'Norte',
        CurrencyName: 'USD',
        RefNumber: '1',
        Subtotal: 100,
        SalesTaxTotal: 10,
        TotalAmount: 110,
        AppliedAmount: 10,
        BalanceRemaining: 100,
        ExchangeRate: 2,
      },
      {
        CustomerId: 'c2',
        CustomerName: 'Sur',
        CurrencyName: 'USD',
        RefNumber: '2',
        Subtotal: 40,
        SalesTaxTotal: 4,
        TotalAmount: 44,
        AppliedAmount: 4,
        BalanceRemaining: 40,
      },
      {
        CustomerId: 'c1',
        CustomerName: 'Norte',
        CurrencyName: 'CRC',
        RefNumber: '3',
        Subtotal: 30,
        SalesTaxTotal: 3,
        TotalAmount: 33,
        AppliedAmount: 3,
        BalanceRemaining: 30,
      },
      {
        CustomerId: 'u1',
        CustomerName: 'Grupo',
        CurrencyName: 'USD',
        RefNumber: '4',
        Subtotal: 7,
        SalesTaxTotal: 0,
        TotalAmount: 7,
        AppliedAmount: 0,
        BalanceRemaining: 7,
        ExchangeRate: 2,
      },
      {
        CustomerId: 'u2',
        CustomerName: 'Grupo',
        CurrencyName: 'USD',
        RefNumber: '5',
        Subtotal: 8,
        SalesTaxTotal: 0,
        TotalAmount: 8,
        AppliedAmount: 0,
        BalanceRemaining: 8,
        ExchangeRate: 2,
      },
    ].map(row => ({ ...row, TxnDate: date, DueDate: date, IsPaid: false }))
  );

  const companySettings = {
    dataSource: 'quickbooks_desktop' as const,
    multiCurrency: true,
    currencies: ['CRC', 'USD'] as ('CRC' | 'USD')[],
    baseCurrency: 'CRC' as const,
    currencyLinks: [],
    enabledItemTypes: [],
    sourceHomeCurrencies: [{ sourceId, currency: 'CRC' as const }],
  };
  const context = {
    companyId: 'test',
    externalDb,
    externalDbs: [externalDb],
    tenantConnection: connection,
  };
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const run = async (consolidatedCustomer: boolean | undefined) => {
    const companyContext = {
      ...context,
      companySettings: { ...companySettings, consolidatedCustomer },
    };
    return {
      invoices: (await invoiceReport.execute(filters, companyContext)).data,
      aging: (await agingReport.execute(filters, companyContext)).data,
    };
  };

  const consolidated = await run(true);
  await t.test('invoice totals preserve currencies and partial home values', () => {
    assert.equal(consolidated.invoices.length, 4);
    const groupInvoice = consolidated.invoices.find(
      row => row.consolidatedCustomer === 'Grupo' && row.currency === 'USD'
    )!;
    assert.equal(groupInvoice.customerName, 'Grupo');
    assert.deepEqual([groupInvoice.subtotal, groupInvoice.iva, groupInvoice.total], [140, 14, 154]);
    assert.deepEqual(groupInvoice._homeCurrency, {
      currency: 'CRC',
      values: { subtotal: '200', iva: '20', total: '220' },
      reasons: { subtotal: 'missing-data', iva: 'missing-data', total: 'missing-data' },
    });
    assert.equal(
      consolidated.invoices.find(
        row => row.consolidatedCustomer === 'Grupo' && row.currency === 'CRC'
      )?.total,
      33
    );
    assert.deepEqual(
      consolidated.invoices
        .filter(row => row.consolidatedCustomer === null)
        .map(row => row.total)
        .sort((a, b) => a - b),
      [7, 8]
    );
  });

  await t.test('aging keeps invoice details and partial home values', () => {
    assert.equal(consolidated.aging.length, 4);
    const groupAging = consolidated.aging.find(
      row => row.consolidatedCustomer === 'Grupo' && row.currency === 'USD'
    )!;
    assert.equal(groupAging.customer, 'Grupo');
    assert.deepEqual(
      [groupAging.totalAmount, groupAging.totalPayments, groupAging.totalBalance],
      [154, 14, 140]
    );
    assert.deepEqual(groupAging.invoices.map(row => row.number).sort(), ['1', '2']);
    assert.deepEqual(groupAging._homeCurrency, {
      currency: 'CRC',
      values: { totalAmount: '220', totalPayments: null, totalBalance: '200' },
      reasons: {
        totalAmount: 'missing-data',
        totalPayments: 'unsupported',
        totalBalance: 'missing-data',
      },
    });
    assert.equal(
      consolidated.aging.find(row => row.consolidatedCustomer === 'Grupo' && row.currency === 'CRC')
        ?.totalBalance,
      30
    );
    assert.deepEqual(
      consolidated.aging
        .filter(row => row.consolidatedCustomer === null)
        .map(row => row.totalAmount)
        .sort((a, b) => a - b),
      [7, 8]
    );
  });

  const separate = await run(false);
  await t.test('disabled keeps distinct IDs separate even with the same name', () => {
    assert.equal(separate.invoices.length, 5);
    assert.equal(separate.aging.length, 5);
    assert.ok(
      [...separate.invoices, ...separate.aging].every(row => row.consolidatedCustomer === null)
    );
  });

  const legacy = await run(undefined);
  await t.test('undefined preserves legacy grouping', () => {
    assert.equal(legacy.invoices.length, 5);
    assert.equal(legacy.aging.length, 4);
    assert.equal(
      legacy.invoices.find(row => row.customerName === 'Norte' && row.currency === 'USD')
        ?.consolidatedCustomer,
      'Grupo'
    );
    assert.equal(legacy.aging.find(row => row.customer === 'Grupo')?.totalAmount, 15);
  });

  await collection('Invoice').insertOne({
    TxnDate: date,
    DueDate: date,
    IsPaid: false,
    CustomerId: 'unlinked',
    CustomerName: 'Norte',
    CurrencyName: 'USD',
    RefNumber: '6',
    Subtotal: 9,
    SalesTaxTotal: 0,
    TotalAmount: 9,
    AppliedAmount: 0,
    BalanceRemaining: 9,
    ExchangeRate: 2,
  });
  const ambiguous = await run(true);
  await t.test('a different ID does not inherit a branch name consolidation', () => {
    assert.equal(
      ambiguous.invoices.find(row => row.consolidatedCustomer === 'Grupo' && row.currency === 'USD')
        ?.total,
      154
    );
    assert.equal(
      ambiguous.aging.find(row => row.consolidatedCustomer === 'Grupo' && row.currency === 'USD')
        ?.totalAmount,
      154
    );
    assert.equal(ambiguous.invoices.find(row => row.customerId === 'unlinked')?.total, 9);
    assert.ok(ambiguous.aging.some(row => row.customer === 'Norte' && row.totalAmount === 9));
  });

  await collection('Invoice').insertOne({
    TxnDate: date,
    DueDate: date,
    IsPaid: false,
    CustomerName: 'Sur',
    CurrencyName: 'USD',
    RefNumber: '7',
    Subtotal: 6,
    SalesTaxTotal: 0,
    TotalAmount: 6,
    AppliedAmount: 0,
    BalanceRemaining: 6,
    ExchangeRate: 2,
  });
  const withoutId = await run(true);
  await t.test('a missing ID resolves the configured customer by name', () => {
    assert.equal(
      withoutId.invoices.find(row => row.consolidatedCustomer === 'Grupo' && row.currency === 'USD')
        ?.total,
      160
    );
    assert.deepEqual(
      withoutId.aging
        .find(row => row.consolidatedCustomer === 'Grupo' && row.currency === 'USD')
        ?.invoices.map(row => row.number)
        .sort(),
      ['1', '2', '7']
    );
  });
});

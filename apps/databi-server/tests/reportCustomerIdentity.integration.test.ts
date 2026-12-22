import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { buildCustomerHierarchy } from '../utils/customerHierarchy.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';

const { loadCustomerConsolidationMap, resolveCustomerConsolidation } = await import(
  '../reports/reportModelUtils.js'
);
const { default: invoiceReport } = await import('../reports/strategies/invoiceReportStrategy.js');
const { default: agingReport } = await import(
  '../reports/strategies/accountsReceivableAgingReportStrategy.js'
);
const { default: salesReport } = await import('../reports/strategies/salesReportStrategy.js');
const { default: billingReport } = await import(
  '../reports/strategies/billingPaymentsByCustomerReportStrategy.js'
);

test('hierarchy does not pick a duplicate, link a cycle, or infer a missing parent by depth', () => {
  const hierarchy = buildCustomerHierarchy([
    { Id: 'root', Sublevel: 0 },
    { Id: 'duplicate', Sublevel: 0 },
    { Id: 'duplicate', Sublevel: 0 },
    { Id: 'ambiguous', ParentId: 'duplicate', Sublevel: 1 },
    { Id: 'cycle-a', ParentId: 'cycle-b', Sublevel: 1 },
    { Id: 'cycle-b', ParentId: 'cycle-a', Sublevel: 2 },
    { Id: 'wrong-depth', ParentId: 'root', Sublevel: 2 },
    { Id: 'no-reference', Sublevel: 1 },
    { Id: 'no-depth' },
  ]);
  for (const id of ['ambiguous', 'cycle-a', 'cycle-b', 'wrong-depth', 'no-reference', 'no-depth']) {
    assert.match(hierarchy.label(id), /Relación sin resolver/, id);
  }
});

test('customer names resolve only when they identify a single customer', async t => {
  const mongo = await MongoMemoryServer.create();
  const connection = await mongoose
    .createConnection(mongo.getUri(), { dbName: 'customer_identity' })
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
  const sourceId = 'customer_identity_source';
  const externalDb = {
    _id: sourceId,
    typeOfOrigin: 'quickbooks_desktop',
    tables: [
      ...['Customer', 'Invoice', 'SalesReceipt', 'CreditMemo'].map(name => ({ name, params: [] })),
      {
        name: 'ReceivePayment',
        params: ['TxnDate', 'CustomerId', 'CustomerName', 'TotalAmount', 'CurrencyName'].map(
          name => ({ name, type: 'string' })
        ),
      },
    ],
  } as unknown as IExternalDb;
  const collection = (name: string) =>
    connection.collection(DynamicModelRegistry.getInstance().getCollectionName(name, sourceId));
  await collection('Customer').insertMany([
    { Id: 'a', FullName: 'Mismo', consolidatedCustomer: 'Grupo A' },
    { Id: 'b', FullName: ' Mismo ', consolidatedCustomer: 'Grupo B' },
    { Id: 'c', FullName: 'Unidos', consolidatedCustomer: 'Grupo C' },
    { Id: 'd', FullName: 'Unidos', consolidatedCustomer: 'Grupo C' },
    { Id: 'e', FullName: 'SinGrupo', consolidatedCustomer: 'Grupo E' },
    { Id: 'f', FullName: 'SinGrupo' },
    { Id: 'g', FullName: 'Único', consolidatedCustomer: 'Grupo U' },
    { Id: 'h', FullName: 'SinVinculo' },
    { Id: 'i', FullName: 'SinGrupo2' },
    { Id: 'j', FullName: 'SinGrupo2', consolidatedCustomer: 'Grupo J' },
    { Id: 'dup', FullName: 'Repetido', consolidatedCustomer: 'Grupo D' },
    { Id: 'dup', FullName: 'Repetido', consolidatedCustomer: 'Grupo D' },
    { FullName: 'SinId', consolidatedCustomer: 'Grupo I' },
    { FullName: 'DobleSinId', consolidatedCustomer: 'Grupo X' },
    { FullName: 'DobleSinId', consolidatedCustomer: 'Grupo X' },
  ]);
  const map = await loadCustomerConsolidationMap(externalDb, connection);
  await t.test('rejects duplicate names even across the same group or unlinked customers', () => {
    for (const name of ['Mismo', 'Unidos', 'SinGrupo', 'SinGrupo2', 'DobleSinId']) {
      assert.equal(resolveCustomerConsolidation(map, null, name), null, name);
    }
  });
  await t.test('prioritizes known IDs and permits unique name fallback', () => {
    assert.equal(resolveCustomerConsolidation(map, 'a', 'Mismo'), 'Grupo A');
    assert.equal(resolveCustomerConsolidation(map, 'b', 'Mismo'), 'Grupo B');
    assert.equal(resolveCustomerConsolidation(map, 'f', 'Único'), null);
    assert.equal(resolveCustomerConsolidation(map, null, '  ÚNICO '), 'Grupo U');
    assert.equal(resolveCustomerConsolidation(map, 'unknown', 'Único'), null);
    assert.equal(resolveCustomerConsolidation(map, '  ', 'Único'), 'Grupo U');
    assert.equal(resolveCustomerConsolidation(map, null, 'Repetido'), 'Grupo D');
    assert.equal(resolveCustomerConsolidation(map, null, 'SinId'), 'Grupo I');
  });

  const date = new Date('2026-01-15T00:00:00Z');
  await collection('Invoice').insertMany(
    [
      { CustomerName: 'Mismo', Subtotal: 10 },
      { CustomerName: 'Unidos', Subtotal: 20 },
      { CustomerName: 'SinGrupo', Subtotal: 30 },
      { CustomerName: 'Único', Subtotal: 40 },
      { CustomerId: 'unknown', CustomerName: 'Único', Subtotal: 7 },
      { CustomerId: 'a', CustomerName: 'Mismo', Subtotal: 50 },
      { CustomerId: 'b', CustomerName: 'Mismo', Subtotal: 60 },
      { CustomerId: 'e', CustomerName: 'SinGrupo', Subtotal: 90 },
      { CustomerId: 'f', CustomerName: 'SinGrupo', Subtotal: 100 },
    ].map(row => ({
      ...row,
      TxnDate: date,
      DueDate: date,
      CurrencyName: 'CRC',
      SalesTaxTotal: 0,
      AppliedAmount: 0,
      BalanceRemaining: row.Subtotal,
      IsPaid: false,
    }))
  );
  const context = {
    companyId: 'company',
    externalDb,
    externalDbs: [externalDb],
    tenantConnection: connection,
    companySettings: {
      dataSource: 'quickbooks_desktop' as const,
      multiCurrency: false,
      currencies: ['CRC' as const],
      baseCurrency: 'CRC' as const,
      currencyLinks: [],
      consolidatedCustomer: true,
      enabledItemTypes: [],
      sourceHomeCurrencies: [{ sourceId, currency: 'CRC' as const }],
    },
  };
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const invoices = (await invoiceReport.execute(filters, context)).data;
  const aging = (await agingReport.execute(filters, context)).data;
  await t.test('invoice and aging reports do not assign ambiguous names to a group', () => {
    for (const [name, amount] of [
      ['Mismo', 10],
      ['Unidos', 20],
      ['SinGrupo', 30],
    ] as const) {
      assert.ok(
        invoices.some(
          row =>
            row.customerName === name &&
            row.customerId === null &&
            row.consolidatedCustomer === null &&
            row.total === amount
        )
      );
      assert.ok(
        aging.some(
          row =>
            row.customer === name && row.consolidatedCustomer === null && row.totalAmount === amount
        )
      );
    }
    assert.equal(invoices.find(row => row.consolidatedCustomer === 'Grupo A')?.total, 50);
    assert.equal(invoices.find(row => row.consolidatedCustomer === 'Grupo B')?.total, 60);
    assert.equal(invoices.find(row => row.consolidatedCustomer === 'Grupo U')?.total, 40);
    assert.equal(aging.find(row => row.consolidatedCustomer === 'Grupo E')?.totalAmount, 90);
  });
  await t.test('legacy keeps individual rows and unique name enrichment', async () => {
    const legacy = {
      ...context,
      companySettings: { ...context.companySettings, consolidatedCustomer: undefined },
    };
    const rows = (await invoiceReport.execute(filters, legacy)).data;
    assert.equal(
      rows.find(row => row.customerName === 'Mismo' && row.customerId === null)
        ?.consolidatedCustomer,
      null
    );
    assert.equal(
      rows.find(row => row.customerName === 'Único' && row.customerId === null)?.consolidatedCustomer,
      'Grupo U'
    );
    assert.equal(rows.find(row => row.customerId === 'unknown')?.consolidatedCustomer, null);
    assert.equal(rows.find(row => row.customerId === 'a')?.consolidatedCustomer, 'Grupo A');
    const legacyAging = (await agingReport.execute(filters, legacy)).data.filter(
      row => row.customer === 'Único'
    );
    assert.equal(legacyAging.length, 1);
    assert.equal(legacyAging[0].totalAmount, 47);
  });
  await t.test('sales and billing use the same safe group resolution', async () => {
    const sales = (
      await salesReport.execute(
        salesReport.validateFilters({ ...filters, salesCustomerMode: 'consolidated' }),
        context
      )
    ).data;
    const billing = (await billingReport.execute(billingReport.validateFilters(filters), context))
      .data;
    assert.equal(sales.find(row => row.customerName === 'Mismo')?.netSales, 10);
    assert.equal(sales.find(row => row.customerName === 'Grupo A')?.netSales, 50);
    assert.equal(sales.find(row => row.customerName === 'Grupo B')?.netSales, 60);
    assert.equal(billing.find(row => row.customer === 'Mismo')?.totalBilling, 10);
    assert.equal(billing.find(row => row.customer === 'Grupo A')?.totalBilling, 50);
    assert.equal(billing.find(row => row.customer === 'Grupo B')?.totalBilling, 60);
  });

  await t.test('sales labels a three-level family without counting any document again', async () => {
    await collection('Customer').insertMany([
      { Id: 'root', FullName: 'Z root', Sublevel: 0 },
      { Id: 'child', FullName: 'A child', ParentId: 'root', Sublevel: 1 },
      { Id: 'grandchild', FullName: 'B grandchild', ParentId: 'child', Sublevel: 2 },
    ]);
    await collection('Invoice').insertMany([
      { CustomerId: 'root', CustomerName: 'Z root', Subtotal: 100 },
      { CustomerId: 'child', CustomerName: 'A child', Subtotal: 5 },
      { CustomerId: 'grandchild', CustomerName: 'B grandchild', Subtotal: 20 },
    ].map(row => ({ ...row, TxnDate: date, CurrencyName: 'CRC', SalesTaxTotal: 0 })));
    const childDocument = {
      CustomerId: 'child', CustomerName: 'A child', TxnDate: date, CurrencyName: 'CRC', SalesTaxTotal: 0,
    };
    await collection('SalesReceipt').insertOne({ ...childDocument, Subtotal: 30, TotalAmount: 30 });
    await collection('CreditMemo').insertOne({ ...childDocument, Subtotal: 5, TotalAmount: 5 });
    for (const salesCustomerMode of ['customerCurrency', 'consolidated']) {
      const rows = (await salesReport.execute(
        salesReport.validateFilters({ ...filters, salesCustomerMode }), context
      )).data.filter(row => ['Z root', 'A child', 'B grandchild'].includes(row.customerName));
      assert.deepEqual(rows.map(row => [row.customerName, row.customerHierarchy, row.netSales]), [
        ['Z root', 'Cliente principal', 100],
        ['A child', 'Subcliente · Nivel 1', 30],
        ['B grandchild', 'Subcliente · Nivel 2', 20],
      ]);
      assert.equal(rows.reduce((total, row) => total + (row.netSales ?? 0), 0), 150);
    }
    const invoicesByCustomer = (await invoiceReport.execute(filters, context)).data
      .filter(row => ['root', 'child', 'grandchild'].includes(row.customerId ?? ''));
    assert.deepEqual(invoicesByCustomer.map(row => [row.customerId, 'customerHierarchy' in row && row.customerHierarchy]), [
      ['root', 'Cliente principal'], ['child', 'Subcliente · Nivel 1'], ['grandchild', 'Subcliente · Nivel 2'],
    ]);
  });
});

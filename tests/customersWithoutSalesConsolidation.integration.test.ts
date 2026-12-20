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

const { default: strategy } = await import(
  '../reports/strategies/customersWithoutSalesReportStrategy.js'
);

test('customers without sales respect group activity and customer identity', async t => {
  const mongo = await MongoMemoryServer.create();
  const connection = await mongoose
    .createConnection(mongo.getUri(), { dbName: 'no_sales_consolidation' })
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

  const sourceId = 'no_sales_consolidation_source';
  const externalDb = {
    _id: sourceId,
    typeOfOrigin: 'quickbooks_desktop',
    tables: ['Customer', 'Invoice', 'SalesReceipt'].map(name => ({ name, params: [] })),
  } as unknown as IExternalDb;
  const collection = (name: string) =>
    connection.collection(DynamicModelRegistry.getInstance().getCollectionName(name, sourceId));
  await collection('Customer').insertMany(
    [
      { Id: 'a1', FullName: 'Activo Norte', consolidatedCustomer: 'Activo' },
      { Id: 'a2', FullName: 'Activo Sur', consolidatedCustomer: 'Activo' },
      { Id: 'q1', FullName: 'Quieto Norte', consolidatedCustomer: 'Quieto' },
      { Id: 'q2', FullName: 'Quieto Sur', consolidatedCustomer: 'Quieto' },
      { Id: 'n1', FullName: 'Nombre Único', consolidatedCustomer: 'Nombre' },
      { Id: 'n2', FullName: 'Nombre Otro', consolidatedCustomer: 'Nombre' },
      { Id: 'u1', FullName: 'Iguales' },
      { Id: 'u2', FullName: 'Iguales' },
      { Id: 'z1', FullName: 'Sin compras', consolidatedCustomer: 'Cero' },
      { Id: 'z2', FullName: 'Sin compras 2', consolidatedCustomer: 'Cero' },
      { Id: 'd1', FullName: 'Coincidente', consolidatedCustomer: 'Compartido' },
      { Id: 'd2', FullName: 'Coincidente', consolidatedCustomer: 'Compartido' },
    ].map(row => ({ ...row, IsActive: true }))
  );
  const invoice = (
    day: string,
    customerId: string | undefined,
    customerName: string,
    currency: string,
    amount: number
  ) => ({
    TxnDate: new Date(`${day}T00:00:00Z`),
    CustomerId: customerId,
    CustomerName: customerName,
    CurrencyName: currency,
    Subtotal: amount,
    SalesTaxTotal: 0,
  });
  await collection('Invoice').insertMany([
    invoice('2026-01-03', 'a1', 'Activo Norte', 'CRC', 10),
    invoice('2025-11-03', 'q1', 'Quieto Norte', 'CRC', 20),
    invoice('2026-01-04', 'q1', 'Quieto Norte', 'EUR', 100),
    invoice('2026-01-05', 'unrelated', 'Quieto Sur', 'USD', 200),
    invoice('2026-01-06', 'u1', 'Iguales', 'USD', 30),
    invoice('2026-01-06', undefined, 'Iguales', 'USD', 500),
    invoice('2025-11-06', 'u2', 'Iguales', 'CRC', 40),
    invoice('2026-01-07', undefined, 'Nombre Único', 'USD', 50),
    invoice('2026-01-07', undefined, 'Coincidente', 'USD', 50),
  ]);
  await collection('SalesReceipt').insertMany([
    invoice('2025-12-10', 'q2', 'Quieto Sur', 'USD', 60),
  ]);
  const settings = {
    dataSource: 'quickbooks_desktop' as const,
    multiCurrency: true,
    currencies: ['CRC', 'USD'] as ('CRC' | 'USD')[],
    baseCurrency: 'CRC' as const,
    currencyLinks: [],
    enabledItemTypes: [],
    sourceHomeCurrencies: [{ sourceId, currency: 'CRC' as const }],
  };
  const context = {
    companyId: 'company',
    externalDb,
    externalDbs: [externalDb],
    tenantConnection: connection,
  };
  const filters = { startDate: '01-01-2026', endDate: '31-01-2026' };
  const run = async (consolidatedCustomer: boolean | undefined) =>
    (
      await strategy.execute(filters, {
        ...context,
        companySettings: { ...settings, consolidatedCustomer },
      })
    ).data;

  const consolidated = await run(true);
  await t.test('a sale by any branch excludes the complete group', () => {
    assert.ok(!consolidated.some(row => row.consolidatedCustomer === 'Activo'));
    assert.ok(!consolidated.some(row => row.consolidatedCustomer === 'Nombre'));
    assert.ok(!consolidated.some(row => row.consolidatedCustomer === 'Compartido'));
  });
  await t.test('one row uses the latest eligible purchase and its currency', () => {
    const quiet = consolidated.filter(row => row.consolidatedCustomer === 'Quieto');
    assert.equal(quiet.length, 1);
    assert.equal(quiet[0].customerName, 'Quieto');
    assert.equal(quiet[0].alias, null);
    assert.equal(quiet[0].executive, null);
    assert.equal(quiet[0].lastPurchaseDate?.toISOString(), '2025-12-10T00:00:00.000Z');
    assert.equal(quiet[0].lastPurchaseAmount, 60);
    assert.equal(quiet[0].currency, 'USD');
    const zero = consolidated.filter(row => row.consolidatedCustomer === 'Cero');
    assert.equal(zero.length, 1);
    assert.equal(zero[0].lastPurchaseDate, null);
    assert.equal(zero[0].currency, null);
  });
  await t.test('separate customers sharing a name do not share activity', () => {
    const namesakes = consolidated.filter(row => row.customerName === 'Iguales');
    assert.equal(namesakes.length, 1);
    assert.equal(namesakes[0].lastPurchaseAmount, 40);
  });

  for (const setting of [false, undefined]) {
    const individual = await run(setting);
    await t.test(`${String(setting)} retains individual branches and IDs`, () => {
      assert.ok(individual.some(row => row.customerName === 'Activo Sur'));
      assert.ok(!individual.some(row => row.customerName === 'Activo Norte'));
      assert.ok(
        individual.some(row => row.customerName === 'Quieto Norte' && row.lastPurchaseAmount === 20)
      );
      assert.ok(
        individual.some(row => row.customerName === 'Quieto Sur' && row.lastPurchaseAmount === 60)
      );
      assert.equal(individual.filter(row => row.customerName === 'Iguales').length, 1);
      assert.equal(individual.find(row => row.customerName === 'Iguales')?.lastPurchaseAmount, 40);
      assert.equal(
        individual.find(row => row.customerName === 'Quieto Norte')?.consolidatedCustomer,
        setting === false ? null : 'Quieto'
      );
      assert.equal(individual.filter(row => row.customerName === 'Coincidente').length, 2);
    });
  }

  const linked = await strategy.execute(filters, {
    ...context,
    companySettings: {
      ...settings,
      consolidatedCustomer: true,
      currencies: ['CRC'],
      currencyLinks: [{ from: 'USD', to: 'CRC' }],
    },
  });
  await t.test('latest purchase uses the interpreted company currency', () => {
    const quiet = linked.data.find(row => row.consolidatedCustomer === 'Quieto');
    assert.equal(quiet?.lastPurchaseAmount, 60);
    assert.equal(quiet?.currency, 'CRC');
  });
});

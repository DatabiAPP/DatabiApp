import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  formatBaseCurrencyAmountLabel,
  itemTypes,
  quickBooksDesktopBaseCurrencySalesTables,
} from '@ikxvxn/databi-sharedtypes';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';

const { Company } = await import('../models/companyModel.js');
const ExternalDb = (await import('../models/externalDbModel.js')).default;
const CompanyAdvancedSettingsModel = (await import('../models/companyAdvancedSettingsModel.js')).default;
const { getTableData, getTableSchema, getTableFullSchema } = await import('../services/tableDataService.js');
const { createVirtualParam } = await import('../services/virtualParamService.js');
const { getSelectableRequiredParameterNames } = await import('../utils/requiredParameterUtils.js');
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const DynamicModelRegistry = (await import('../utils/dynamicModelRegistry.js')).default;
const { MultiDbManager } = await import('../utils/multiDbManager.js');

const salesTables = quickBooksDesktopBaseCurrencySalesTables.map(name => ({
  name,
  initiallySynced: true,
  params: [
    { name: 'Id', type: 'string', isKey: true },
    ...(name.endsWith('LineItem')
      ? [{ name: 'Amount', type: 'number' }]
      : [
          { name: 'Subtotal', type: 'number' },
          { name: 'SalesTaxTotal', type: 'number' },
          { name: 'TotalAmount', type: 'number' },
          { name: 'CurrencyName', type: 'string' },
          { name: 'ExchangeRate', type: 'number' },
        ]),
  ],
}));

test('Stage 1 sales tables compute read-only amountInBaseCurrency safely across currencies and sources', async t => {
  const mongo = await MongoMemoryServer.create();
  const tenantDbName = 'tenant_base_currency_stage1';
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'base_currency_stage1_central' });

  try {
    const company = await Company.create({ name: 'Multicurrency Co', dataDbName: tenantDbName });
    const sourceA = await new ExternalDb({
      name: 'QB A',
      companyId: company._id,
      typeOfOrigin: 'quickbooks_desktop',
      endpointUrl: 'https://qb-a.example.invalid',
      tables: salesTables,
    }).save();
    const sourceB = await new ExternalDb({
      name: 'QB B',
      companyId: company._id,
      typeOfOrigin: 'quickbooks_desktop',
      endpointUrl: 'https://qb-b.example.invalid',
      tables: salesTables,
    }).save();
    const orphanSource = await new ExternalDb({
      name: 'QB Lines Only',
      companyId: company._id,
      typeOfOrigin: 'quickbooks_desktop',
      endpointUrl: 'https://qb-lines.example.invalid',
      tables: [{ name: 'InvoiceLineItem', initiallySynced: true, params: [{ name: 'Id', type: 'string', isKey: true }, { name: 'Amount', type: 'number' }] }],
    }).save();

    const sourceAId = String(sourceA._id);
    const sourceBId = String(sourceB._id);
    const orphanSourceId = String(orphanSource._id);
    const tenant = await getTenantConnection(tenantDbName).asPromise();
    const registry = DynamicModelRegistry.getInstance();
    const coll = (table: string, dbId = sourceAId) =>
      tenant.db!.collection(registry.getCollectionName(table, dbId));

    await CompanyAdvancedSettingsModel.create({
      companyId: company._id,
      settings: {
        dataSource: 'quickbooks_desktop',
        multiCurrency: true,
        currencies: ['CRC', 'USD', 'EUR'],
        baseCurrency: 'CRC',
        currencyLinks: [],
        consolidatedCustomer: false,
        enabledItemTypes: [...itemTypes],
        sourceHomeCurrencies: [
          { sourceId: sourceAId, currency: 'CRC' },
          { sourceId: sourceBId, currency: 'USD' },
          { sourceId: orphanSourceId, currency: 'CRC' },
        ],
      },
    });

    await coll('Invoice').insertMany([
      { Id: 'INV-1', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 500 },
      { Id: 'INV-2', CurrencyName: 'CRC', Subtotal: 2000, SalesTaxTotal: 260 },
      { Id: 'INV-3', CurrencyName: 'USD', Subtotal: 50, SalesTaxTotal: 0 }, // missing rate
      { Id: 'INV-4', CurrencyName: 'USD', Subtotal: 50, SalesTaxTotal: 0, ExchangeRate: 0 }, // invalid rate
      { Id: 'INV-5', CurrencyName: 'USD', Subtotal: 50, SalesTaxTotal: 0, ExchangeRate: -10 }, // invalid negative rate
      { Id: 'INV-6', CurrencyName: 'USD', Subtotal: 50, SalesTaxTotal: 0, ExchangeRate: 'bad' }, // non-numeric rate
      { Id: 'INV-7', CurrencyName: 'XYZ', Subtotal: 50, SalesTaxTotal: 0, ExchangeRate: 10 }, // unknown currency
      { Id: 'INV-8', CurrencyName: 'USD', Subtotal: 0, SalesTaxTotal: 0 }, // known zero without rate
    ]);
    await coll('InvoiceLineItem').insertMany([
      { Id: 'IL-1', InvoiceId: 'INV-1', Amount: 100 },
      { Id: 'IL-2', InvoiceId: 'INV-1', Amount: -10 },
      { Id: 'IL-3', InvoiceId: 'INV-2', Amount: 2000 },
      { Id: 'IL-4', InvoiceId: 'INV-3', Amount: 50 },
      { Id: 'IL-5', InvoiceId: 'INV-4', Amount: 50 },
      { Id: 'IL-6', InvoiceId: 'INV-5', Amount: 50 },
      { Id: 'IL-7', InvoiceId: 'INV-6', Amount: 50 },
      { Id: 'IL-8', InvoiceId: 'INV-7', Amount: 50 },
      { Id: 'IL-9', InvoiceId: 'INV-8', Amount: 0 },
      { Id: 'IL-ORPHAN', InvoiceId: 'MISSING', Amount: 99 },
      { Id: 'IL-NO-FK', Amount: 42 },
    ]);
    // Same Invoice.Id in sourceB with different rate and mismatched sourceHomeCurrency (USD vs company base CRC)
    await coll('Invoice', sourceBId).insertOne({
      Id: 'INV-1', CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 0, ExchangeRate: 999,
    });
    await coll('InvoiceLineItem', sourceBId).insertOne({
      Id: 'IL-B1', InvoiceId: 'INV-1', Amount: 100,
    });
    await coll('InvoiceLineItem', orphanSourceId).insertOne({
      Id: 'IL-ONLY', InvoiceId: 'INV-1', Amount: 10,
    });

    await coll('CreditMemo').insertOne({
      Id: 'CM-1', CurrencyName: 'USD', Subtotal: 20, SalesTaxTotal: 2.6, ExchangeRate: 510,
    });
    await coll('CreditMemoLineItem').insertOne({
      Id: 'CML-1', CreditMemoId: 'CM-1', Amount: 20,
    });

    await coll('SalesReceipt').insertMany([
      {
        Id: 'SR-1',
        CurrencyName: 'USD',
        Subtotal: 100,
        SalesTaxTotal: 13,
        TotalAmount: 113,
        TotalAmountInHomeCurrency: 56505.25,
        ExchangeRate: 500,
      },
      {
        Id: 'SR-2',
        CurrencyName: 'USD',
        TotalAmount: 40,
        ExchangeRate: 505,
      },
    ]);
    await coll('SalesReceiptLineItem').insertMany([
      { Id: 'SRL-1', SalesReceiptId: 'SR-1', Amount: 100 },
      { Id: 'SRL-2', SalesReceiptId: 'SR-1', Amount: 13 },
      { Id: 'SRL-3', SalesReceiptId: 'SR-2', Amount: 40 },
    ]);

    const valueMap = (rows: Record<string, unknown>[]) =>
      Object.fromEntries(rows.map(row => [String(row.Id), row[AMOUNT_IN_BASE_CURRENCY_FIELD]]));

    await t.test('exposes read-only schema field with base currency and rejects VirtualParam / required param usage', async () => {
      for (const tableName of quickBooksDesktopBaseCurrencySalesTables) {
        const schema = await getTableSchema(sourceAId, tableName);
        const field = schema.params?.find(param => param.name === AMOUNT_IN_BASE_CURRENCY_FIELD);
        assert.ok(field, tableName);
        assert.equal(field.alias, formatBaseCurrencyAmountLabel('CRC'));
        assert.equal(field.type, 'number');
        assert.equal(field.populationMethod, undefined);

        const full = await getTableFullSchema(sourceAId, tableName);
        assert.ok(full.visible.some(param => param.name === AMOUNT_IN_BASE_CURRENCY_FIELD), tableName);
        assert.equal(getSelectableRequiredParameterNames(tableName).includes(AMOUNT_IN_BASE_CURRENCY_FIELD), false);
      }

      await assert.rejects(
        createVirtualParam({
          externalDbId: sourceAId,
          tableName: 'Invoice',
          name: AMOUNT_IN_BASE_CURRENCY_FIELD,
          parameterType: 'numeric_continuous',
          populationMethod: 'manual',
        }),
        (error: { status?: number }) => error.status === 400
      );
    });

    await t.test('converts all 6 sales tables in multicurrency with consolidatedCustomer false and preserves raw docs', async () => {
      const invoices = await getTableData({ externalDbId: sourceAId, tableName: 'Invoice', limit: 50 });
      assert.deepEqual(valueMap(invoices.data), {
        'INV-1': 56500,
        'INV-2': 2260,
        'INV-3': null,
        'INV-4': null,
        'INV-5': null,
        'INV-6': null,
        'INV-7': null,
        'INV-8': 0,
      });

      const invoiceLines = await getTableData({ externalDbId: sourceAId, tableName: 'InvoiceLineItem', limit: 50 });
      assert.deepEqual(valueMap(invoiceLines.data), {
        'IL-1': 50000,
        'IL-2': -5000,
        'IL-3': 2000,
        'IL-4': null,
        'IL-5': null,
        'IL-6': null,
        'IL-7': null,
        'IL-8': null,
        'IL-9': 0,
        'IL-ORPHAN': null,
        'IL-NO-FK': null,
      });
      // Field stays top-level (not in virtualParams) and raw Mongo doc is untouched
      assert.equal(AMOUNT_IN_BASE_CURRENCY_FIELD in ((invoiceLines.data[0].virtualParams as Record<string, unknown>) ?? {}), false);
      const rawLine = await coll('InvoiceLineItem').findOne({ Id: 'IL-1' });
      assert.equal(rawLine?.Amount, 100);
      assert.equal(AMOUNT_IN_BASE_CURRENCY_FIELD in (rawLine ?? {}), false);

      const creditMemos = await getTableData({ externalDbId: sourceAId, tableName: 'CreditMemo', limit: 50 });
      assert.deepEqual(valueMap(creditMemos.data), { 'CM-1': 11526 });
      const creditMemoLines = await getTableData({ externalDbId: sourceAId, tableName: 'CreditMemoLineItem', limit: 50 });
      assert.deepEqual(valueMap(creditMemoLines.data), { 'CML-1': 10200 });

      // SalesReceipt summary prefers TotalAmountInHomeCurrency (56505.25), falls back to ExchangeRate (20200);
      // SalesReceiptLineItem always uses parent ExchangeRate (50000 + 6500 = 56500, NOT prorated 56505.25).
      const receipts = await getTableData({ externalDbId: sourceAId, tableName: 'SalesReceipt', limit: 50 });
      assert.deepEqual(valueMap(receipts.data), { 'SR-1': 56505.25, 'SR-2': 20200 });
      const receiptLines = await getTableData({ externalDbId: sourceAId, tableName: 'SalesReceiptLineItem', limit: 50 });
      assert.deepEqual(valueMap(receiptLines.data), { 'SRL-1': 50000, 'SRL-2': 6500, 'SRL-3': 20200 });
    });

    await t.test('isolates sources and blocks conversion when summary table is missing', async () => {
      const sourceBLines = await getTableData({ externalDbId: sourceBId, tableName: 'InvoiceLineItem', limit: 50 });
      // sourceB has sourceHomeCurrency=USD while company baseCurrency=CRC -> USD doc equals null (unsupported)
      assert.deepEqual(valueMap(sourceBLines.data), { 'IL-B1': null });
      // sourceA INV-1 is untouched
      const sourceALine = await getTableData({ externalDbId: sourceAId, tableName: 'InvoiceLineItem', filters: { Id: 'IL-1' } });
      assert.equal(sourceALine.data[0][AMOUNT_IN_BASE_CURRENCY_FIELD], 50000);

      const missingParentTable = await getTableData({ externalDbId: orphanSourceId, tableName: 'InvoiceLineItem', limit: 50 });
      assert.deepEqual(valueMap(missingParentTable.data), { 'IL-ONLY': null });
    });

    await t.test('applies conversion with consolidatedCustomer true and enforces single-currency filtering without deleting docs', async () => {
      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: company._id },
        { $set: { 'settings.consolidatedCustomer': true } }
      );
      const consolidatedLines = await getTableData({
        externalDbId: sourceAId, tableName: 'InvoiceLineItem', filters: { Id: 'IL-1' },
      });
      assert.equal(consolidatedLines.data[0][AMOUNT_IN_BASE_CURRENCY_FIELD], 50000);

      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: company._id },
        { $set: { 'settings.multiCurrency': false } }
      );
      const singleCurrencyLines = await getTableData({ externalDbId: sourceAId, tableName: 'InvoiceLineItem', limit: 50 });
      assert.deepEqual(singleCurrencyLines.data.map(row => row.Id), ['IL-3']);
      assert.equal(singleCurrencyLines.pagination.totalItems, 1);
      // Excluded rows remain stored
      assert.equal(await coll('InvoiceLineItem').countDocuments({}), 11);

      // Restore multiCurrency: true for remaining subtests
      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: company._id },
        { $set: { 'settings.multiCurrency': true } }
      );
    });

    await t.test('defers lookup after pagination when unfiltered and evaluates before match/sort when requested', async caseT => {
      const model = registry.getDynamicModel(
        tenant,
        registry.getCollectionName('InvoiceLineItem', sourceAId)
      );
      const aggregate = caseT.mock.method(model, 'aggregate');

      await getTableData({ externalDbId: sourceAId, tableName: 'InvoiceLineItem', page: 1, limit: 2 });
      const deferredPipeline = aggregate.mock.calls
        .map(call => call.arguments[0])
        .find(pipeline => pipeline.some(stage => '$limit' in stage));
      assert.ok(deferredPipeline);
      assert.ok(
        deferredPipeline.findIndex(stage => '$lookup' in stage) >
          deferredPipeline.findIndex(stage => '$limit' in stage)
      );

      aggregate.mock.resetCalls();
      const sorted = await getTableData({
        externalDbId: sourceAId,
        tableName: 'InvoiceLineItem',
        sortBy: AMOUNT_IN_BASE_CURRENCY_FIELD,
        sortOrder: 'desc',
        limit: 2,
      });
      assert.equal(sorted.data[0].Id, 'IL-1');
      assert.equal(sorted.data[0][AMOUNT_IN_BASE_CURRENCY_FIELD], 50000);
      const sortedPipeline = aggregate.mock.calls
        .map(call => call.arguments[0])
        .find(pipeline => pipeline.some(stage => '$limit' in stage));
      assert.ok(sortedPipeline);
      assert.ok(
        sortedPipeline.findIndex(stage => '$lookup' in stage) <
          sortedPipeline.findIndex(stage => '$sort' in stage)
      );
    });

    await t.test('blocks linked non-base currencies from multiplying by ExchangeRate', async () => {
      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: company._id },
        {
          $set: {
            'settings.baseCurrency': 'EUR',
            'settings.currencyLinks': [{ from: 'USD', to: 'CRC' }],
            'settings.sourceHomeCurrencies': [{ sourceId: sourceAId, currency: 'EUR' }],
          },
        }
      );
      const linked = await getTableData({
        externalDbId: sourceAId, tableName: 'Invoice', filters: { Id: 'INV-1' },
      });
      assert.equal(linked.data[0][AMOUNT_IN_BASE_CURRENCY_FIELD], null);
    });

    await t.test('hydrates amountInBaseCurrency when item-type filtering uses $facet', async () => {
      await coll('Items').insertOne({ Id: 'ITEM-INV', Name: 'Widget', ItemType: 'inventory' });
      await coll('InvoiceLineItem').insertOne({ Id: 'IL-ITEM', InvoiceId: 'INV-1', ItemId: 'ITEM-INV', Amount: 25 });
      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: company._id },
        {
          $set: {
            'settings.baseCurrency': 'CRC',
            'settings.currencyLinks': [],
            'settings.enabledItemTypes': ['inventory'],
            'settings.sourceHomeCurrencies': [{ sourceId: sourceAId, currency: 'CRC' }],
          },
        }
      );
      const faceted = await getTableData({
        externalDbId: sourceAId,
        tableName: 'InvoiceLineItem',
        filters: { Id: 'IL-ITEM' },
      });
      assert.equal(faceted.pagination.totalItems, 1);
      assert.equal(faceted.data[0][AMOUNT_IN_BASE_CURRENCY_FIELD], 12500);
    });
  } finally {
    await MultiDbManager.getInstance().closeConnection(tenantDbName);
    await mongoose.disconnect();
    await mongo.stop();
    if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousTenantUri;
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';

test('configured item types constrain Mongo reads, while legacy reads remain unchanged', async () => {
  const dbPath = resolve(`.item-filter-test-${process.pid}`);
  await mkdir(dbPath);
  let mongo: MongoMemoryServer | undefined;
  try {
    mongo = await MongoMemoryServer.create({ instance: { dbPath, launchTimeout: 60000 } });
    await mongoose.connect(mongo.getUri(), { dbName: 'item_filter_test' });
    const collection = mongoose.connection.db!.collection('items');
    await collection.insertMany([
      { Id: 'stock', ItemType: 'inventory' },
      { Id: 'service', ItemType: 'service' },
      { Id: 'unknown' },
    ]);

    const service = await import('../services/tableDataService.js');
    const buildFilter = (service as Record<string, unknown>).buildEnabledItemTypeFilter as
      | ((value: { configured: boolean; settings: { enabledItemTypes: string[] } }) => object)
      | undefined;
    const readIds = async (configured: boolean) => (
      await collection.find(buildFilter?.({
        configured,
        settings: { enabledItemTypes: ['inventory'] },
      }) ?? {}).sort({ Id: 1 }).toArray()
    ).map(row => row.Id);

    assert.deepEqual(await readIds(false), ['service', 'stock', 'unknown']);
    assert.deepEqual(await readIds(true), ['stock']);
  } finally {
    await mongoose.disconnect();
    await mongo?.stop();
    await rm(dbPath, { recursive: true, force: true });
  }
});

test('item listings, counts, suggestions, detail and reports honor the owning company', async t => {
  const dbPath = resolve(`.item-filter-integration-${process.pid}`);
  await mkdir(dbPath);
  let mongo: MongoMemoryServer | undefined;
  const previousUri = process.env.TENANT_CLUSTER_URI;
  try {
    mongo = await MongoMemoryServer.create({ instance: { dbPath, launchTimeout: 60000 } });
    process.env.TENANT_CLUSTER_URI = mongo.getUri();
    await mongoose.connect(mongo.getUri(), { dbName: 'item_filter_central' });
    const { Company } = await import('../models/companyModel.js');
    const { default: ExternalDb } = await import('../models/externalDbModel.js');
    const { default: Settings } = await import('../models/companyAdvancedSettingsModel.js');
    const { AuthorizationAssignment } = await import('../models/authorizationModels.js');
    const { getEffectiveCompanyAdvancedSettings } = await import('../services/companyAdvancedSettingsService.js');
    const { executeReport } = await import('../services/reportService.js');
    const { default: VirtualParam } = await import('../models/virtualParamModel.js');
    const { getTenantConnection } = await import('../utils/tenantConnection.js');
    const { default: Registry } = await import('../utils/dynamicModelRegistry.js');
    const { getTableData, getDataRecordReadTarget, getParamSuggestions } = await import('../services/tableDataService.js');
    const { default: itemList } = await import('../reports/strategies/itemListReportStrategy.js');
    const { default: itemCosts } = await import('../reports/strategies/itemCostsReportStrategy.js');
    const { default: itemsWithoutSales } = await import('../reports/strategies/itemsWithoutSalesReportStrategy.js');
    const { generateParameterTemplate, countMissingParamValues, updateRowParamValues } = await import('../services/virtualParamService.js');
    const ExcelJS = (await import('exceljs')).default;
    const company = await Company.create({ name: 'Items', dataDbName: 'item_filter_tenant' });
    const source = await ExternalDb.create({
      name: 'QB', companyId: company._id, typeOfOrigin: 'quickbooks_desktop',
      endpointUrl: 'https://example.invalid',
      tables: [
        { name: 'Items', params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'Name', type: 'string' },
          { name: 'ItemType', type: 'string' },
        ] },
        { name: 'Invoice', params: [{ name: 'Id', type: 'string', isKey: true }] },
        { name: 'InvoiceLineItem', params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'ItemName', type: 'string' },
        ] },
      ],
    });
    const sourceId = String(source._id);
    const tenant = await getTenantConnection('item_filter_tenant').asPromise();
    const collection = tenant.db!.collection(Registry.getInstance().getCollectionName('Items', sourceId));
    await collection.insertMany([
      { Id: '1', Name: 'Stock', ItemType: 'inventory', tag: 'visible', IsActive: true, QuantityOnHand: 2, PurchaseCost: 3,
        SalesPrice: 100, clientMargin: 20, VATRate: 13 },
      { Id: '2', Name: 'Servicio', ItemType: 'service', tag: 'hidden', IsActive: true, QuantityOnHand: 2, PurchaseCost: 4 },
    ]);
    const tenantCollection = (name: string) => tenant.db!.collection(Registry.getInstance().getCollectionName(name, sourceId));
    await tenantCollection('Invoice').insertOne({ Id: 'invoice', TxnDate: new Date('2026-01-15T00:00:00Z') });
    await tenantCollection('InvoiceLineItem').insertMany([
      { Id: 'line', InvoiceId: 'invoice', ItemId: '2', ItemName: 'Stock', Quantity: 1, tag: 'hidden line' },
      { Id: 'line-visible', InvoiceId: 'invoice', ItemId: '1', ItemName: 'Stock', Quantity: 1, tag: 'visible line' },
      { Id: 'line-unknown', InvoiceId: 'invoice', ItemId: 'missing', Quantity: 1, tag: 'unknown line' },
    ]);
    await VirtualParam.create({
      externalDbId: sourceId, tableName: 'Items', name: 'tag',
      parameterType: 'text', populationMethod: 'manual',
    });
    await VirtualParam.create({
      externalDbId: sourceId, tableName: 'InvoiceLineItem', name: 'tag',
      parameterType: 'text', populationMethod: 'manual',
    });
    const query = { externalDbId: sourceId, tableName: 'Items', limit: 1, sortBy: 'Id' };
    const initialPage = await getTableData(query);
    assert.equal(initialPage.pagination.totalItems, 2);
    const userId = new mongoose.Types.ObjectId();
    await AuthorizationAssignment.create({ userId, companyId: company._id, roleKey: 'member' });
    const legacyReport = await executeReport('item-list', sourceId, String(userId), {});
    assert.deepEqual(legacyReport.data.map(row => (row as { Id: string }).Id), ['2', '1']);
    const reportItem = legacyReport.data.find(row => (row as { Id: string }).Id === '1') as { suggestedPrice: number };
    assert.equal(reportItem.suggestedPrice.toFixed(2), '135.60');
    assert.equal(
      (initialPage.data[0].virtualParams as Record<string, unknown>).publicPrice,
      reportItem.suggestedPrice,
    );
    const storedSettings = await Settings.create({ companyId: company._id, settings: { enabledItemTypes: [
      'inventory', 'inventory_assembly', 'non_inventory', 'service', 'other_charge', 'group',
    ] } });
    assert.equal((await getTableData({ externalDbId: sourceId, tableName: 'InvoiceLineItem' })).pagination.totalItems, 3);
    await tenantCollection('InvoiceLineItem').deleteOne({ Id: 'line-unknown' });
    await Settings.updateOne({ _id: storedSettings._id }, { $set: { 'settings.enabledItemTypes': ['inventory'] } });
    const page = await getTableData(query);
    assert.equal(page.pagination.totalItems, 1);
    assert.deepEqual(page.data.map(row => row.Id), ['1']);
    assert.deepEqual(await getParamSuggestions(sourceId, 'Items', 'tag'), ['visible']);
    await assert.rejects(getDataRecordReadTarget(sourceId, 'Items', '2'), (error: { status?: number }) => error.status === 404);
    await assert.rejects(updateRowParamValues(sourceId, 'Items', '2', { tag: 'changed' }), (error: { status?: number }) => error.status === 404);
    assert.equal((await getTableData({ ...query, filters: { ItemType: 'service' } })).pagination.totalItems, 0);
    const context = {
      companyId: String(company._id), externalDb: source.toObject() as never,
      externalDbs: [source.toObject() as never], tenantConnection: tenant,
      companySettings: (await getEffectiveCompanyAdvancedSettings(String(company._id))).settings,
    };
    const legacySource = { ...source.toObject(), companyId: undefined };
    const legacyContext = { ...context, companySettings: undefined, externalDb: legacySource as never };
    assert.deepEqual((await itemList.execute({}, legacyContext)).data.map(row => row.Id), ['2', '1']);
    assert.deepEqual((await itemCosts.execute({}, legacyContext)).data.map(row => row.code), ['Servicio', 'Stock']);
    assert.deepEqual((await itemsWithoutSales.execute({ startDate: '01-01-2026', endDate: '31-01-2026' }, legacyContext)).data, []);
    const result = await itemList.execute({}, context);
    assert.deepEqual(result.data.map(row => row.Id), ['1']);
    assert.deepEqual((await itemCosts.execute({}, context)).data.map(row => row.code), ['Stock']);
    const settingsQuery = t.mock.method(Settings, 'findOne');
    const executed = await executeReport('item-list', sourceId, String(userId), {});
    assert.deepEqual(executed.data.map(row => (row as { Id: string }).Id), ['1']);
    assert.equal(settingsQuery.mock.callCount(), 1);
    settingsQuery.mock.restore();
    const noSales = await itemsWithoutSales.execute({ startDate: '01-01-2026', endDate: '31-01-2026' }, context);
    assert.deepEqual(noSales.data.map(row => row.code), []);
    await tenantCollection('InvoiceLineItem').insertOne({
      Id: 'line-extra', InvoiceId: 'invoice', ItemId: '1', ItemName: 'Stock', Quantity: 2,
    });
    const later = await itemsWithoutSales.execute({ startDate: '01-02-2026', endDate: '28-02-2026' }, context);
    assert.equal(later.data[0]?.lastSaleQuantity, 3);
    await tenantCollection('InvoiceLineItem').deleteOne({ Id: 'line-extra' });
    assert.equal(await countMissingParamValues(sourceId, 'Items', 'missing'), 1);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await generateParameterTemplate(sourceId, 'Items', 'tag', 'text'));
    const sheet = workbook.worksheets[0];
    assert.equal(sheet.rowCount, 2);
    const linePage = await getTableData({ externalDbId: sourceId, tableName: 'InvoiceLineItem', limit: 1 });
    assert.equal(linePage.pagination.totalItems, 1);
    await assert.rejects(getDataRecordReadTarget(sourceId, 'InvoiceLineItem', 'line'), (error: { status?: number }) => error.status === 404);
    assert.deepEqual(await getParamSuggestions(sourceId, 'InvoiceLineItem', 'tag'), ['visible line']);
    assert.equal(await countMissingParamValues(sourceId, 'InvoiceLineItem', 'missing'), 1);
    const lineWorkbook = new ExcelJS.Workbook();
    await lineWorkbook.xlsx.load(await generateParameterTemplate(sourceId, 'InvoiceLineItem', 'tag', 'text'));
    assert.equal(lineWorkbook.worksheets[0].rowCount, 2);
    await assert.rejects(updateRowParamValues(sourceId, 'InvoiceLineItem', 'line', { tag: 'changed' }), (error: { status?: number }) => error.status === 404);
    await t.test('shares item resolution across page and global incomplete count', async caseT => {
      const { default: CompanyRequiredParameter } = await import('../models/companyRequiredParameterModel.js');
      const { defaultTablesByExternalDb, TypeOfOriginEnum } = await import('@ikxvxn/databi-sharedtypes');
      const lineDefinition = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop]
        .find(table => table.table === 'InvoiceLineItem')!;
      const originalParams = lineDefinition.defaultParams;
      Object.assign(lineDefinition, { defaultParams: [
        ...(originalParams ?? []), { name: 'tag', parameterType: 'text', populationMethod: 'manual' },
      ] });
      await CompanyRequiredParameter.create({
        companyId: company._id, provider: 'quickbooks_desktop', tableName: 'InvoiceLineItem',
        parameterNames: ['tag'], updatedAt: new Date(), updatedBy: new mongoose.Types.ObjectId(),
      });
      await tenantCollection('InvoiceLineItem').insertMany([
        { Id: 'incomplete-visible', ItemId: '1' },
        { Id: 'incomplete-disabled', ItemId: '2' },
        { Id: 'unrelated-missing', ItemId: 'missing', tag: 'complete' },
      ]);
      const model = Registry.getInstance().getDynamicModel(
        tenant, Registry.getInstance().getCollectionName('InvoiceLineItem', sourceId)
      );
      const aggregate = model.aggregate.bind(model);
      let actualPipeline: mongoose.PipelineStage[] = [];
      caseT.mock.method(model, 'aggregate', ((pipeline: mongoose.PipelineStage[]) => {
        actualPipeline = pipeline;
        return aggregate(pipeline);
      }) as typeof model.aggregate);
      try {
        const result = await getTableData({
          externalDbId: sourceId, tableName: 'InvoiceLineItem', filters: { Id: 'line-visible' },
        });
        assert.deepEqual(result.data.map(row => row.Id), ['line-visible']);
        assert.equal(result.pagination.totalItems, 1);
        assert.equal(result.requiredParameterStatus?.incompleteRowCount, 1);
        const facetIndex = actualPipeline.findIndex(stage => '$facet' in stage);
        assert.equal(facetIndex > 0, true);
        assert.equal(actualPipeline.slice(0, facetIndex).filter(stage => '$lookup' in stage).length, 1);
        const facetStage = actualPipeline[facetIndex];
        assert.ok('$facet' in facetStage);
        assert.equal(Object.values(facetStage.$facet).flat().filter(stage => '$lookup' in stage).length, 0);
        const calculatedItem = await VirtualParam.create({
          externalDbId: sourceId, tableName: 'InvoiceLineItem', name: 'ItemId',
          parameterType: 'numeric_continuous', populationMethod: 'logical_rule', expression: '1',
        });
        await collection.insertOne({ Id: 1, ItemType: 'service' });
        try {
          const calculated = await getTableData({
            externalDbId: sourceId, tableName: 'InvoiceLineItem', filters: { Id: 'line-visible' },
          });
          assert.equal(calculated.pagination.totalItems, 0);
          assert.equal(calculated.requiredParameterStatus?.incompleteRowCount, 1);
        } finally {
          await VirtualParam.deleteOne({ _id: calculatedItem._id });
          await collection.deleteOne({ Id: 1 });
        }
        await tenantCollection('InvoiceLineItem').updateOne({ Id: 'unrelated-missing' }, { $unset: { tag: '' } });
        await assert.rejects(getTableData({
          externalDbId: sourceId, tableName: 'InvoiceLineItem', filters: { Id: 'line-visible' },
        }), (error: { status?: number }) => error.status === 422);
      } finally {
        Object.assign(lineDefinition, { defaultParams: originalParams });
        await CompanyRequiredParameter.deleteOne({ companyId: company._id, tableName: 'InvoiceLineItem' });
        await tenantCollection('InvoiceLineItem').deleteMany({
          Id: { $in: ['incomplete-visible', 'incomplete-disabled', 'unrelated-missing'] },
        });
      }
    });
    await t.test('reads page and count consistently when an item disappears concurrently', async caseT => {
      const lineModel = Registry.getInstance().getDynamicModel(
        tenant, Registry.getInstance().getCollectionName('InvoiceLineItem', sourceId)
      );
      const aggregate = lineModel.aggregate.bind(lineModel);
      let release!: () => void;
      const firstFinished = new Promise<void>(resolve => { release = resolve; });
      let call = 0;
      caseT.mock.method(lineModel, 'aggregate', ((pipeline: mongoose.PipelineStage[]) => {
        const operation = aggregate(pipeline);
        const exec = operation.exec.bind(operation);
        const index = call++;
        operation.exec = async () => {
          if (index > 0) {
            await firstFinished;
            return exec();
          }
          try {
            const rows = await exec();
            await collection.deleteOne({ Id: '1' });
            return rows;
          } finally {
            release();
          }
        };
        return operation;
      }) as typeof lineModel.aggregate);
      try {
        const selected = await getTableData({
          externalDbId: sourceId, tableName: 'InvoiceLineItem', filters: { Id: 'line-visible' },
        });
        assert.deepEqual(selected.data.map(row => row.Id), ['line-visible']);
        assert.equal(selected.pagination.totalItems, 1);
      } finally {
        await collection.updateOne({ Id: '1' }, { $set: {
          Name: 'Stock', ItemType: 'inventory', tag: 'visible', IsActive: true,
          QuantityOnHand: 2, PurchaseCost: 3,
        } }, { upsert: true });
      }
    });
    await tenantCollection('Invoice').insertOne({ Id: 'future', TxnDate: new Date('2027-01-15T00:00:00Z') });
    await tenantCollection('InvoiceLineItem').insertOne({
      Id: 'future-line', InvoiceId: 'future', ItemId: 'missing', tag: 'future',
    });
    await t.test('ignores unresolved references outside the requested filter or report period', async () => {
      const selected = await getTableData({
        externalDbId: sourceId, tableName: 'InvoiceLineItem', filters: { Id: 'line-visible' },
      });
      assert.deepEqual(selected.data.map(row => row.Id), ['line-visible']);
      assert.equal(selected.pagination.totalItems, 1);
      assert.equal((await getDataRecordReadTarget(sourceId, 'InvoiceLineItem', 'line-visible')).entity.id, 'line-visible');
      assert.deepEqual(await getParamSuggestions(sourceId, 'InvoiceLineItem', 'tag', 'visible'), ['visible line']);
      assert.deepEqual((await itemsWithoutSales.execute({ startDate: '01-01-2026', endDate: '31-01-2026' }, context)).data, []);
    });
    await tenantCollection('InvoiceLineItem').deleteOne({ Id: 'future-line' });
    await tenantCollection('Invoice').deleteOne({ Id: 'future' });
    await tenantCollection('InvoiceLineItem').deleteOne({ Id: 'line-visible' });
    await tenantCollection('InvoiceLineItem').insertOne({
      Id: 'line-unknown', InvoiceId: 'invoice', ItemId: 'missing', ItemName: 'Stock', Quantity: 1,
    });
    const unresolvedError = (error: { status?: number; message?: string }) =>
      error.status === 422 && /sincroniz|corri/i.test(error.message ?? '');
    await t.test('rejects a listing with an unresolved reference', async () => {
      await assert.rejects(getTableData({ externalDbId: sourceId, tableName: 'InvoiceLineItem' }), unresolvedError);
    });
    await t.test('rejects a calculation with an unresolved reference', async () => {
      await assert.rejects(
        itemsWithoutSales.execute({ startDate: '01-01-2026', endDate: '31-01-2026' }, context),
        unresolvedError
      );
    });
    await t.test('rejects other read paths without modifying historical data', async () => {
      const missing = (error: { status?: number; code?: string }) =>
        error.status === 422 && error.code === 'ITEM_REFERENCE_UNRESOLVED';
      await assert.rejects(getParamSuggestions(sourceId, 'InvoiceLineItem', 'tag'), missing);
      await assert.rejects(getDataRecordReadTarget(sourceId, 'InvoiceLineItem', 'line-unknown'), missing);
      await assert.rejects(countMissingParamValues(sourceId, 'InvoiceLineItem', 'tag'), missing);
      await assert.rejects(generateParameterTemplate(sourceId, 'InvoiceLineItem', 'tag', 'text'), missing);
      assert.equal(await tenantCollection('InvoiceLineItem').countDocuments({ Id: 'line-unknown' }), 1);
    });
    await tenantCollection('InvoiceLineItem').deleteOne({ Id: 'line-unknown' });
    for (const [label, itemType] of [['missing', undefined], ['unknown', 'not_a_type']] as const) {
      await t.test(`rejects a referenced item with ${label} type`, async () => {
        await collection.insertOne({ Id: `bad-${label}`, Name: `Bad ${label}`, ...(itemType && { ItemType: itemType }) });
        await tenantCollection('InvoiceLineItem').insertOne({
          Id: `bad-${label}`, InvoiceId: 'invoice', ItemId: `bad-${label}`,
        });
        try {
          await assert.rejects(getTableData({
            externalDbId: sourceId, tableName: 'InvoiceLineItem', filters: { Id: `bad-${label}` },
          }), unresolvedError);
        } finally {
          await tenantCollection('InvoiceLineItem').deleteOne({ Id: `bad-${label}` });
          await collection.deleteOne({ Id: `bad-${label}` });
        }
      });
    }
  } finally {
    const { MultiDbManager } = await import('../utils/multiDbManager.js');
    await MultiDbManager.getInstance().closeConnection('item_filter_tenant');
    await mongoose.disconnect();
    await mongo?.stop();
    await rm(dbPath, { recursive: true, force: true });
    if (previousUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousUri;
  }
});

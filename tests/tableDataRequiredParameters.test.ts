import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { Company } = await import('../models/companyModel.js');
const CompanyRequiredParameter = (await import('../models/companyRequiredParameterModel.js')).default;
const VirtualParam = (await import('../models/virtualParamModel.js')).default;
const { getTableData } = await import('../services/tableDataService.js');
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const DynamicModelRegistry = (await import('../utils/dynamicModelRegistry.js')).default;
const { MultiDbManager } = await import('../utils/multiDbManager.js');

test('table data reports global incompleteness and composes required-parameter and import-date filters', async (t) => {
  const mongo = await MongoMemoryServer.create();
  const tenantDbName = 'tenant_required_parameters_viewer';
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  const previousEncryptionKey = process.env.ENCRYPTION_KEY;
  const previousEncryptionIv = process.env.ENCRYPTION_IV;
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  process.env.ENCRYPTION_KEY = '00'.repeat(32);
  process.env.ENCRYPTION_IV = '00'.repeat(16);
  await mongoose.connect(mongo.getUri(), { dbName: 'required_parameters_viewer' });

  try {
    const company = await Company.create({
      name: 'Required Parameters Viewer Company',
      dataDbName: tenantDbName,
    });
    const externalDb = await new ExternalDb({
      name: 'QuickBooks',
      companyId: company._id,
      typeOfOrigin: 'quickbooks_desktop',
      endpointUrl: 'https://quickbooks.example.invalid',
      tables: [
        {
          name: 'Customer',
          initiallySynced: true,
          params: [
            { name: 'Id', type: 'string', isKey: true },
            { name: 'Name', type: 'string' },
          ],
        },
      ],
    }).save();
    const externalDbId = String(externalDb._id);
    await CompanyRequiredParameter.create({
      companyId: company._id,
      provider: 'quickbooks_desktop',
      tableName: 'Customer',
      parameterNames: ['alias', 'personalId'],
      updatedAt: new Date(),
      updatedBy: new mongoose.Types.ObjectId(),
    });

    const tenantConnection = getTenantConnection(tenantDbName);
    await tenantConnection.asPromise();
    const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
      'Customer',
      externalDbId
    );
    await tenantConnection.db!.collection(collectionName).insertMany([
      {
        Id: '1',
        Name: 'Incomplete without alias',
        personalId: 'ID-1',
        importedAt: new Date('2026-11-27T18:00:00.000Z'),
      },
      {
        Id: '2',
        Name: 'Incomplete blank values',
        alias: ' \t ',
        personalId: '',
        importedAt: new Date('2026-11-28T18:00:00.000Z'),
      },
      {
        Id: '3',
        Name: 'Complete today',
        alias: 'Client',
        personalId: 'ID-3',
        importedAt: new Date('2026-11-28T18:00:00.000Z'),
      },
      {
        Id: '4',
        Name: 'Complete yesterday',
        alias: 'Client',
        personalId: 'ID-4',
        importedAt: new Date('2026-11-27T18:00:00.000Z'),
      },
      {
        Id: '5',
        Name: 'Incomplete null value',
        alias: 'Client',
        personalId: null,
        importedAt: new Date('2026-11-28T18:00:00.000Z'),
      },
    ]);

    const incompletePage = await getTableData({
      externalDbId,
      tableName: 'Customer',
      incompleteOnly: true,
      page: 1,
      limit: 1,
      sortBy: 'Id',
      sortOrder: 'asc',
    });
    assert.equal(incompletePage.pagination.totalItems, 3);
    assert.deepEqual(incompletePage.data[0].missingRequiredParameters, ['alias']);
    assert.equal(incompletePage.requiredParameterStatus?.incompleteRowCount, 3);
    assert.deepEqual(incompletePage.requiredParameterStatus?.requiredParameterNames, [
      'alias',
      'personalId',
    ]);

    const missingPersonalIdToday = await getTableData({
      externalDbId,
      tableName: 'Customer',
      importDate: '2026-11-28',
      timeZone: 'America/Costa_Rica',
      missingRequiredParameter: 'personalId',
      page: 1,
      limit: 10,
      sortBy: 'Id',
      sortOrder: 'asc',
    });
    assert.equal(missingPersonalIdToday.pagination.totalItems, 2);
    assert.deepEqual(
      missingPersonalIdToday.data.map(row => row.Id),
      ['2', '5']
    );
    assert.equal(missingPersonalIdToday.data[0].Name, 'Incomplete blank values');
    assert.equal(missingPersonalIdToday.requiredParameterStatus?.incompleteRowCount, 3);

    await VirtualParam.create({
      externalDbId,
      tableName: 'Customer',
      name: 'computedScore',
      parameterType: 'numeric_continuous',
      populationMethod: 'logical_rule',
      expression: '1 + 1',
    });
    const model = tenantConnection.models[collectionName];
    const aggregate = t.mock.method(model, 'aggregate');
    const page = await getTableData({ externalDbId, tableName: 'Customer', page: 2, limit: 1 });
    assert.equal(page.pagination.totalItems, 5);
    assert.equal((page.data[0].virtualParams as Record<string, unknown>).computedScore, 2);
    const pipelines = aggregate.mock.calls.map(call => call.arguments[0]);
    const dataPipeline = pipelines.find(pipeline => pipeline.some(stage => '$limit' in stage));
    const countPipeline = pipelines.find(pipeline =>
      pipeline.some(stage => '$count' in stage) &&
      pipeline.some(stage => '$match' in stage && Object.keys(stage.$match).length === 0)
    );
    assert.ok(dataPipeline);
    assert.ok(countPipeline);
    assert.ok(
      dataPipeline.findIndex(stage => '$set' in stage) >
      dataPipeline.findIndex(stage => '$limit' in stage)
    );
    assert.equal(countPipeline.some(stage => '$set' in stage), false);

    aggregate.mock.resetCalls();
    const datedPage = await getTableData({
      externalDbId,
      tableName: 'Customer',
      importDate: '2026-11-28',
      timeZone: 'America/Costa_Rica',
      limit: 1,
    });
    assert.equal(datedPage.pagination.totalItems, 3);
    assert.equal((datedPage.data[0].virtualParams as Record<string, unknown>).computedScore, 2);
    const datedPipeline = aggregate.mock.calls.map(call => call.arguments[0])
      .find(pipeline => pipeline.some(stage => '$limit' in stage));
    assert.ok(datedPipeline);
    assert.ok(
      datedPipeline.findIndex(stage => '$set' in stage) >
      datedPipeline.findIndex(stage => '$limit' in stage)
    );

    aggregate.mock.resetCalls();
    await getTableData({ externalDbId, tableName: 'Customer', sortBy: 'computedScore', limit: 1 });
    const sortedPipeline = aggregate.mock.calls.map(call => call.arguments[0])
      .find(pipeline => pipeline.some(stage => '$limit' in stage));
    assert.ok(sortedPipeline);
    assert.ok(
      sortedPipeline.findIndex(stage => '$set' in stage) <
      sortedPipeline.findIndex(stage => '$sort' in stage)
    );

    aggregate.mock.resetCalls();
    const filtered = await getTableData({
      externalDbId,
      tableName: 'Customer',
      filters: { computedScore: 2 },
      limit: 1,
    });
    assert.equal(filtered.pagination.totalItems, 5);
    const filteredPipeline = aggregate.mock.calls.map(call => call.arguments[0])
      .find(pipeline => pipeline.some(stage => '$limit' in stage));
    assert.ok(filteredPipeline);
    assert.ok(
      filteredPipeline.findIndex(stage => '$set' in stage) <
      filteredPipeline.findIndex(stage => '$match' in stage)
    );
  } finally {
    await MultiDbManager.getInstance().closeConnection(tenantDbName);
    await mongoose.disconnect();
    await mongo.stop();
    if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousTenantUri;
    if (previousEncryptionKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = previousEncryptionKey;
    if (previousEncryptionIv === undefined) delete process.env.ENCRYPTION_IV;
    else process.env.ENCRYPTION_IV = previousEncryptionIv;
  }
});

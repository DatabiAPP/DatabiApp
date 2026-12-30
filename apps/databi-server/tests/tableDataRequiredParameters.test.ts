import http from 'node:http';
import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { Company } = await import('../models/companyModel.js');
const { AuthorizationAssignment, AuthorizationRole } = await import('../models/authorizationModels.js');
const { User } = await import('../models/userModel.js');
const CompanyRequiredParameter = (await import('../models/companyRequiredParameterModel.js')).default;
const VirtualParam = (await import('../models/virtualParamModel.js')).default;
const { getTableData } = await import('../services/tableDataService.js');
const tableDataRoutes = (await import('../routes/tableDataRoutes.js')).default;
const { REPORT_DATA_REVISION_HEADER } = await import('../reports/reportExecutionCache.js');
const { updateDataViewerParameterBatch, updateRowParamValues } = await import('../services/virtualParamService.js');
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const DynamicModelRegistry = (await import('../utils/dynamicModelRegistry.js')).default;
const { MultiDbManager } = await import('../utils/multiDbManager.js');

test('table data reports global incompleteness and composes required-parameter and import-date filters', async (t) => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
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
        ParentId: '4',
        Sublevel: 1,
        Name: 'Incomplete without alias',
        personalId: 'ID-1',
        importedAt: new Date('2026-11-27T18:00:00.000Z'),
      },
      {
        Id: '2',
        ParentId: 'missing',
        Sublevel: 1,
        Name: 'Incomplete blank values',
        alias: ' \t ',
        personalId: '',
        importedAt: new Date('2026-11-28T18:00:00.000Z'),
      },
      {
        Id: '3',
        ParentId: '1',
        Sublevel: 2,
        Name: 'Complete today',
        alias: 'Client',
        personalId: 'ID-3',
        importedAt: new Date('2026-11-28T18:00:00.000Z'),
      },
      {
        Id: '4',
        Sublevel: 0,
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

    await t.test('orders customer hierarchy before pagination without widening filters', async () => {
      const first = await getTableData({ externalDbId, tableName: 'Customer', limit: 2 });
      const second = await getTableData({ externalDbId, tableName: 'Customer', page: 2, limit: 2 });
      assert.deepEqual(first.data.map(row => [row.Id, row.customerHierarchy]), [
        ['4', 'Cliente principal'], ['1', 'Subcliente · Nivel 1'],
      ]);
      assert.deepEqual(first.data.map(row => row.customerHierarchyDepth), [0, 1]);
      assert.ok(first.data.every(row => !Object.hasOwn(row, 'customerFamilyPath')));
      assert.equal(second.data[0]?.Id, '3');
      assert.equal(second.data[0]?.customerHierarchy, 'Subcliente · Nivel 2');
      assert.equal(second.data[0]?.customerHierarchyDepth, 2);
      const filtered = await getTableData({
        externalDbId, tableName: 'Customer', filters: { Id: { $in: ['2', '3'] } },
      });
      assert.deepEqual(filtered.data.map(row => [row.Id, row.customerHierarchy]), [
        ['3', 'Subcliente · Nivel 2'], ['2', 'Nivel 1 · Relación sin resolver'],
      ]);
      assert.deepEqual(filtered.data.map(row => row.customerHierarchyDepth), [2, null]);
      assert.equal(filtered.pagination.totalItems, 2);
    });

    await t.test('pages whole customer families and returns authorized headings for filtered descendants', async () => {
      const request = { externalDbId, tableName: 'Customer', customerTree: true, limit: 1 };
      const first = await getTableData(request);
      assert.deepEqual(first.data.map(row => row.Id), ['4', '1', '3']);
      assert.equal(first.pagination.totalItems, 3);
      assert.equal(first.customerTreeMaxDepth, 2);
      const second = await getTableData({ ...request, page: 2 });
      assert.deepEqual(second.data.map(row => row.Id), ['2']);

      const filtered = await getTableData({ ...request, filters: { Id: '3' } });
      assert.deepEqual(filtered.data.map(row => row.Id), ['3']);
      assert.equal(filtered.pagination.totalItems, 1);
      assert.deepEqual(
        (filtered.data[0]?.customerFamilyPath as { key: string }[]).map(node => JSON.parse(node.key)),
        ['4', '1', '3'].map(id => [externalDbId, id]),
      );
    });

    await t.test('shows expandable customers before standalone principals without changing flat order', async () => {
      const customers = tenantConnection.db!.collection(collectionName);
      const standalone = await customers.insertOne({ Id: '0', Sublevel: 0, Name: 'Standalone' });
      try {
        const request = { externalDbId, tableName: 'Customer', limit: 1 };
        const flat = await getTableData(request);
        assert.deepEqual(flat.data.map(row => row.Id), ['0']);
        assert.equal(flat.customerTreeMaxDepth, 2);
        const tree = await getTableData({ ...request, customerTree: true });
        assert.deepEqual(tree.data.map(row => row.Id), ['4', '1', '3']);
        const second = await getTableData({ ...request, customerTree: true, page: 2 });
        assert.deepEqual(second.data.map(row => row.Id), ['0']);
      } finally {
        await customers.deleteOne({ _id: standalone.insertedId });
      }
    });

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
    assert.deepEqual(incompletePage.requiredParameterStatus?.missingRequiredParameterCounts, {
      alias: 2,
      personalId: 2,
    });

    await t.test('applyToAll parameter batch honors missingRequiredParameter and incompleteOnly filters', async () => {
      const aliasParam = await VirtualParam.create({
        externalDbId,
        tableName: 'Customer',
        name: 'alias',
        parameterType: 'text',
        populationMethod: 'excel',
      });
      const collection = tenantConnection.db!.collection(collectionName);
      // Only rows 1 & 2 are missing 'alias'; row 5 already has alias='Client' (missing personalId only).
      const byParam = await updateDataViewerParameterBatch(
        externalDbId,
        'Customer',
        String(aliasParam._id),
        {
          applyToAll: true,
          missingRequiredParameter: 'alias',
          value: 'Bulk Alias',
        }
      );
      assert.equal(byParam.updatedCount, 2);
      const doc1 = await collection.findOne({ Id: '1' });
      const doc2 = await collection.findOne({ Id: '2' });
      const doc5 = await collection.findOne({ Id: '5' });
      assert.equal(doc1?.alias, 'Bulk Alias');
      assert.equal(doc2?.alias, 'Bulk Alias');
      assert.equal(doc5?.alias, 'Client');

      // Row 2 and Row 5 are still missing personalId (row 1 is now complete!)
      const postByParam = await getTableData({ externalDbId, tableName: 'Customer', limit: 10 });
      assert.equal(postByParam.requiredParameterStatus?.incompleteRowCount, 2);
      assert.deepEqual(postByParam.requiredParameterStatus?.missingRequiredParameterCounts, {
        alias: 0,
        personalId: 2,
      });

      const byIncompleteOnly = await updateDataViewerParameterBatch(
        externalDbId,
        'Customer',
        String(aliasParam._id),
        {
          applyToAll: true,
          incompleteOnly: true,
          value: 'Incomplete Only Alias',
        }
      );
      assert.equal(byIncompleteOnly.updatedCount, 2);
      assert.equal((await collection.findOne({ Id: '2' }))?.alias, 'Incomplete Only Alias');
      assert.equal((await collection.findOne({ Id: '5' }))?.alias, 'Incomplete Only Alias');
      assert.equal((await collection.findOne({ Id: '3' }))?.alias, 'Client');

      // Restore original fixture docs & clean virtual param before subsequent tests
      await collection.updateOne({ Id: '1' }, { $unset: { alias: '' } });
      await collection.updateOne({ Id: '2' }, { $set: { alias: ' \t ' } });
      await collection.updateOne({ Id: '5' }, { $set: { alias: 'Client' } });
      await VirtualParam.deleteOne({ _id: aliasParam._id });
    });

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

    // HTTP controller must disable caching and return decremented counts immediately after filling empty required params
    const personalIdParam = await VirtualParam.create({
      externalDbId,
      tableName: 'Customer',
      name: 'personalId',
      parameterType: 'text',
      populationMethod: 'excel',
    });
    const reader = await User.create({
      name: 'Viewer Reader',
      email: 'viewer-reader@example.invalid',
      provider: 'local',
    });
    const role = await AuthorizationRole.create({
      key: 'viewer-reader',
      name: 'Viewer Reader',
      hierarchyLevel: 1,
      active: true,
      companyId: company._id,
      permissions: [{ resourceKey: 'data_viewer', actionKey: 'read' }],
    });
    await AuthorizationAssignment.create({ userId: reader._id, companyId: company._id, roleKey: role.key });

    const miniApp = express();
    miniApp.use((req, _res, next) => {
      req.authSession = {
        user: { id: String(reader._id), name: reader.name, email: reader.email, companyIds: [] },
        provider: 'local',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      };
      next();
    });
    miniApp.use('/table-data', tableDataRoutes);
    const miniServer = http.createServer(miniApp);
    await new Promise<void>(resolve => miniServer.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = miniServer.address() as { port: number };
      const initialHttp = await fetch(`http://127.0.0.1:${port}/table-data/${externalDbId}/Customer`);
      assert.equal(initialHttp.status, 200);
      assert.equal(initialHttp.headers.get('cache-control'), 'no-store');
      assert.match(initialHttp.headers.get(REPORT_DATA_REVISION_HEADER) ?? '', new RegExp(`^${company._id}:\\d+$`));
      const initialJson = (await initialHttp.json()) as Awaited<ReturnType<typeof getTableData>>;
      assert.equal(initialJson.requiredParameterStatus?.incompleteRowCount, 3);
      assert.equal(initialJson.requiredParameterStatus?.missingRequiredParameterCounts?.personalId, 2);

      await updateRowParamValues(externalDbId, 'Customer', '5', { personalId: 'ID-5' });
      const afterHttp = await fetch(`http://127.0.0.1:${port}/table-data/${externalDbId}/Customer`);
      assert.equal(afterHttp.status, 200);
      assert.equal(afterHttp.headers.get('cache-control'), 'no-store');
      const afterJson = (await afterHttp.json()) as Awaited<ReturnType<typeof getTableData>>;
      assert.equal(afterJson.requiredParameterStatus?.incompleteRowCount, 2);
      assert.equal(afterJson.requiredParameterStatus?.missingRequiredParameterCounts?.personalId, 1);

      await tenantConnection.db!.collection(collectionName).updateOne({ Id: '5' }, { $set: { personalId: null } });
    } finally {
      await VirtualParam.deleteOne({ _id: personalIdParam._id });
      await new Promise<void>(resolve => miniServer.close(() => resolve()));
    }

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
      .find(pipeline => pipeline.some(stage => '$project' in stage) &&
        !pipeline.some(stage => '$limit' in stage));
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

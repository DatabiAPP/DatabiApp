import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { Company } = await import('../models/companyModel.js');
const CompanyRequiredParameter = (await import('../models/companyRequiredParameterModel.js')).default;
const { getTableData } = await import('../services/tableDataService.js');
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const DynamicModelRegistry = (await import('../utils/dynamicModelRegistry.js')).default;
const { MultiDbManager } = await import('../utils/multiDbManager.js');

test('table data reports global incompleteness and composes required-parameter and import-date filters', async () => {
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

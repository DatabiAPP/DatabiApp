import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { Company } = await import('../models/companyModel.js');
const { processAllParamsUpload, updateRowParamValues } = await import(
  '../services/virtualParamService.js'
);
const { getTenantConnection } = await import('../utils/tenantConnection.js');
const DynamicModelRegistry = (await import('../utils/dynamicModelRegistry.js')).default;
const { MultiDbManager } = await import('../utils/multiDbManager.js');
const { getServerTexts } = await import('../i18n/index.js');

async function buildWorkbook(rows: Array<[string, string]>): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Cliente');
  sheet.addRow(['Id Cliente', 'Correo Electrónico']);
  rows.forEach(row => sheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test('customer contact email is trimmed when valid and rejected otherwise', async () => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const tenantDbName = 'tenant_customer_contact_email';
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'customer_contact_email' });

  try {
    const company = await Company.create({ name: 'Contact Email Company', dataDbName: tenantDbName });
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
            { name: 'Email', type: 'string' },
          ],
        },
      ],
    }).save();
    const externalDbId = String(externalDb._id);
    const tenantConnection = getTenantConnection(tenantDbName);
    await tenantConnection.asPromise();
    const collection = tenantConnection.db!.collection(
      DynamicModelRegistry.getInstance().getCollectionName('Customer', externalDbId)
    );
    await collection.insertMany([
      { Id: '1', Email: 'fe@example.com' },
      { Id: '2', Email: 'fe2@example.com' },
    ]);

    const invalid = await updateRowParamValues(externalDbId, 'Customer', '1', {
      contactEmail: 'no-es-un-correo',
    }).catch(error => error);
    assert.equal(invalid.message, getServerTexts().VIRTUALPARAM_NO_VALID_VALUES_ROW);

    const saved = await updateRowParamValues(externalDbId, 'Customer', '1', {
      'Correo Electrónico': '  reportes@example.com ',
    });
    assert.deepEqual(saved.updated, ['contactEmail']);
    assert.deepEqual(
      await collection.findOne({ Id: '1' }, { projection: { _id: 0, Email: 1, contactEmail: 1 } }),
      { Email: 'fe@example.com', contactEmail: 'reportes@example.com' }
    );

    const cleared = await updateRowParamValues(externalDbId, 'Customer', '1', { contactEmail: '' });
    assert.deepEqual(cleared.updated, ['contactEmail']);
    assert.equal((await collection.findOne({ Id: '1' }))?.contactEmail, '');

    const rejectedUpload = await processAllParamsUpload(
      externalDbId,
      'Customer',
      await buildWorkbook([
        ['1', 'valido@example.com'],
        ['2', 'invalido@'],
      ])
    );
    assert.equal(rejectedUpload.processed.includes('contactEmail'), false);
    assert.match(
      rejectedUpload.errors.find(error => error.paramName === 'contactEmail')?.message ?? '',
      /\b3\b/
    );
    assert.equal((await collection.findOne({ Id: '2' }))?.contactEmail, undefined);

    const acceptedUpload = await processAllParamsUpload(
      externalDbId,
      'Customer',
      await buildWorkbook([['2', ' cuentas@example.com ']])
    );
    assert.ok(acceptedUpload.processed.includes('contactEmail'));
    assert.equal((await collection.findOne({ Id: '2' }))?.contactEmail, 'cuentas@example.com');
    assert.equal((await collection.findOne({ Id: '2' }))?.Email, 'fe2@example.com');
  } finally {
    await MultiDbManager.getInstance().closeConnection(tenantDbName);
    await mongoose.disconnect();
    await mongo.stop();
    if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousTenantUri;
  }
});

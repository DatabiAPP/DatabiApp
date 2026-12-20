import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

test('settings revisions reject stale saves and serialize source creation', async () => {
  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, args: ['--setParameter', 'maxTransactionLockRequestTimeoutMillis=1000'] },
  });
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'advanced_concurrency' });
  const { Company } = await import('../models/companyModel.js');
  const { default: ExternalDb } = await import('../models/externalDbModel.js');
  const { MultiDbManager } = await import('../utils/multiDbManager.js');
  const { createExternalDb, deleteExternalDb } = await import('../services/externalDbService.js');
  const { getCompanyAdvancedSettings, saveCompanyAdvancedSettings } = await import('../services/companyAdvancedSettingsService.js');
  try {
    await Promise.all([Company.init(), ExternalDb.init()]);
    const company = await Company.create({ name: 'Concurrency' });
    const id = String(company._id);
    const first = await getCompanyAdvancedSettings(id);
    const second = await getCompanyAdvancedSettings(id);
    assert.equal(first.revision, 0);
    const input = { ...first.settings, consolidatedCustomer: true, revision: first.revision };
    const saved = await saveCompanyAdvancedSettings(id, input);
    assert.equal(saved.revision, 1);
    await assert.rejects(saveCompanyAdvancedSettings(id, {
      ...second.settings, consolidatedCustomer: false, revision: second.revision,
    }), (error: { status?: number }) => error.status === 409);
    const noop = await saveCompanyAdvancedSettings(id, { ...saved.settings, consolidatedCustomer: true, revision: saved.revision });
    assert.equal(noop.revision, saved.revision);
    await assert.rejects(saveCompanyAdvancedSettings(id, { ...saved.settings, consolidatedCustomer: true, revision: 0 }),
      (error: { status?: number }) => error.status === 409);

    const session = await mongoose.startSession();
    session.startTransaction();
    await createExternalDb(
      { name: 'New source', endpointUrl: 'http://example.test', companyId: id },
      undefined, { session, addEvent: () => {} }
    );
    const during = await getCompanyAdvancedSettings(id);
    assert.equal(during.revision, saved.revision);
    assert.equal(during.sources.length, 0);
    const saving = saveCompanyAdvancedSettings(id, { ...saved.settings, consolidatedCustomer: true, revision: saved.revision });
    await new Promise(resolve => setTimeout(resolve, 50));
    await session.commitTransaction();
    await session.endSession();
    await assert.rejects(saving, (error: { status?: number }) => error.status === 409);
    const afterSource = await getCompanyAdvancedSettings(id);
    assert.equal(afterSource.revision, 2);
    assert.equal(afterSource.sources.length, 1);

    const aborted = await mongoose.startSession();
    aborted.startTransaction();
    await createExternalDb(
      { name: 'Aborted', endpointUrl: 'http://example.test', companyId: id },
      undefined, { session: aborted, addEvent: () => {} }
    );
    await aborted.abortTransaction();
    await aborted.endSession();
    const afterAbort = await getCompanyAdvancedSettings(id);
    assert.equal(afterAbort.revision, afterSource.revision);
    assert.equal(afterAbort.sources.length, 1);
    await deleteExternalDb(afterSource.sources[0].id);
    const afterDelete = await getCompanyAdvancedSettings(id);
    assert.equal(afterDelete.revision, afterSource.revision + 1);
    assert.equal(afterDelete.sources.length, 0);
    await assert.rejects(saveCompanyAdvancedSettings(id, {
      ...saved.settings, consolidatedCustomer: true, revision: afterSource.revision,
    }), (error: { status?: number }) => error.status === 409);

    const orphanId = new mongoose.Types.ObjectId();
    await ExternalDb.collection.insertOne({ _id: orphanId, name: 'Legacy', endpointUrl: 'http://example.test' });
    await Company.updateOne({ _id: company._id }, { $addToSet: { externalDbs: orphanId } });
    await promisify(execFile)(process.execPath, ['--import', 'tsx', join('scripts', 'backfill-tenant-fields.ts')], {
      env: { ...process.env, MONGO_URI: mongo.getUri('advanced_concurrency') }, timeout: 30000,
    });
    const afterBackfill = await getCompanyAdvancedSettings(id);
    assert.equal(afterBackfill.revision, afterDelete.revision + 1);
    assert.equal(afterBackfill.sources[0].id, String(orphanId));

    await ExternalDb.collection.updateOne({ _id: orphanId }, { $set: { tables: [{ name: 'Customer' }] } });
    const [targetA, targetB] = await Company.create([{ name: 'Clone A' }, { name: 'Clone B' }]);
    await promisify(execFile)(process.execPath, [
      '--import', 'tsx', join('scripts', 'clone-external-db-to-companies.ts'),
      id, 'Legacy', String(targetA._id), String(targetB._id), '--confirm',
    ], { env: { ...process.env, MONGO_URI: mongo.getUri('advanced_concurrency') }, timeout: 30000 });
    const clone = await getCompanyAdvancedSettings(String(targetA._id));
    assert.equal(clone.revision, 1);
    assert.equal(clone.sources.length, 1);
  } finally {
    await new Promise(resolve => setTimeout(resolve, 100));
    await MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await mongo.stop();
    delete process.env.TENANT_CLUSTER_URI;
  }
});

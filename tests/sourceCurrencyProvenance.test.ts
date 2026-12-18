import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

test('connection identity changes invalidate only its currency declaration and stale editors', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'source_provenance' });
  const { Company } = await import('../models/companyModel.js');
  const { default: ExternalDb } = await import('../models/externalDbModel.js');
  const { MultiDbManager } = await import('../utils/multiDbManager.js');
  const { getCompanyLogModels } = await import('../services/logService.js');
  const { updateExternalDb } = await import('../services/externalDbService.js');
  const { getCompanyAdvancedSettings, saveCompanyAdvancedSettings } = await import('../services/companyAdvancedSettingsService.js');
  const { saveSourceHomeCurrency } = await import('../services/companyAdvancedSettingsService.js');
  const { default: CompanyAdvancedSettingsModel } = await import('../models/companyAdvancedSettingsModel.js');
  const { getCompanyCurrencyForSource } = await import('../reports/currency.js');
  try {
    const company = await Company.create({ name: 'Provenance' });
    const [source, other] = await ExternalDb.create([
      { name: 'Source', companyId: company._id, endpointUrl: 'https://old.example.test', auth: { token: 'old-secret' } },
      { name: 'Other', companyId: company._id, endpointUrl: 'https://other.example.test' },
    ]);
    const id = String(company._id);
    const sourceId = String(source._id);
    const otherId = String(other._id);
    let declarations = [{ sourceId: sourceId.toUpperCase(), currency: 'CRC' as const }, { sourceId: otherId, currency: 'USD' as const }];
    const initial = await getCompanyAdvancedSettings(id);
    let current = await saveCompanyAdvancedSettings(id, {
      ...initial.settings, consolidatedCustomer: true,
      revision: initial.revision, confirmMismatches: true,
    });
    await CompanyAdvancedSettingsModel.updateOne({ companyId: id }, { $set: { 'settings.sourceHomeCurrencies': declarations } });
    current = await getCompanyAdvancedSettings(id);

    await updateExternalDb(sourceId, { name: 'Renamed' });
    await updateExternalDb(sourceId, { endpointUrl: 'https://old.example.test', auth: { token: 'old-secret' }, typeOfOrigin: 'quickbooks_desktop' });
    assert.deepEqual((await getCompanyAdvancedSettings(id)).settings.sourceHomeCurrencies, declarations);
    assert.equal((await getCompanyAdvancedSettings(id)).revision, current.revision);
    await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { endpointUrl: 'https://old.example.test' } });
    await updateExternalDb(sourceId, { endpointUrl: 'https://old.example.test' });
    assert.equal((await getCompanyAdvancedSettings(id)).revision, current.revision);
    await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { typeOfOrigin: 'quick_books_desktop' } });
    await updateExternalDb(sourceId, { typeOfOrigin: 'quickbooks_desktop' });
    assert.equal((await getCompanyAdvancedSettings(id)).revision, current.revision);
    assert.deepEqual((await getCompanyAdvancedSettings(id)).settings.sourceHomeCurrencies, declarations);

    for (const change of [
      { endpointUrl: 'https://new.example.test' },
      { auth: { token: 'new-secret' } },
      { typeOfOrigin: 'quickbooks_desktop' as const },
    ]) {
      if ('typeOfOrigin' in change) {
        await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { typeOfOrigin: 'legacy_origin' } });
      }
      const stale = current;
      await updateExternalDb(sourceId, change);
      current = await getCompanyAdvancedSettings(id);
      assert.equal(current.revision, stale.revision + 1);
      assert.deepEqual(current.settings.sourceHomeCurrencies, declarations.filter(entry => entry.sourceId.toLowerCase() !== sourceId));
      assert.equal(getCompanyCurrencyForSource(current.settings, sourceId)?.sourceHomeCurrency, 'CRC');
      await assert.rejects(saveCompanyAdvancedSettings(id, {
        ...stale.settings, consolidatedCustomer: true, revision: stale.revision, confirmMismatches: true,
      }), (error: { status?: number }) => error.status === 409);
      const preserved = await saveCompanyAdvancedSettings(id, {
        ...current.settings, consolidatedCustomer: true, revision: current.revision, confirmMismatches: true,
      });
      assert.deepEqual(preserved.settings.sourceHomeCurrencies, declarations.filter(entry => entry.sourceId.toLowerCase() !== sourceId));
      await assert.rejects(saveCompanyAdvancedSettings(id, {
        ...current.settings, consolidatedCustomer: true,
        sourceHomeCurrencies: [{ sourceId, currency: 'USD' }, ...declarations.filter(entry => entry.sourceId.toLowerCase() !== sourceId)],
        revision: current.revision,
      }), (error: { status?: number }) => error.status === 400);
      await saveSourceHomeCurrency(id, sourceId, { currency: 'CRC', revision: current.revision });
      declarations = [...declarations.filter(entry => entry.sourceId.toLowerCase() !== sourceId), { sourceId, currency: 'CRC' }];
      current = await getCompanyAdvancedSettings(id);
      assert.equal(getCompanyCurrencyForSource(current.settings, sourceId)?.sourceHomeCurrency, 'CRC');
    }

    const originalUpdate = Company.collection.updateOne.bind(Company.collection);
    let unblock!: () => void;
    let signalLocked!: () => void;
    const locked = new Promise<void>(resolve => { signalLocked = resolve; });
    const gate = new Promise<void>(resolve => { unblock = resolve; });
    let held = false;
    const pauseUpdate = t.mock.method(Company.collection, 'updateOne', async (...args: Parameters<typeof originalUpdate>) => {
      const result = await originalUpdate(...args);
      if (!held) {
        held = true;
        signalLocked();
        await gate;
      }
      return result;
    });
    const updating = updateExternalDb(sourceId, { auth: { token: 'raced-secret' } });
    try {
      await Promise.race([locked, updating.then(() => { throw new Error('transaction did not lock'); })]);
      const during = await getCompanyAdvancedSettings(id);
      assert.equal(during.revision, current.revision);
      assert.deepEqual(during.settings.sourceHomeCurrencies, declarations);
      const saving = saveCompanyAdvancedSettings(id, {
        ...current.settings, consolidatedCustomer: true, revision: current.revision, confirmMismatches: true,
      }).then(() => null, error => error);
      await new Promise(resolve => setTimeout(resolve, 50));
      unblock();
      await updating;
      assert.equal((await saving)?.status, 409);
    } finally {
      unblock();
      pauseUpdate.mock.restore();
    }
    const afterRace = await getCompanyAdvancedSettings(id);
    assert.deepEqual(afterRace.settings.sourceHomeCurrencies, declarations.filter(entry => entry.sourceId !== sourceId));
    await saveSourceHomeCurrency(id, sourceId, { currency: 'CRC', revision: afterRace.revision });
    current = await getCompanyAdvancedSettings(id);

    const forcedFailure = t.mock.method(Company.collection, 'updateOne', async (...args: Parameters<typeof originalUpdate>) => {
      await originalUpdate(...args);
      throw new Error('forced rollback');
    });
    await assert.rejects(updateExternalDb(sourceId, { endpointUrl: 'https://rollback.example.test' }), /forced rollback/);
    forcedFailure.mock.restore();
    assert.deepEqual(await getCompanyAdvancedSettings(id), current);
    assert.equal((await ExternalDb.findById(sourceId)).toJSON().endpointUrl, 'https://new.example.test');

    const { models } = await getCompanyLogModels(id);
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await models.LogEvent.countDocuments({ actionCode: 'data_source.configuration.updated' }) >= 4) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    const logs = await models.LogEvent.find({ actionCode: 'data_source.configuration.updated' }).lean();
    assert.ok(logs.length >= 4);
    const serialized = JSON.stringify(logs);
    for (const secret of ['old-secret', 'new-secret', 'raced-secret', 'old.example.test', 'new.example.test']) {
      assert.equal(serialized.includes(secret), false);
    }
  } finally {
    await new Promise(resolve => setTimeout(resolve, 100));
    await MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await mongo.stop();
    delete process.env.TENANT_CLUSTER_URI;
  }
});

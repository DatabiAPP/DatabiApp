import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

test('advanced settings preserve tenant source declarations while saving company settings', async () => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'advanced_settings' });
  try {
    const { Company } = await import('../models/companyModel.js');
    const { default: ExternalDb } = await import('../models/externalDbModel.js');
    const {
      getEffectiveCompanyAdvancedSettings,
      getCompanyAdvancedSettings,
      saveCompanyAdvancedSettings,
      saveSourceHomeCurrency,
    } = await import('../services/companyAdvancedSettingsService.js');
    const company = await Company.create({ name: 'Company' });
    const other = await Company.create({ name: 'Other' });
    const source = await ExternalDb.create({ name: 'QB', companyId: company._id, endpointUrl: 'http://example.test' });
    const foreign = await ExternalDb.create({ name: 'Foreign', companyId: other._id, endpointUrl: 'http://example.test' });
    const companyId = String(company._id);
    const sourceId = String(source._id);
    const legacy = await getEffectiveCompanyAdvancedSettings(companyId);
    assert.equal(legacy.configured, false);
    assert.equal(legacy.settings.consolidatedCustomer, undefined);
    assert.deepEqual(legacy.settings.currencies, ['CRC', 'USD']);
    const initial = await getCompanyAdvancedSettings(companyId);
    assert.deepEqual(initial.sources, [{ id: sourceId, name: 'QB', effectiveHomeCurrency: 'CRC' }]);

    const body = {
      dataSource: 'quickbooks_desktop' as const,
      multiCurrency: true,
      currencies: ['CRC', 'USD'] as ('CRC' | 'USD')[],
      baseCurrency: 'CRC' as const,
      currencyLinks: [],
      consolidatedCustomer: true,
      enabledItemTypes: ['inventory' as const],
      revision: initial.revision,
    };
    const is400 = (error: { status?: number }) => error.status === 400;
    const { consolidatedCustomer: _omitted, ...withoutConsolidation } = body;
    await assert.rejects(saveCompanyAdvancedSettings(companyId, {
      ...withoutConsolidation, sourceHomeCurrencies: [{ sourceId, currency: 'CRC' }],
    }), is400);
    const mismatch = { ...body, sourceHomeCurrencies: [{ sourceId, currency: 'USD' as const }] };
    await assert.rejects(saveSourceHomeCurrency(companyId, String(foreign._id), { currency: 'CRC', revision: 0 }),
      (error: { status?: number }) => error.status === 404);
    await assert.rejects(saveSourceHomeCurrency(companyId, sourceId, { currency: 'USD', revision: 0 }), is400);
    await saveSourceHomeCurrency(companyId, sourceId, { currency: 'USD', revision: 0, confirmMismatch: true });
    await saveCompanyAdvancedSettings(companyId, { ...mismatch, revision: 1, confirmMismatches: true });
    const saved = await getEffectiveCompanyAdvancedSettings(companyId);
    assert.equal((await Company.collection.findOne({ _id: company._id }))?.advancedSettingsLock, undefined);
    assert.equal((await ExternalDb.collection.findOne({ _id: source._id }))?.advancedSettingsLock, undefined);
    assert.equal(saved.configured, true);
    assert.deepEqual(saved.settings.sourceHomeCurrencies, mismatch.sourceHomeCurrencies);
    assert.deepEqual((await getCompanyAdvancedSettings(companyId)).sources, [{ id: sourceId, name: 'QB', effectiveHomeCurrency: 'USD' }]);
    const parallel = await Promise.allSettled([
      saveCompanyAdvancedSettings(companyId, { ...mismatch, revision: 2, confirmMismatches: true, enabledItemTypes: ['service'] }),
      saveCompanyAdvancedSettings(companyId, { ...mismatch, revision: 2, confirmMismatches: true, consolidatedCustomer: false }),
    ]);
    assert.equal(parallel.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(parallel.filter(result => result.status === 'rejected' && result.reason.status === 409).length, 1);
    assert.equal((await getEffectiveCompanyAdvancedSettings(companyId)).configured, true);
    const currentRevision = (await getCompanyAdvancedSettings(companyId)).revision;
    const restored = await saveCompanyAdvancedSettings(companyId, { ...mismatch, revision: currentRevision, confirmMismatches: true });
    await ExternalDb.deleteOne({ _id: source._id });
    await saveCompanyAdvancedSettings(companyId, { ...mismatch, revision: restored.revision, confirmMismatches: true });
    assert.deepEqual((await getEffectiveCompanyAdvancedSettings(companyId)).settings, saved.settings);
  } finally {
    await new Promise(resolve => setTimeout(resolve, 100));
    await (await import('../utils/multiDbManager.js')).MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await mongo.stop();
    delete process.env.TENANT_CLUSTER_URI;
  }
});

test('HTTP advanced settings enforce tenant read and update permissions', async () => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'advanced_settings_http' });
  const express = (await import('express')).default;
  const { once } = await import('node:events');
  const { Company } = await import('../models/companyModel.js');
  const { default: ExternalDb } = await import('../models/externalDbModel.js');
  const { AuthorizationAssignment } = await import('../models/authorizationModels.js');
  const { MultiDbManager } = await import('../utils/multiDbManager.js');
  const { getCompanyLogModels } = await import('../services/logService.js');
  const companyRoutes = (await import('../routes/companyRoutes.js')).default;
  const [company, other] = await Company.create([{ name: 'Tenant' }, { name: 'Other' }]);
  const source = await ExternalDb.create({ name: 'Source', companyId: company._id, endpointUrl: 'http://example.test' });
  const adminId = String(new mongoose.Types.ObjectId());
  const readerId = String(new mongoose.Types.ObjectId());
  await AuthorizationAssignment.create([
    { userId: adminId, companyId: company._id, roleKey: 'admin' },
    { userId: readerId, companyId: company._id, roleKey: 'employee' },
  ]);
  let actorId: string | undefined = adminId;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (actorId) {
      req.authSession = {
        user: { id: actorId, email: 'test@example.invalid', name: 'Test', companyIds: [], provider: 'local' },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        provider: 'local',
      };
    }
    next();
  });
  app.use('/companies', companyRoutes);
  app.use((error: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error.status ?? 500).json({ error: 'request failed' });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/companies/${company._id}/advanced-settings`;
    const otherUrl = `http://127.0.0.1:${address.port}/companies/${other._id}/advanced-settings`;
    const body = {
      dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC', 'USD'],
      baseCurrency: 'CRC', currencyLinks: [], consolidatedCustomer: false, enabledItemTypes: ['service'],
      revision: 0,
    };
    const put = (target: string, value: object = body) => fetch(target, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
    });
    const initialResponse = await fetch(url);
    assert.equal(initialResponse.status, 200);
    assert.deepEqual((await initialResponse.json() as { sources: unknown[] }).sources, [
      { id: String(source._id), name: 'Source', effectiveHomeCurrency: 'CRC' },
    ]);
    assert.equal((await fetch(otherUrl)).status, 403);
    assert.equal((await put(otherUrl)).status, 403);
    const { revision: _revision, ...missingRevision } = body;
    assert.equal((await put(url, missingRevision)).status, 400);
    assert.equal((await put(url, { ...body, revision: -1 })).status, 400);
    assert.equal((await put(url, { ...body, revision: '0' })).status, 400);
    const { consolidatedCustomer: _choice, ...missingChoice } = body;
    assert.equal((await put(url, missingChoice)).status, 400);
    assert.equal((await put(url, {
      ...body, currencies: ['CRC'], currencyLinks: [{ from: 'USD', to: 'EUR' }],
    })).status, 400);
    const directed = await put(url, {
      ...body, currencies: ['CRC'], currencyLinks: [{ from: 'USD', to: 'CRC' }],
    });
    assert.equal(directed.status, 200);
    const directedResponse = await directed.json() as { settings: { currencyLinks: unknown[] }; sources: unknown[] };
    assert.deepEqual(directedResponse.settings.currencyLinks, [
      { from: 'USD', to: 'CRC' },
    ]);
    assert.deepEqual(directedResponse.sources, [
      { id: String(source._id), name: 'Source', effectiveHomeCurrency: 'CRC' },
    ]);
    const stale = await put(url);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json() as { code: string }).code, 'COMPANY_ADVANCED_SETTINGS_STALE');
    actorId = readerId;
    assert.equal((await fetch(url)).status, 200);
    assert.equal((await put(url)).status, 403);
    actorId = undefined;
    assert.equal((await fetch(url)).status, 401);
    const { models } = await getCompanyLogModels(String(company._id));
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await models.LogEvent.exists({ actionCode: 'company_advanced_settings.updated' })) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.ok(await models.LogEvent.exists({ actionCode: 'company_advanced_settings.updated' }));
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await mongo.stop();
    delete process.env.TENANT_CLUSTER_URI;
  }
});

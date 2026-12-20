import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { setTimeout as delay } from 'node:timers/promises';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.SESSION_SECRET ??= 'test-session-secret-with-at-least-32-characters';

test('source currency uses the shared revision, preserves other sources and requires mismatch confirmation', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'source_home_currency' });
  const { Company } = await import('../models/companyModel.js');
  const { default: ExternalDb } = await import('../models/externalDbModel.js');
  const { MultiDbManager } = await import('../utils/multiDbManager.js');
  const service = await import('../services/companyAdvancedSettingsService.js');
  try {
    await t.test('changing the base requires confirmation when an undeclared source defaults to CRC', async () => {
      const company = await Company.create({ name: 'Default source mismatch' });
      const source = await ExternalDb.create({ name: 'Default', companyId: company._id, endpointUrl: 'http://example.test' });
      const companyId = String(company._id);
      const initial = await service.getCompanyAdvancedSettings(companyId);
      const input = {
        ...initial.settings, baseCurrency: 'USD' as const, consolidatedCustomer: true, revision: initial.revision,
      };
      await assert.rejects(service.saveCompanyAdvancedSettings(companyId, input), (e: { status?: number }) => e.status === 400);
      await assert.rejects(service.saveCompanyAdvancedSettings(companyId, {
        ...input, baseCurrency: 'EUR', currencies: ['CRC', 'USD', 'EUR'],
      }), (e: { status?: number }) => e.status === 400);
      assert.deepEqual(await service.getCompanyAdvancedSettings(companyId), initial);
      assert.deepEqual(initial.sources, [{ id: String(source._id), name: 'Default', effectiveHomeCurrency: 'CRC' }]);
      const saved = await service.saveCompanyAdvancedSettings(companyId, { ...input, confirmMismatches: true });
      assert.equal(saved.settings.baseCurrency, 'USD');
      assert.equal(saved.settings.sourceHomeCurrencies, undefined);
      assert.deepEqual(saved.sources, initial.sources);
      const unchanged = { ...saved.settings, consolidatedCustomer: true, revision: saved.revision };
      await assert.rejects(service.saveCompanyAdvancedSettings(companyId, unchanged), (e: { status?: number }) => e.status === 400);
      assert.equal((await service.saveCompanyAdvancedSettings(companyId, { ...unchanged, confirmMismatches: true })).revision, saved.revision);
      await service.saveSourceHomeCurrency(companyId, String(source._id), { currency: 'USD', revision: saved.revision });
      assert.deepEqual((await service.getCompanyAdvancedSettings(companyId)).sources, [
        { id: String(source._id), name: 'Default', effectiveHomeCurrency: 'USD' },
      ]);
      await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'EUR' } });
      const withMetadata = await service.getCompanyAdvancedSettings(companyId);
      assert.deepEqual(withMetadata.sources, [
        { id: String(source._id), name: 'Default', homeCurrency: 'EUR', effectiveHomeCurrency: 'EUR' },
      ]);
      const updated = await service.saveCompanyAdvancedSettings(companyId, {
        ...withMetadata.settings, baseCurrency: 'EUR', currencies: ['CRC', 'USD', 'EUR'],
        consolidatedCustomer: true, revision: withMetadata.revision,
      });
      assert.deepEqual(updated.sources, withMetadata.sources);
    });
    await t.test('defaults to CRC without storing a declaration and respects USD metadata in report valuation', async () => {
      const company = await Company.create({ name: 'Currency default' });
      const foreignCompany = await Company.create({ name: 'Foreign currency' });
      const source = await ExternalDb.create({ name: 'Source', companyId: company._id, endpointUrl: 'http://example.test' });
      const companyId = String(company._id);
      const sourceId = String(source._id);
      const initial = await service.getCompanyAdvancedSettings(companyId);
      await service.saveCompanyAdvancedSettings(companyId, { ...initial.settings, consolidatedCustomer: true, revision: initial.revision });
      assert.deepEqual(await service.getSourceHomeCurrency(companyId, sourceId), {
        currency: 'CRC', baseCurrency: 'CRC', revision: 1, detected: false,
      });
      assert.equal((await service.getCompanyAdvancedSettings(companyId)).settings.sourceHomeCurrencies, undefined);
      await assert.rejects(service.getSourceHomeCurrency(String(foreignCompany._id), sourceId), (e: { status?: number }) => e.status === 404);

      const { default: invoiceReport } = await import('../reports/strategies/invoiceReportStrategy.js');
      const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');
      const collection = DynamicModelRegistry.getInstance().getCollectionName('Invoice', sourceId);
      await mongoose.connection.collection(collection).insertOne({
        TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerName: 'Customer',
        CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 500,
      });
      const reportSource = {
        _id: sourceId, typeOfOrigin: 'quickbooks_desktop', tables: [{ name: 'Invoice', params: [] }],
      } as unknown as import('@ikxvxn/databi-sharedtypes').IExternalDb;
      const execute = async () => invoiceReport.execute(
        { startDate: '01-01-2026', endDate: '31-01-2026' },
        { companyId, externalDb: reportSource, externalDbs: [reportSource], tenantConnection: mongoose.connection,
          companySettings: (await service.getEffectiveCompanyAdvancedSettings(companyId)).settings }
      );
      assert.equal((await execute()).data[0]._homeCurrency.values.total, '56500');
      await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'USD' } });
      assert.equal((await service.getSourceHomeCurrency(companyId, sourceId)).detected, true);
      assert.equal((await execute()).data[0]._homeCurrency.values.total, null);
      await ExternalDb.collection.updateOne({ _id: source._id }, { $unset: { homeCurrency: '' } });
      await service.saveSourceHomeCurrency(companyId, sourceId, { currency: 'USD', revision: 1, confirmMismatch: true });
      assert.equal((await service.getSourceHomeCurrency(companyId, sourceId)).currency, 'USD');
      assert.equal((await execute()).data[0]._homeCurrency.values.total, null);
      await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'USD' } });
      assert.deepEqual(await service.getSourceHomeCurrency(companyId, sourceId), {
        currency: 'USD', baseCurrency: 'CRC', revision: 2, detected: true,
      });
      assert.equal((await execute()).data[0]._homeCurrency.values.total, null);
      assert.deepEqual((await service.getCompanyAdvancedSettings(companyId)).settings.sourceHomeCurrencies, [{ sourceId, currency: 'USD' }]);
    });
    const [company, other] = await Company.create([{ name: 'Company' }, { name: 'Other' }]);
    const [source, second, foreign] = await ExternalDb.create([
      { name: 'First', companyId: company._id, endpointUrl: 'http://example.test' },
      { name: 'Second', companyId: company._id, endpointUrl: 'http://example.test' },
      { name: 'Foreign', companyId: other._id, endpointUrl: 'http://example.test' },
    ]);
    const companyId = String(company._id);
    const sourceId = String(source._id);
    const secondId = String(second._id);
    assert.deepEqual(await service.getSourceHomeCurrency(companyId, sourceId), {
      currency: 'CRC', baseCurrency: 'CRC', revision: 0, detected: false,
    });

    await t.test('HTTP source currency honors source permissions without company settings permissions', async () => {
      const express = (await import('express')).default;
      const { once } = await import('node:events');
      const { Company } = await import('../models/companyModel.js');
      const { default: ExternalDb } = await import('../models/externalDbModel.js');
      const { AuthorizationAssignment, AuthorizationRole } = await import('../models/authorizationModels.js');
      const { User } = await import('../models/userModel.js');
      const { signSession } = await import('../utils/sessionToken.js');
      const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
      const { getCompanyLogModels } = await import('../services/logService.js');
      const externalRoutes = (await import('../routes/externalDbRoutes.js')).default;
      const companyRoutes = (await import('../routes/companyRoutes.js')).default;
      const [company, other] = await Company.create([{ name: 'Company' }, { name: 'Other' }]);
      const [source, foreign] = await ExternalDb.create([
        { name: 'Source', companyId: company._id, endpointUrl: 'http://example.test' },
        { name: 'Foreign', companyId: other._id, endpointUrl: 'http://example.test' },
      ]);
      const writer = String(new mongoose.Types.ObjectId());
      const reader = String(new mongoose.Types.ObjectId());
      await User.create([
        { _id: writer, name: 'Writer', email: 'writer@example.invalid', provider: 'local' },
        { _id: reader, name: 'Reader', email: 'reader@example.invalid', provider: 'local' },
      ]);
      await AuthorizationRole.create([
        { key: 'source-writer', name: 'Writer', hierarchyLevel: 1, active: true, companyId: company._id,
          permissions: [{ resourceKey: 'data_source', actionKey: 'read' }, { resourceKey: 'data_source', actionKey: 'update' }] },
        { key: 'source-reader', name: 'Reader', hierarchyLevel: 1, active: true, companyId: company._id,
          permissions: [{ resourceKey: 'data_source', actionKey: 'read' }] },
      ]);
      await AuthorizationAssignment.create([
        { userId: writer, companyId: company._id, roleKey: 'source-writer' },
        { userId: reader, companyId: company._id, roleKey: 'source-reader' },
      ]);
      let actor: string | undefined = writer;
      const app = express();
      app.use(express.json());
      app.use((req, _res, next) => {
        if (actor) {
          req.authSession = {
            user: { id: actor, email: 'test@example.invalid', name: 'Test', companyIds: [], provider: 'local' },
            expiresAt: new Date(Date.now() + 60_000).toISOString(), provider: 'local',
          };
          req.cookies = { [SESSION_COOKIE_NAME]: signSession(req.authSession) };
        }
        next();
      });
      app.use('/external-dbs', externalRoutes);
      app.use('/companies', companyRoutes);
      app.use((error: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
        res.status(error.status ?? 500).json({ error: 'request failed' });
      });
      const server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const root = `http://127.0.0.1:${address.port}`;
        const url = `${root}/external-dbs/${source._id}/home-currency`;
        const put = (target: string, value: object) => fetch(target, {
          method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
        });
        assert.equal((await fetch(`${root}/companies/${company._id}/advanced-settings`)).status, 403);
        const initial = await fetch(url);
        assert.equal(initial.status, 200);
        assert.deepEqual(await initial.json(), { currency: 'CRC', baseCurrency: 'CRC', revision: 0, detected: false });
        assert.equal((await put(url, { currency: 'USD', revision: 0 })).status, 400);
        assert.equal((await put(url, { currency: 'JPY', revision: 0 })).status, 400);
        assert.equal((await put(url, { currency: 'CRC' })).status, 400);
        assert.equal((await put(url, { currency: 'USD', revision: 0, confirmMismatch: true })).status, 200);
        assert.equal((await put(url, { currency: 'CRC', revision: 0 })).status, 409);
        assert.equal((await put(url, { currency: 'USD', revision: 1 })).status, 200);
        const { models } = await getCompanyLogModels(String(company._id));
        for (let attempt = 0; attempt < 100; attempt++) {
          if (await models.LogEvent.exists({ actionCode: 'data_source.configuration.updated' })) break;
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        const logs = await models.LogEvent.find({ actionCode: 'data_source.configuration.updated' }).lean();
        assert.equal(logs.length, 1);
        assert.equal(logs[0].actor.id, writer);
        assert.ok(logs[0].fields.includes('homeCurrency'));
        await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'EUR' } });
        assert.deepEqual(await (await fetch(url)).json(), { currency: 'EUR', baseCurrency: 'CRC', revision: 1, detected: true });
        assert.equal((await put(url, { currency: 'CRC', revision: 1, confirmMismatch: true })).status, 409);
        await ExternalDb.collection.updateOne({ _id: source._id }, { $unset: { homeCurrency: '' } });
        assert.equal((await fetch(`${root}/external-dbs/${foreign._id}/home-currency`)).status, 403);
        assert.equal((await put(`${root}/external-dbs/${foreign._id}/home-currency`, { currency: 'CRC', revision: 0 })).status, 403);
        actor = reader;
        assert.equal((await fetch(url)).status, 200);
        assert.equal((await put(url, { currency: 'CRC', revision: 1 })).status, 403);
        actor = undefined;
        assert.equal((await fetch(url)).status, 401);
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    });
    await assert.rejects(service.getSourceHomeCurrency(companyId, String(foreign._id)), (e: { status?: number }) => e.status === 404);
    await assert.rejects(service.saveSourceHomeCurrency(companyId, sourceId, { currency: 'USD', revision: 0 }), (e: { status?: number }) => e.status === 400);
    assert.deepEqual(await service.saveSourceHomeCurrency(companyId, sourceId, { currency: 'USD', revision: 0, confirmMismatch: true }), {
      currency: 'USD', baseCurrency: 'CRC', revision: 1, detected: false,
    });
    assert.deepEqual(await service.saveSourceHomeCurrency(companyId, sourceId, { currency: 'USD', revision: 1 }), {
      currency: 'USD', baseCurrency: 'CRC', revision: 1, detected: false,
    });
    await assert.rejects(service.saveSourceHomeCurrency(companyId, secondId, { currency: 'CRC', revision: 0 }), (e: { status?: number }) => e.status === 409);
    await service.saveSourceHomeCurrency(companyId, secondId, { currency: 'CRC', revision: 1 });
    const current = await service.getCompanyAdvancedSettings(companyId);
    const { sourceHomeCurrencies: _ignored, ...settings } = current.settings;
    const saved = await service.saveCompanyAdvancedSettings(companyId, {
      ...settings, consolidatedCustomer: true, revision: current.revision, confirmMismatches: true,
    });
    assert.deepEqual(saved.settings.sourceHomeCurrencies, [
      { sourceId, currency: 'USD' }, { sourceId: secondId, currency: 'CRC' },
    ]);
    await assert.rejects(service.saveCompanyAdvancedSettings(companyId, {
      ...saved.settings, sourceHomeCurrencies: [{ sourceId, currency: 'CRC' }],
      consolidatedCustomer: true, revision: saved.revision,
    }), (e: { status?: number }) => e.status === 400);
    const compatible = await service.saveCompanyAdvancedSettings(companyId, {
      ...saved.settings, sourceHomeCurrencies: [
        { sourceId: secondId.toUpperCase(), currency: 'CRC' },
        { sourceId: sourceId.toUpperCase(), currency: 'USD' },
      ], consolidatedCustomer: true, revision: saved.revision, confirmMismatches: true,
    });
    assert.equal(compatible.revision, saved.revision);
    await assert.rejects(service.saveCompanyAdvancedSettings(companyId, {
      ...saved.settings, baseCurrency: 'USD', consolidatedCustomer: true, revision: saved.revision,
    }), (e: { status?: number }) => e.status === 400);
    const changed = await service.saveCompanyAdvancedSettings(companyId, {
      ...saved.settings, baseCurrency: 'USD', consolidatedCustomer: true, revision: saved.revision, confirmMismatches: true,
    });
    assert.equal(changed.settings.sourceHomeCurrencies?.length, 2);
    await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'EUR' } });
    assert.deepEqual(await service.getSourceHomeCurrency(companyId, sourceId), {
      currency: 'EUR', baseCurrency: 'USD', revision: changed.revision, detected: true,
    });
    await assert.rejects(service.saveSourceHomeCurrency(companyId, sourceId, {
      currency: 'CRC', revision: changed.revision, confirmMismatch: true,
    }), (e: { status?: number }) => e.status === 409);
    assert.equal((await service.getCompanyAdvancedSettings(companyId)).sources.find(item => item.id === sourceId)?.homeCurrency, 'EUR');
    const { getCompanyCurrencyForSource } = await import('../reports/currency.js');
    assert.equal(getCompanyCurrencyForSource((await service.getEffectiveCompanyAdvancedSettings(companyId)).settings, sourceId)?.sourceHomeCurrency, 'EUR');
    assert.deepEqual(await service.saveSourceHomeCurrency(companyId, sourceId, {
      currency: 'EUR', revision: changed.revision,
    }), { currency: 'EUR', baseCurrency: 'USD', revision: changed.revision, detected: true });
    await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'JPY' } });
    await assert.rejects(service.getSourceHomeCurrency(companyId, sourceId), (e: { status?: number }) => e.status === 422);
    await assert.rejects(service.getEffectiveCompanyAdvancedSettings(companyId), (e: { status?: number }) => e.status === 422);
    await ExternalDb.collection.updateOne({ _id: source._id }, { $set: { homeCurrency: 'EUR' } });

    const detectedCompany = await Company.create({ name: 'Detected' });
    const detectedSource = await ExternalDb.create({ name: 'Detected source', companyId: detectedCompany._id, endpointUrl: 'http://example.test' });
    const detectedCompanyId = String(detectedCompany._id);
    const detectedSourceId = String(detectedSource._id);
    await ExternalDb.collection.updateOne({ _id: detectedSource._id }, { $set: { homeCurrency: 'EUR' } });
    const detectedLegacy = await service.getEffectiveCompanyAdvancedSettings(detectedCompanyId);
    assert.equal(detectedLegacy.configured, true);
    assert.equal(getCompanyCurrencyForSource(detectedLegacy.settings, detectedSourceId)?.sourceHomeCurrency, 'EUR');
    const { default: invoiceReport } = await import('../reports/strategies/invoiceReportStrategy.js');
    const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');
    const invoiceCollection = DynamicModelRegistry.getInstance().getCollectionName('Invoice', detectedSourceId);
    await mongoose.connection.collection(invoiceCollection).insertOne({
      TxnDate: new Date('2026-01-15T00:00:00Z'), CustomerName: 'Customer',
      CurrencyName: 'USD', Subtotal: 100, SalesTaxTotal: 13, ExchangeRate: 500,
    });
    const reportSource = {
      _id: detectedSourceId, typeOfOrigin: 'quickbooks_desktop',
      tables: [{ name: 'Invoice', params: [] }],
    } as unknown as import('@ikxvxn/databi-sharedtypes').IExternalDb;
    const report = await invoiceReport.execute(
      { startDate: '01-01-2026', endDate: '31-01-2026' },
      { companyId: detectedCompanyId, externalDb: reportSource, externalDbs: [reportSource],
        tenantConnection: mongoose.connection, companySettings: detectedLegacy.settings }
    );
    assert.equal(report.data[0]._homeCurrency.values.total, null);
    assert.equal(report.data[0]._homeCurrency.reasons.total, 'unsupported');
    await ExternalDb.collection.updateOne({ _id: detectedSource._id }, { $unset: { homeCurrency: '' } });
    await service.saveSourceHomeCurrency(detectedCompanyId, detectedSourceId, { currency: 'USD', revision: 0, confirmMismatch: true });
    await ExternalDb.collection.updateOne({ _id: detectedSource._id }, { $set: { homeCurrency: 'EUR' } });
    const snapshot = await service.getCompanyAdvancedSettings(detectedCompanyId);
    await assert.rejects(service.saveCompanyAdvancedSettings(detectedCompanyId, {
      ...snapshot.settings, baseCurrency: 'USD', consolidatedCustomer: true, revision: snapshot.revision,
    }), (e: { status?: number }) => e.status === 400);
    await service.saveCompanyAdvancedSettings(detectedCompanyId, {
      ...snapshot.settings, baseCurrency: 'USD', consolidatedCustomer: true, revision: snapshot.revision, confirmMismatches: true,
    });
    const { updateExternalDb } = await import('../services/externalDbService.js');
    await updateExternalDb(detectedSourceId, { endpointUrl: 'http://changed.example.test' });
    assert.deepEqual(await service.getSourceHomeCurrency(detectedCompanyId, detectedSourceId), {
      currency: 'CRC', baseCurrency: 'USD', revision: snapshot.revision + 2, detected: false,
    });
    const parallel = await Promise.allSettled([
      service.saveSourceHomeCurrency(detectedCompanyId, detectedSourceId, { currency: 'USD', revision: snapshot.revision + 2 }),
      service.saveSourceHomeCurrency(detectedCompanyId, detectedSourceId, { currency: 'CRC', revision: snapshot.revision + 2, confirmMismatch: true }),
    ]);
    assert.equal(parallel.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(parallel.filter(result => result.status === 'rejected' && result.reason.status === 409).length, 1);
    const { deleteExternalDb } = await import('../services/externalDbService.js');
    await deleteExternalDb(detectedSourceId);
    assert.equal((await service.getCompanyAdvancedSettings(detectedCompanyId)).settings.sourceHomeCurrencies?.length, 0);
    const { getCompanyLogModels } = await import('../services/logService.js');
    const { models } = await getCompanyLogModels(detectedCompanyId);
    const auditFilter = { actionCode: 'data_source.deleted', 'entity.id': detectedSourceId };
    let auditCount = await models.LogEvent.countDocuments(auditFilter);
    for (let attempt = 0; auditCount < 1 && attempt < 40; attempt += 1) {
      await delay(25);
      auditCount = await models.LogEvent.countDocuments(auditFilter);
    }
    assert.equal(auditCount, 1);
  } finally {
    await MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await mongo.stop();
    delete process.env.TENANT_CLUSTER_URI;
  }
});

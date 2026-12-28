import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import ExcelJS from 'exceljs';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { DataSourceStatusEnum, getReportTexts, type AuthSession } from '@ikxvxn/databi-sharedtypes';

process.env.SESSION_SECRET ??= 'log-feature-test-session-secret-32-bytes';
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
process.env.TENANT_CLUSTER_URI = replicaSet.getUri();
await mongoose.connect(replicaSet.getUri(), { dbName: 'log_feature_tests' });

const { Company } = await import('../models/companyModel.js');
const { User } = await import('../models/userModel.js');
const ExternalDb = (await import('../models/externalDbModel.js')).default;
const VirtualParamModel = (await import('../models/virtualParamModel.js')).default;
const { AuthorizationAssignment, AuthorizationPolicy, AuthorizationRole } = await import(
  '../models/authorizationModels.js'
);
const { Organization } = await import('../models/organizationModel.js');
const { getLogModels } = await import(
  '../models/logEventModel.js'
);
const { defaultTenantDbName, getTenantConnection } = await import('../utils/tenantConnection.js');
const DynamicModelRegistry = (await import('../utils/dynamicModelRegistry.js')).default;
const {
  getAllowedLogEntityTypes,
  getCompanyLogModels,
  recordCompanyLog,
  withCompanyLog,
  withCompanyLogAfterCommit,
} = await import('../services/logService.js');
const { runLogRetention } = await import('../services/logRetentionService.js');
const { decryptLogName, encryptLogName } = await import('../utils/encryptationUtils.js');
const { confirmLogRestore, getLogChanges, getLogDetail, getLogPage, getLogViewedRow, updateLogRetention } = await import(
  '../services/logQueryService.js'
);
const { companyAuthorizationFacade } = await import('../services/companyAuthorizationFacade.js');
const { saveCompanyRequiredParameters } = await import('../services/companyRequiredParameterService.js');
const companyService = await import('../services/companyService.js');
const { getLog, previewRestore } = await import('../controllers/logController.js');
const {
  createVirtualParam,
  updateVirtualParam,
  deleteVirtualParam,
  startExcelUpload,
  processAllParamsUpload,
  updateRowParamValues,
} = await import('../services/virtualParamService.js');

const company = await Company.create({ name: 'Log feature test company' });
const actor = await User.create({
  name: 'Audit Actor',
  email: 'audit-actor@example.test',
  passwordHash: 'test-hash',
  provider: 'local',
  emailVerified: true,
  companyIds: [],
});
const target = await User.create({
  name: 'Audit Target',
  email: 'audit-target@example.test',
  passwordHash: 'test-hash',
  provider: 'local',
  emailVerified: true,
  companyIds: [],
});
const externalDb = await ExternalDb.create({
  name: 'Test source',
  companyId: company._id,
  endpointUrl: 'https://example.test/source',
  tables: [],
});
const tenantConnection = getTenantConnection(defaultTenantDbName(String(company._id)));
await tenantConnection.asPromise();
const tenantModels = getLogModels(tenantConnection);

async function waitForLogEventCount(
  filter: Record<string, unknown>,
  expectedCount: number,
  logEventModel = tenantModels.LogEvent
) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await logEventModel.countDocuments(filter).exec() >= expectedCount) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(await logEventModel.countDocuments(filter).exec(), expectedCount);
}

after(async () => {
  await (await import('../utils/multiDbManager.js')).MultiDbManager.getInstance().closeAll();
  await mongoose.disconnect();
  await replicaSet.stop();
});

test('advanced settings changes audit the authorized session actor and ignore equivalent saves and reads', async () => {
  const express = (await import('express')).default;
  const { once } = await import('node:events');
  const routes = (await import('../routes/companyRoutes.js')).default;
  const id = new Types.ObjectId();
  const companyId = String(id);
  const dataDbName = `tenant_advanced_audit_${id}`;
  await Company.create({ _id: id, name: 'Advanced audit', dataDbName });
  const source = await ExternalDb.create({
    name: 'Private source', companyId: id, endpointUrl: 'https://secret.example.test', tables: [],
  });
  const adminId = String(actor._id);
  const readerId = String(target._id);
  await AuthorizationAssignment.create([
    { userId: adminId, companyId, roleKey: 'admin' },
    { userId: readerId, companyId, roleKey: 'employee' },
  ]);
  const { models } = await getCompanyLogModels(companyId);
  let actorId = adminId;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.authSession = {
      user: { id: actorId, email: 'test@example.invalid', name: 'Test', companyIds: [], provider: 'local' },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      provider: 'local',
    };
    next();
  });
  app.use('/companies', routes);
  app.use((error: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error.status ?? 500).json({ error: 'request failed' });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/companies/${companyId}/advanced-settings`;
    const body = {
      dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC', 'USD'],
      baseCurrency: 'CRC', currencyLinks: [], consolidatedCustomer: true,
      enabledItemTypes: ['service', 'inventory'],
      confirmMismatches: true,
      revision: 0,
    };
    const put = (value: object) => fetch(url, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
    });
    assert.equal((await fetch(url)).status, 200);
    actorId = readerId;
    assert.equal((await put(body)).status, 403);
    assert.equal(await models.LogEvent.countDocuments({}), 0);
    actorId = adminId;
    assert.equal((await put(body)).status, 200);
    await waitForLogEventCount({ actionCode: 'company_advanced_settings.updated' }, 1, models.LogEvent);
    const event = await models.LogEvent.findOne({ actionCode: 'company_advanced_settings.updated' }).lean();
    assert.equal(String(event?.companyId), companyId);
    assert.equal(event?.actor.id, adminId);
    assert.equal(event?.category, 'companies');
    assert.ok(event?.fields.includes('enabledItemTypes'));
    assert.equal(event?.fields.includes('sourceHomeCurrencies'), false);
    assert.equal(event?.fields.includes('multiCurrency'), false);
    assert.deepEqual(event?.changes.find(change => change.field === 'enabledItemTypes')?.after, [
      'service', 'inventory',
    ]);
    assert.equal(event?.changes.find(change => change.field === 'consolidatedCustomer')?.after, true);
    const serialized = JSON.stringify(event);
    for (const secret of ['confirmMismatches', 'secret.example.test', 'Private source', String(source._id)]) {
      assert.equal(serialized.includes(secret), false);
    }
    assert.equal((await put({
      ...body, revision: 1, currencies: ['USD', 'CRC'], enabledItemTypes: ['inventory', 'service'],
    })).status, 200);
    assert.equal((await fetch(url)).status, 200);
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(await models.LogEvent.countDocuments({ actionCode: 'company_advanced_settings.updated' }), 1);
    assert.equal(await tenantModels.LogEvent.countDocuments({ companyId }), 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('advanced settings stay committed when the post-commit audit write fails', async context => {
  const { saveCompanyAdvancedSettings, getEffectiveCompanyAdvancedSettings } = await import(
    '../services/companyAdvancedSettingsService.js'
  );
  const record = await Company.create({ name: 'Advanced audit failure' });
  const companyId = String(record._id);
  const { models } = await getCompanyLogModels(companyId);
  const insert = context.mock.method(models.LogEvent.collection, 'insertOne', async () => {
    throw new Error('forced audit failure');
  });
  try {
    const body = {
      dataSource: 'quickbooks_desktop' as const, multiCurrency: true,
      currencies: ['CRC', 'USD'] as ('CRC' | 'USD')[], baseCurrency: 'CRC' as const,
      currencyLinks: [], consolidatedCustomer: true, enabledItemTypes: ['service' as const],
    };
    await saveCompanyAdvancedSettings(companyId, { ...body, revision: 0 }, undefined, String(actor._id));
    for (let attempt = 0; insert.mock.callCount() < 1 && attempt < 100; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(insert.mock.callCount(), 1);
    assert.deepEqual((await getEffectiveCompanyAdvancedSettings(companyId)).settings, body);
  } finally {
    insert.mock.restore();
  }
});

test('invalid legacy settings cannot leak secrets or prevent a valid save', async () => {
  const { saveCompanyAdvancedSettings } = await import('../services/companyAdvancedSettingsService.js');
  const Settings = (await import('../models/companyAdvancedSettingsModel.js')).default;
  const record = await Company.create({ name: 'Invalid legacy settings' });
  const companyId = String(record._id);
  const { models } = await getCompanyLogModels(companyId);
  await Settings.create({ companyId, settings: {
    dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC', 'USD'],
    baseCurrency: 'CRC', currencyLinks: [null], consolidatedCustomer: true,
    enabledItemTypes: ['private-secret'],
  } });
  await saveCompanyAdvancedSettings(companyId, {
    dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC', 'USD'],
    baseCurrency: 'CRC', currencyLinks: [], consolidatedCustomer: true, enabledItemTypes: ['service'], revision: 0,
  }, undefined, String(actor._id));
  await waitForLogEventCount({ actionCode: 'company_advanced_settings.updated' }, 1, models.LogEvent);
  const event = await models.LogEvent.findOne({ actionCode: 'company_advanced_settings.updated' }).lean();
  assert.deepEqual(new Set(event?.fields), new Set(['currencyLinks', 'enabledItemTypes']));
  assert.equal(JSON.stringify(event).includes('private-secret'), false);
});

test('retried advanced settings transactions write one committed audit event', async context => {
  const { saveCompanyAdvancedSettings } = await import('../services/companyAdvancedSettingsService.js');
  const record = await Company.create({ name: 'Advanced audit retry' });
  const companyId = String(record._id);
  const { models } = await getCompanyLogModels(companyId);
  const updateOne = Company.collection.updateOne.bind(Company.collection);
  let injected = false;
  const update = context.mock.method(Company.collection, 'updateOne', async (...args: Parameters<typeof updateOne>) => {
    const result = await updateOne(...args);
    if (!injected) {
      injected = true;
      throw new mongoose.mongo.MongoServerError({
        message: 'forced transient transaction failure',
        code: 112,
        errorLabels: ['TransientTransactionError'],
      });
    }
    return result;
  });
  try {
    await saveCompanyAdvancedSettings(companyId, {
      dataSource: 'quickbooks_desktop', multiCurrency: true, currencies: ['CRC', 'USD'],
      baseCurrency: 'CRC', currencyLinks: [], consolidatedCustomer: false, enabledItemTypes: ['service'], revision: 0,
    }, undefined, String(actor._id));
    assert.ok(update.mock.callCount() >= 3);
    await waitForLogEventCount({ actionCode: 'company_advanced_settings.updated' }, 1, models.LogEvent);
    await new Promise(resolve => setTimeout(resolve, 200));
    assert.equal(await models.LogEvent.countDocuments({ actionCode: 'company_advanced_settings.updated' }), 1);
  } finally {
    update.mock.restore();
  }
});

test('required parameter changes are audited with their previous and new selections', async () => {
  const companyId = String(company._id);
  const actorId = String(actor._id);
  await saveCompanyRequiredParameters(actorId, companyId, 'Customer', ['alias']);
  await waitForLogEventCount({ actionCode: 'company_required_parameters.updated' }, 1);
  const event = await tenantModels.LogEvent.findOne({
    actionCode: 'company_required_parameters.updated',
  }).lean().exec();
  assert.equal(String(event?.companyId), companyId);
  assert.equal(event?.actor.id, actorId);
  assert.deepEqual(event?.changes[0]?.before, []);
  assert.deepEqual(event?.changes[0]?.after, ['alias']);
  await saveCompanyRequiredParameters(actorId, companyId, 'Customer', ['alias']);
  await saveCompanyRequiredParameters(actorId, companyId, 'Customer', ['personalId']);
  await waitForLogEventCount({ actionCode: 'company_required_parameters.updated' }, 2);
  const events = await tenantModels.LogEvent.find({ actionCode: 'company_required_parameters.updated' })
    .sort({ occurredAt: 1 }).lean().exec();
  assert.equal(events.length, 2);
  assert.deepEqual(events[1].changes[0].before, ['alias']);
  assert.deepEqual(events[1].changes[0].after, ['personalId']);
});

test('required parameter audit does not expose unrecognized legacy values', async () => {
  const legacyCompany = await Company.create({ name: 'Legacy parameter company' });
  const companyId = String(legacyCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  const CompanyRequiredParameter = (await import('../models/companyRequiredParameterModel.js')).default;
  await CompanyRequiredParameter.create({
    companyId,
    provider: 'quickbooks_desktop',
    tableName: 'Customer',
    parameterNames: ['alias', 'private-legacy-secret'],
    updatedAt: new Date(),
    updatedBy: actor._id,
  });
  await saveCompanyRequiredParameters(String(actor._id), companyId, 'Customer', ['alias']);
  await waitForLogEventCount({ actionCode: 'company_required_parameters.updated' }, 1, models.LogEvent);
  const event = await models.LogEvent.findOne({ actionCode: 'company_required_parameters.updated' }).lean();
  assert.deepEqual(event?.changes[0].before, ['alias', null]);
  assert.equal(JSON.stringify(event).includes('private-legacy-secret'), false);
});

test('concurrent parameter saves audit the actual atomic predecessor in the configured tenant', async () => {
  const id = new Types.ObjectId();
  const dbName = `tenant_audit_${id}`;
  await Company.create({ _id: id, name: 'Concurrent audit company', dataDbName: dbName });
  const companyId = String(id);
  const { models } = await getCompanyLogModels(companyId);
  const actorId = String(actor._id);
  await saveCompanyRequiredParameters(actorId, companyId, 'Customer', ['alias']);
  await waitForLogEventCount({ actionCode: 'company_required_parameters.updated' }, 1, models.LogEvent);
  await Promise.all([
    saveCompanyRequiredParameters(actorId, companyId, 'Customer', ['personalId']),
    saveCompanyRequiredParameters(actorId, companyId, 'Customer', []),
  ]);
  await waitForLogEventCount({ actionCode: 'company_required_parameters.updated' }, 3, models.LogEvent);
  const events = await models.LogEvent.find({ actionCode: 'company_required_parameters.updated' }).lean();
  const pairs = events.map(event => JSON.stringify([event.changes[0].before, event.changes[0].after]));
  assert.ok(pairs.includes(JSON.stringify([[], ['alias']])));
  assert.ok(
    (pairs.includes(JSON.stringify([['alias'], ['personalId']])) &&
      pairs.includes(JSON.stringify([['personalId'], []]))) ||
    (pairs.includes(JSON.stringify([['alias'], []])) &&
      pairs.includes(JSON.stringify([[], ['personalId']])))
  );
  assert.equal(await tenantModels.LogEvent.countDocuments({ companyId }), 0);
});

test('profile audit covers all changed fields without personal data and suppresses no-ops', async () => {
  const actorId = String(actor._id);
  const initial = {
    name: 'Profile company',
    business: {
      name: 'Profile business', companyType: 'fisica' as const, phone: '11111111',
      idNumber: '111111111', economicActivity: 'Retail',
      geo: { provinceId: 1, cantonId: 1, districtId: 1 },
    },
  };
  const changed = {
    name: 'Changed company',
    business: {
      ...initial.business, name: 'Changed business', companyType: 'juridica' as const,
      phone: '22222222', idNumber: '222222222', economicActivity: 'Trade',
      geo: { provinceId: 2, cantonId: 2, districtId: 2 },
    },
  };
  const profileCompany = await Company.create({ name: initial.name, businesses: [{
    ...initial.business, companyType: 0,
  }] });
  const companyId = String(profileCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  await companyService.updateCompanyProfile(companyId, changed, actorId);
  await waitForLogEventCount({ actionCode: 'company.updated' }, 1, models.LogEvent);
  const event = await models.LogEvent.findOne({ actionCode: 'company.updated' }).lean().exec();
  assert.equal(event?.actor.id, actorId);
  assert.deepEqual(new Set(event?.changes.map(change => change.id)), new Set([
    'name', 'business.name', 'companyType', 'phone', 'idNumber', 'economicActivity', 'geo',
  ]));
  const serialized = JSON.stringify(event);
  for (const value of ['11111111', '22222222', '111111111', '222222222', 'Changed business']) {
    assert.equal(serialized.includes(value), false);
  }
  assert.ok(event);
  const hidden = await getLogDetail({
    companyId, id: event.eventId, canReadChanges: true, canReadTraces: false, canRestore: false,
  });
  assert.equal(JSON.stringify(hidden).includes('Changed business'), false);
  const visible = await getLogDetail({
    companyId, id: event.eventId, canReadChanges: true, canReadTraces: false,
    canRestore: false, canReadResourceNames: true,
  });
  assert.equal(visible.changes?.find(change => change.label === 'businessName')?.after, 'Changed business');
  await companyService.updateCompanyProfile(companyId, changed, actorId);
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(await models.LogEvent.countDocuments({ actionCode: 'company.updated' }), 1);
});

test('associated business creation and removal audit only successful changes', async () => {
  const actorId = String(actor._id);
  const businessCompany = await Company.create({ name: 'Business audit company' });
  const companyId = String(businessCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  const updated = await companyService.createBusinessInCompany(companyId, 'Private business', actorId);
  const businessId = String(updated.businesses[0]._id);
  await waitForLogEventCount({ actionCode: 'company_business.created' }, 1, models.LogEvent);
  await companyService.removeBusinessFromCompany(companyId, businessId, actorId);
  await waitForLogEventCount({ actionCode: 'company_business.deleted' }, 1, models.LogEvent);
  await assert.rejects(companyService.removeBusinessFromCompany(companyId, businessId, actorId));
  const events = await models.LogEvent.find({}).lean().exec();
  assert.equal(events.length, 2);
  assert.ok(events.every(event => event.actor.id === actorId && event.entity?.id === businessId));
  assert.equal(JSON.stringify(events).includes('Private business'), false);
});

test('company profile log never persists raw personal fields even when supplied by a producer', async () => {
  const eventId = 'unsafe-company-profile-fields';
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'companies',
    actionCode: 'company.updated',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'company_profile', id: String(company._id) },
    changes: [
      { id: 'phone', field: 'phone', before: '11111111', after: '22222222' },
      { id: 'idNumber', field: 'idNumber', before: '111111111', after: '222222222' },
      { id: 'geo', field: 'geo', before: { districtId: 99 }, after: { districtId: 98 } },
      { id: 'economicActivity', field: 'economicActivity', before: 'old secret', after: 'new secret' },
    ],
  });
  const event = await tenantModels.LogEvent.findOne({ eventId }).lean().exec();
  assert.deepEqual(event?.changes.map(change => ({ field: change.field, after: change.after })), [
    { field: 'phone', after: true },
    { field: 'idNumber', after: true },
    { field: 'geo', after: true },
    { field: 'economicActivity', after: true },
  ]);
  assert.equal(JSON.stringify(event).includes('11111111'), false);
  assert.equal(JSON.stringify(event).includes('districtId'), false);
  assert.equal(JSON.stringify(event).includes('secret'), false);
});

test('parameter audit failure does not undo the committed parameter selection', async context => {
  const auditCompany = await Company.create({ name: 'Audit failure company' });
  const companyId = String(auditCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  const insert = context.mock.method(models.LogEvent.collection, 'insertOne', async () => {
    throw new Error('forced event write failure');
  });
  try {
    const saved = await saveCompanyRequiredParameters(String(actor._id), companyId, 'Customer', ['alias']);
    assert.deepEqual(saved.parameterNames, ['alias']);
    for (let attempt = 0; insert.mock.callCount() === 0 && attempt < 100; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(insert.mock.callCount(), 1);
    const configs = await (await import('../services/companyRequiredParameterService.js'))
      .getCompanyRequiredParameterConfigs(companyId);
    assert.deepEqual(configs[0].parameterNames, ['alias']);
  } finally {
    insert.mock.restore();
  }
});

test('business audit failure does not undo an added or removed business', async context => {
  const auditCompany = await Company.create({ name: 'Business audit failure company' });
  const companyId = String(auditCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  const insert = context.mock.method(models.LogEvent.collection, 'insertOne', async () => {
    throw new Error('forced event write failure');
  });
  try {
    const updated = await companyService.createBusinessInCompany(companyId, 'Test', String(actor._id));
    const businessId = String(updated.businesses[0]._id);
    for (let attempt = 0; insert.mock.callCount() < 1 && attempt < 100; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.ok(await Company.exists({ _id: companyId, 'businesses._id': businessId }));
    await companyService.removeBusinessFromCompany(companyId, businessId, String(actor._id));
    for (let attempt = 0; insert.mock.callCount() < 2 && attempt < 100; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(insert.mock.callCount(), 2);
    assert.equal(await Company.exists({ _id: companyId, 'businesses._id': businessId }), null);
  } finally {
    insert.mock.restore();
  }
});

test('company log writes sanitize fields and the list/detail projections respect resource-name permission', async () => {
  const eventId = 'virtual-parameter-delta-test';
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'parameters',
    actionCode: 'virtual_parameter.updated',
    result: 'success',
    actor: { type: 'user', id: String(actor._id), name: 'Untrusted supplied name' },
    entity: { type: 'virtual_parameter', id: 'parameter-1' },
    changes: [
      { id: 'name', field: 'name', before: 'Old name', after: 'New name' },
      {
        id: 'same-default',
        field: 'defaultValue',
        before: { first: 1, second: 2 },
        after: { second: 2, first: 1 },
      },
      {
        id: 'password',
        field: 'password',
        before: 'password-sentinel',
        after: 'new-password-sentinel',
      },
      {
        id: 'defaultValue',
        field: 'defaultValue',
        before: { safe: 'old', apiToken: 'token-sentinel' },
        after: { safe: 'new' },
      },
    ],
    traces: ['request failed with token=trace-token-sentinel'],
  });

  const persisted = await tenantModels.LogEvent.findOne({ eventId }).lean().exec();
  assert.equal(persisted?.changeCount, 2);
  assert.deepEqual(persisted?.fields, ['name', 'defaultValue']);
  assert.match(persisted?.entity?.label ?? '', /^log:v1:/);
  assert.match(String(persisted?.changes[0]?.before), /^log:v1:/);
  assert.equal(JSON.stringify(persisted).includes('token-sentinel'), false);
  assert.equal(JSON.stringify(persisted).includes('Old name'), false);
  assert.equal(JSON.stringify(persisted).includes('New name'), false);

  const countBeforeReads = await tenantModels.LogEvent.countDocuments({
    companyId: String(company._id),
  }).exec();
  const redactedPage = await getLogPage({
    companyId: String(company._id),
    categories: ['parameters'],
  });
  const redactedItem = redactedPage.items.find(item => item.id === eventId);
  assert.equal(redactedItem?.hasDetails, true);
  assert.equal(redactedItem?.actor.type, 'user');
  if (redactedItem?.actor.type === 'user') {
    assert.equal(redactedItem.actor.id, undefined);
    assert.equal(redactedItem.actor.name, 'Usuario no disponible');
    assert.equal('email' in redactedItem.actor, false);
  }
  assert.equal(redactedItem?.entity?.id, undefined);
  assert.equal(redactedItem?.entity?.label, 'Parámetro');

  const namedPage = await getLogPage({
    companyId: String(company._id),
    categories: ['parameters'],
    canReadResourceNames: true,
  });
  const namedItem = namedPage.items.find(item => item.id === eventId);
  assert.equal(namedItem?.actor.type === 'user' ? namedItem.actor.name : undefined, 'Audit Actor');
  assert.equal(namedItem?.actor.type === 'user' ? namedItem.actor.id : undefined, undefined);
  assert.equal(namedItem?.entity?.id, undefined);
  assert.equal(namedItem?.entity?.label, 'New name');
  assert.equal(JSON.stringify(namedItem).includes('audit-actor@example.test'), false);

  const detail = await getLogDetail({
    companyId: String(company._id),
    id: eventId,
    canReadChanges: true,
    canReadTraces: true,
    canRestore: false,
  });
  assert.equal(detail.detailStatus, 'available');
  assert.deepEqual(detail.summary?.fields, ['name', 'defaultValue']);
  const hiddenNameChange = detail.changes?.find(change => change.field === 'name');
  assert.equal(hiddenNameChange?.before, 'Nombre del recurso no disponible por permisos');
  assert.equal(hiddenNameChange?.after, 'Nombre del recurso no disponible por permisos');
  assert.match(detail.traces?.[0] ?? '', /\[REDACTED\]/);
  const namedDetail = await getLogDetail({
    companyId: String(company._id), id: eventId, canReadChanges: true, canReadTraces: false,
    canRestore: false, canReadResourceNames: true,
  });
  const visibleNameChange = namedDetail.changes?.find(change => change.field === 'name');
  assert.equal(visibleNameChange?.before, 'Old name');
  assert.equal(visibleNameChange?.after, 'New name');
  assert.equal(namedDetail.item.entity?.label, 'New name');
  const changes = detail.changes ?? [];
  const defaultValue = changes.find(change => change.field === 'defaultValue');
  assert.deepEqual(defaultValue?.before, { safe: 'old' });
  assert.deepEqual(defaultValue?.after, { safe: 'new' });
  assert.equal(
    changes.some(change => change.field === 'password'),
    false
  );
  assert.equal(
    await tenantModels.LogEvent.countDocuments({ companyId: String(company._id) }).exec(),
    countBeforeReads
  );
});

test('a point read keeps its resource label encrypted and only projects it with permission', async () => {
  const eventId = 'company-read-label-test';
  const companyName = 'Encrypted company label';
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'activity_records',
    actionCode: 'company.read',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'company_profile', id: String(company._id), label: companyName },
  });

  const stored = await tenantModels.LogEvent.findOne({ eventId }).lean().exec();
  assert.match(stored?.entity?.label ?? '', /^log:v1:/);
  assert.equal(JSON.stringify(stored).includes(companyName), false);

  const hidden = await getLogPage({ companyId: String(company._id), categories: ['activity_records'] });
  const hiddenItem = hidden.items.find(item => item.id === eventId);
  assert.equal(hiddenItem?.entity?.id, undefined);
  assert.equal(hiddenItem?.entity?.label, 'Empresa');
  assert.equal(hiddenItem?.entity?.isGenericLabel, true);

  const visible = await getLogPage({
    companyId: String(company._id), categories: ['activity_records'], canReadResourceNames: true,
  });
  const visibleItem = visible.items.find(item => item.id === eventId);
  assert.equal(visibleItem?.entity?.label, companyName);
  assert.equal(visibleItem?.entity?.id, undefined);
  assert.equal(visibleItem?.entity?.isGenericLabel, undefined);
});

test('parameter labels stay encrypted at rest and are projected without resource-name permission', async () => {
  const eventId = 'parameter-field-label-test';
  const changeId = 'internal-parameter-change-id';
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'parameters',
    actionCode: 'virtual_parameter.field_label_test',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'virtual_parameter_value', id: 'internal-row-id' },
    changes: [{
      id: changeId,
      entity: { type: 'virtual_parameter_value', id: 'parameter-id' },
      field: 'value',
      label: 'Observaciones',
      before: 'old value',
      after: 'new value',
    }],
  });

  const stored = await tenantModels.LogEvent.findOne({ eventId }).lean().exec();
  assert.match(stored?.changes[0]?.label ?? '', /^log:v1:/);
  assert.deepEqual(stored?.fields, ['value']);
  assert.equal(JSON.stringify(stored).includes('Observaciones'), false);

  const hidden = await getLogDetail({
    companyId: String(company._id), id: eventId, canReadChanges: true,
    canReadTraces: false, canRestore: false,
  });
  assert.equal(hidden.changes?.[0]?.label, 'Observaciones');
  assert.equal(JSON.stringify(hidden).includes(changeId), false);

  const visible = await getLogDetail({
    companyId: String(company._id), id: eventId, canReadChanges: true,
    canReadTraces: false, canRestore: false, canReadResourceNames: true,
  });
  assert.equal(visible.changes?.[0]?.label, 'Observaciones');
  assert.equal(visible.changes?.[0]?.id, `${eventId}:0`);
});

test('reading an authorized event detail does not create an activity event', async context => {
  context.mock.method(
    companyAuthorizationFacade,
    'getEffectivePermissions',
    async () =>
      ({
        companyId: String(company._id),
        permissions: [
          { resource: 'log', action: 'read_parameters' },
          { resource: 'log', action: 'read_detail' },
          { resource: 'log', action: 'read_traces' },
          { resource: 'log', action: 'read_resource_names' },
        ],
        revision: 1,
      } as never)
  );
  const before = await tenantModels.LogEvent.countDocuments({
    companyId: String(company._id), actionCode: 'logs.detail.read',
  }).exec();
  const response = await new Promise<unknown>((resolve, reject) => {
    const req = {
      validated: { params: { id: 'virtual-parameter-delta-test' } },
      authSession: { user: { id: String(actor._id), companyIds: [String(company._id)] } },
    };
    const res = {
      locals: { authorizedCompany: { companyId: String(company._id) } },
      json: resolve,
    };
    getLog(req as never, res as never, (error?: unknown) => error && reject(error));
  });

  assert.ok(response);
  assert.equal(Object.hasOwn(response as object, 'readTarget'), false);
  assert.equal(await tenantModels.LogEvent.countDocuments({
    companyId: String(company._id), actionCode: 'logs.detail.read',
  }).exec(), before);
});
test('only a confirmed membership restore creates a linked history event', async context => {
  context.mock.method(
    companyAuthorizationFacade,
    'getEffectivePermissions',
    async () =>
      ({
        companyId: String(company._id),
        permissions: [
          { resource: 'log', action: 'read_users' },
          { resource: 'log', action: 'read_detail' },
          { resource: 'log', action: 'restore' },
        ],
        revision: 1,
      } as never)
  );
  context.mock.method(companyAuthorizationFacade, 'authorize', async () => ({
    companyId: String(company._id),
  }));

  const oldRole = 'logger-restore-employee';
  const newRole = 'logger-restore-analyst';
  const adminRole = 'logger-restore-admin';
  const restoreOrg = await Organization.create({ name: 'Restore Org', ownerUserId: actor._id });
  await Company.updateOne({ _id: company._id }, { $set: { organizationId: restoreOrg._id } }).exec();
  await AuthorizationRole.create([
    { key: oldRole, name: 'Logger restore employee', hierarchyLevel: 1, organizationId: restoreOrg._id },
    { key: newRole, name: 'Logger restore analyst', hierarchyLevel: 2, organizationId: restoreOrg._id },
    { key: adminRole, name: 'Logger restore admin', hierarchyLevel: 3, organizationId: restoreOrg._id },
  ]);
  await AuthorizationAssignment.create({
    userId: target._id,
    companyId: company._id,
    roleKey: newRole,
  });
  const sourceId = await recordCompanyLog({
    companyId: String(company._id),
    category: 'users',
    actionCode: 'company_membership.change',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'company_membership', id: String(target._id) },
    changes: [{ id: 'roleKey', field: 'roleKey', before: oldRole, after: newRole }],
  });
  const resolvedNames = await getLogDetail({
    companyId: String(company._id),
    id: sourceId,
    canReadChanges: true,
    canReadTraces: false,
    canRestore: false,
    canReadResourceNames: true,
  });
  assert.equal(resolvedNames.item.entity?.label, 'Audit Target');
  assert.equal(resolvedNames.changes?.[0].before, 'Logger restore employee');
  assert.equal(resolvedNames.changes?.[0].after, 'Logger restore analyst');
  const redactedNames = await getLogDetail({
    companyId: String(company._id),
    id: sourceId,
    canReadChanges: true,
    canReadTraces: false,
    canRestore: false,
  });
  assert.equal(redactedNames.item.entity?.label, 'Acceso de usuario');
  assert.equal(redactedNames.item.entity?.id, undefined);
  assert.equal(redactedNames.changes?.[0].before, 'Valor de referencia no disponible');
  assert.equal(redactedNames.changes?.[0].after, 'Valor de referencia no disponible');

  const preview = await new Promise<{ previewId: string; modeOptions: string[] }>(
    (resolve, reject) => {
      const req = {
        validated: { params: { id: sourceId } },
        authSession: { user: { id: String(actor._id), companyIds: [String(company._id)] } },
      };
      const res = {
        locals: {
          authorizedCompany: { companyId: String(company._id) },
          requestId: 'restore-preview-test',
        },
        json: (body: { previewId: string; modeOptions: string[] }) => resolve(body),
      };
      previewRestore(req as never, res as never, (error?: unknown) => error && reject(error));
    }
  );
  assert.deepEqual(preview.modeOptions, ['single']);
  assert.equal(
    await tenantModels.LogEvent.countDocuments({
      companyId: String(company._id),
      actionCode: 'logs.restore.preview',
      correlationId: 'restore-preview-test',
    }).exec(),
    0
  );

  const restored = await confirmLogRestore({
    previewId: preview.previewId,
    mode: 'single',
    companyId: String(company._id),
    actorId: String(actor._id),
    eventId: sourceId,
  });
  assert.equal(restored.appliedCount, 1);
  assert.equal(
    (
      await AuthorizationAssignment.findOne({ userId: target._id, companyId: company._id })
        .lean()
        .exec()
    )?.roleKey,
    oldRole
  );
  await waitForLogEventCount({ relatedEventId: sourceId, companyId: String(company._id) }, 1);
  assert.ok(
    await tenantModels.LogEvent.exists({ relatedEventId: sourceId, companyId: String(company._id) })
  );
});

test('events without an explicit resource receive a translated resource tag in list and detail', async () => {
  const eventId = 'missing-entity-resource-tag-test';
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'parameters',
    actionCode: 'virtual_parameter.updated',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    bulk: true,
    changes: [
      { id: 'name', field: 'name', before: 'Old parameter', after: 'New parameter' },
      { id: 'status', field: 'status', before: 'active', after: 'inactive' },
    ],
  });

  const stored = await tenantModels.LogEvent.findOne({ eventId }).lean().exec();
  assert.equal(stored?.entity?.type, 'virtual_parameter');
  assert.equal(stored?.entity?.label, undefined);

  const page = await getLogPage({ companyId: String(company._id), categories: ['parameters'] });
  const item = page.items.find(row => row.id === eventId);
  assert.deepEqual(item?.entity, {
    type: 'virtual_parameter', label: 'Parámetro', isGenericLabel: true,
  });

  const detail = await getLogDetail({
    companyId: String(company._id), id: eventId,
    canReadChanges: true, canReadTraces: false, canRestore: false,
  });
  assert.equal(detail.changeRows?.[0]?.changes[0]?.entity?.type, 'virtual_parameter');
  assert.equal(detail.changeRows?.[0]?.changes[0]?.entity?.label, 'Parámetro');
  const pagedChanges = await getLogChanges({
    companyId: String(company._id), id: eventId, page: 1, pageSize: 1,
    canReadChanges: true,
  });
  assert.equal(pagedChanges.items[0]?.entity?.type, 'virtual_parameter');
  assert.equal(pagedChanges.items[0]?.entity?.label, 'Parámetro');
  assert.deepEqual(pagedChanges.columns, ['Campo', 'status']);
  assert.equal(pagedChanges.total, 2);

  const legacyEventId = 'legacy-event-without-entity-test';
  await tenantModels.LogEvent.create({
    eventId: legacyEventId,
    companyId: String(company._id),
    occurredAt: new Date(),
    category: 'parameters',
    actionCode: 'legacy.action',
    result: 'success',
    actor: { type: 'system' },
    changeCount: 0,
    fields: [],
    changes: [],
  });
  const legacyPage = await getLogPage({ companyId: String(company._id), categories: ['parameters'] });
  assert.equal(
    legacyPage.items.find(row => row.id === legacyEventId)?.entity?.label,
    'Parámetro'
  );
});

test('parameter labels stay available for shared alias localization while sensitive context stays redacted', async () => {
  const eventId = 'parameter-label-alias-without-name-permission';
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'parameters',
    actionCode: 'virtual_parameter.alias_projection_test',
    result: 'success',
    actor: { type: 'system' },
    entity: { type: 'virtual_parameter_value', id: String(actor._id) },
    context: {
      dataSource: { type: 'data_source', id: String(company._id), label: 'Sensitive source name' },
      table: 'AliasTestTable',
    },
    changes: [{
      id: 'parameter-value-change',
      entity: { type: 'virtual_parameter_value', id: String(actor._id), label: 'Sensitive customer name' },
      field: 'value',
      label: 'observations',
      before: 'old',
      after: 'new',
    }],
  });

  const list = await getLogPage({ companyId: String(company._id), categories: ['parameters'] });
  const listItem = list.items.find(item => item.id === eventId)!;
  assert.equal(listItem.context?.dataSource?.id, undefined);
  assert.equal(listItem.context?.dataSource?.label, 'Fuente de datos');
  assert.equal(listItem.context?.table, 'Tabla no disponible');

  const namedList = await getLogPage({
    companyId: String(company._id), categories: ['parameters'], canReadResourceNames: true,
  });
  const namedListItem = namedList.items.find(item => item.id === eventId)!;
  assert.equal(namedListItem.context?.dataSource?.id, String(company._id));
  assert.equal(namedListItem.context?.dataSource?.label, 'Sensitive source name');
  assert.equal(namedListItem.context?.table, 'AliasTestTable');

  const detail = await getLogDetail({
    companyId: String(company._id), id: eventId,
    canReadChanges: true, canReadTraces: false, canRestore: false,
  });
  assert.equal(detail.changes?.[0]?.label, 'observations');
  assert.equal(detail.changes?.[0]?.entity?.id, undefined);
  assert.equal(detail.changes?.[0]?.entity?.isGenericLabel, true);
  assert.equal(detail.context?.dataSource?.id, undefined);
  assert.equal(detail.context?.dataSource?.label, 'Fuente de datos');
  assert.equal(detail.context?.table, 'Tabla no disponible');

  const namedDetail = await getLogDetail({
    companyId: String(company._id), id: eventId,
    canReadChanges: true, canReadTraces: false, canRestore: false, canReadResourceNames: true,
  });
  assert.equal(namedDetail.context?.dataSource?.id, String(company._id));
  assert.equal(namedDetail.context?.dataSource?.label, 'Sensitive source name');
  assert.equal(namedDetail.context?.table, 'AliasTestTable');
});

test('parameter labels localize from the company source when the stored table name is its Spanish alias', async () => {
  const eventId = 'parameter-label-localized-table-alias';
  const parameterId = new Types.ObjectId().toString();
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'parameters',
    actionCode: 'virtual_parameter.alias_projection_test',
    result: 'success',
    actor: { type: 'system' },
    entity: { type: 'virtual_parameter', id: parameterId, label: 'brand' },
    context: {
      dataSource: { type: 'data_source', id: String(externalDb._id) },
      table: 'Artículos',
    },
  });

  const hidden = await getLogPage({ companyId: String(company._id), categories: ['parameters'] });
  assert.equal(hidden.items.find(item => item.id === eventId)?.entity?.label, 'Parámetro');

  const named = await getLogPage({
    companyId: String(company._id),
    categories: ['parameters'],
    canReadResourceNames: true,
  });
  const item = named.items.find(row => row.id === eventId);
  assert.equal(item?.entity?.label, 'Marca');
  assert.equal(item?.context?.table, 'Artículos');
});

test('getLogPage localizes raw parameter table, name, and logical expression when names are allowed', async context => {
  const suffix = new mongoose.Types.ObjectId().toString().slice(-8);
  const source = await ExternalDb.create({
    companyId: company._id,
    name: 'QB Test Source',
    endpointUrl: 'https://example.invalid/qb',
    dataDbName: `qb_alias_${suffix}`,
    typeOfOrigin: 'quickbooks_desktop',
  });
  context.after(async () => { await ExternalDb.deleteOne({ _id: source._id }); });

  const eventId = `param-alias-${suffix}`;
  const entity = { type: 'virtual_parameter' as const, label: 'publicPrice' };
  await recordCompanyLog({
    eventId,
    companyId: String(company._id),
    category: 'parameters',
    actionCode: 'virtual_parameter.created',
    result: 'success',
    actor: { type: 'system' },
    entity,
    context: {
      dataSource: { type: 'data_source', id: String(source._id), label: 'QB Test Source' },
      table: 'Items',
    },
    changes: [
      { id: `${eventId}:0`, entity, field: 'name', after: 'publicPrice' },
      { id: `${eventId}:1`, entity, field: 'expression', after: 'SalesPrice * (1 + clientMargin / 100)' },
    ],
  });

  const redacted = await getLogPage({
    companyId: String(company._id),
    categories: ['parameters'],
    canReadChanges: true,
    canReadResourceNames: false,
    lang: 'es',
  });
  const redactedItem = redacted.items.find(row => row.id === eventId);
  assert.equal(redactedItem?.entity?.label, 'Parámetro');
  assert.notEqual(redactedItem?.context?.table, 'Artículos');
  assert.notEqual(redactedItem?.context?.table, 'Items');

  const named = await getLogPage({
    companyId: String(company._id),
    categories: ['parameters'],
    canReadChanges: true,
    canReadResourceNames: true,
    lang: 'es',
  });
  const namedItem = named.items.find(row => row.id === eventId);
  assert.equal(namedItem?.entity?.label, 'Precio Público');
  assert.equal(namedItem?.context?.table, 'Artículos');
  const namedDetail = named.details?.[eventId];
  assert.equal(namedDetail?.changes?.find(change => change.field === 'name')?.after, 'Precio Público');
  assert.match(String(namedDetail?.changes?.find(change => change.field === 'expression')?.after), /Margen del Cliente/);
});

test('multi-row data_record.updated events project as bulk with resolved client labels while single-row edits stay non-bulk', async context => {
  const localCompanyId = new Types.ObjectId();
  const localCompany = await Company.create({
    _id: localCompanyId,
    name: 'MultiRow Audit Co',
    dataDbName: defaultTenantDbName(String(localCompanyId)),
  });
  const localTenantConn = getTenantConnection(localCompany.dataDbName as string);
  await localTenantConn.asPromise();
  const source = await ExternalDb.create({
    companyId: localCompany._id,
    name: 'QB MultiRow Source',
    endpointUrl: 'https://example.invalid/qb-multi',
    dataDbName: localTenantConn.name,
    typeOfOrigin: 'quickbooks_desktop',
    tables: [{
      name: 'Customer',
      params: [
        { name: 'ListID', type: 'string', isKey: true, visible: true },
        { name: 'FullName', type: 'string', visible: true },
      ],
    }],
  });
  const sourceId = String(source._id);
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName('Customer', sourceId);
  const customerModel = DynamicModelRegistry.getInstance().getDynamicModel(
    localTenantConn,
    collectionName,
    source.tables[0].params
  );
  await customerModel.create([
    { ListID: 'CUST-1', FullName: 'Cliente Uno S.A.' },
    { ListID: 'CUST-2', FullName: 'Cliente Dos S.A.' },
    { ListID: 'CUST-3', FullName: 'Cliente Tres S.A.' },
  ]);
  const suffix = localCompanyId.toString().slice(-8);
  context.after(async () => {
    await localTenantConn.db!.collection(collectionName).drop().catch(() => {});
    await ExternalDb.deleteOne({ _id: source._id });
    await Company.deleteOne({ _id: localCompany._id });
  });

  const multiEventId = `multirow-${suffix}`;
  const singleEventId = `singlerow-${suffix}`;
  const paramEntity = { type: 'virtual_parameter_value' as const, id: new Types.ObjectId().toString() };
  await recordCompanyLog({
    eventId: multiEventId,
    companyId: String(localCompany._id),
    category: 'data',
    actionCode: 'data_record.updated',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: paramEntity,
    context: {
      dataSource: { type: 'data_source', id: String(source._id), label: 'QB MultiRow Source' },
      table: 'Customer',
    },
    changes: ['CUST-1', 'CUST-2', 'CUST-3'].map(rowId => ({
      id: rowId,
      entity: paramEntity,
      field: 'value',
      label: 'Contacto',
      after: 'test contacto',
    })),
  });
  await recordCompanyLog({
    eventId: singleEventId,
    companyId: String(localCompany._id),
    category: 'data',
    actionCode: 'data_record.updated',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'data_record', id: 'CUST-1', label: 'Cliente Uno S.A.' },
    context: {
      dataSource: { type: 'data_source', id: String(source._id), label: 'QB MultiRow Source' },
      table: 'Customer',
    },
    changes: [
      {
        id: 'clientType',
        entity: { ...paramEntity, label: 'Cliente Uno S.A.' },
        field: 'value',
        label: 'Tipo de cliente',
        after: 'Nacional',
      },
      {
        id: 'personalIdType',
        entity: { ...paramEntity, label: 'Cliente Uno S.A.' },
        field: 'value',
        label: 'Tipo de identificación del cliente',
        after: 'A',
      },
    ],
  });

  const redactedPage = await getLogPage({
    companyId: String(localCompany._id),
    categories: ['data'],
    canReadChanges: true,
    canReadResourceNames: false,
    lang: 'es',
  });
  const redactedMulti = redactedPage.details?.[multiEventId];
  assert.equal(redactedMulti?.bulk, true);
  assert.equal(redactedMulti?.changeRows?.length, 3);
  const serializedRedacted = JSON.stringify(redactedMulti);
  assert.equal(serializedRedacted.includes('Cliente Uno S.A.'), false);
  assert.equal(serializedRedacted.includes('CUST-1'), false);

  const namedPage = await getLogPage({
    companyId: String(localCompany._id),
    categories: ['data'],
    canReadChanges: true,
    canReadResourceNames: true,
    lang: 'es',
  });
  const namedMulti = namedPage.details?.[multiEventId];
  assert.equal(namedMulti?.bulk, true);
  assert.deepEqual(
    namedMulti?.changeRows?.map(row => row.entity?.label),
    ['Cliente Uno S.A.', 'Cliente Dos S.A.', 'Cliente Tres S.A.']
  );
  assert.deepEqual(namedMulti?.changeColumns, ['Contacto']);
  assert.equal(namedPage.details?.[singleEventId]?.bulk, false);
});

test('withCompanyLog keeps Data mutations and their event atomic', async context => {
  const collection = tenantConnection.db!.collection('logger_transaction_records');
  await collection.insertOne({ _id: 'row-1', value: 'before' });
  const event = {
    companyId: String(company._id),
    category: 'data',
    actionCode: 'data_record.updated',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'data_record', id: 'row-1' },
    changes: [{
      id: 'row-1-value',
      entity: { type: 'virtual_parameter_value', id: 'value', label: 'status' },
      field: 'value',
      label: 'status',
      before: 'before',
      after: 'after',
    }],
  } as const;
  const mutate = (value: string) => (session: mongoose.ClientSession) =>
    collection.updateOne({ _id: 'row-1' }, { $set: { value } }, { session });

  const { eventId } = await withCompanyLog(event, mutate('after'));
  assert.equal((await collection.findOne({ _id: 'row-1' }))?.value, 'after');
  assert.equal(await tenantModels.LogEvent.countDocuments({ eventId }).exec(), 1);

  const failedEventId = 'data-audit-write-failure';
  const insert = context.mock.method(tenantModels.LogEvent.collection, 'insertOne', async () => {
    throw new Error('forced event write failure');
  });
  try {
    await assert.rejects(
      withCompanyLog({ ...event, eventId: failedEventId }, mutate('not-committed')),
      /forced event write failure/
    );
  } finally {
    insert.mock.restore();
  }
  assert.equal((await collection.findOne({ _id: 'row-1' }))?.value, 'after');
  assert.equal(await tenantModels.LogEvent.countDocuments({ eventId: failedEventId }).exec(), 0);

  const noOpEventId = 'data-noop-update';
  await withCompanyLog(
    { ...event, eventId: noOpEventId, changes: [{ ...event.changes[0], before: 'after', after: 'after' }] },
    mutate('after')
  );
  assert.equal(await tenantModels.LogEvent.countDocuments({ eventId: noOpEventId }).exec(), 0);
  await collection.drop();
});

test('saving unchanged retention does not create a policy or an audit event', async () => {
  const isolatedCompany = await Company.create({ name: 'Unchanged retention test company' });
  const companyId = String(isolatedCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  assert.deepEqual(
    await updateLogRetention({ companyId, actorId: String(actor._id), expectedRevision: 0, detailDays: 30, eventMonths: 6 }),
    { companyId, detailDays: 30, eventMonths: 6, revision: 0 }
  );
  assert.equal(await models.LogRetention.countDocuments({ companyId }), 0);
  assert.equal(await models.LogEvent.countDocuments({ companyId }), 0);
});

test('a retention change writes one activity-record event with the changed periods', async () => {
  const retentionCompany = await Company.create({ name: 'Retention update test company' });
  const companyId = String(retentionCompany._id);
  const { models } = await getCompanyLogModels(companyId);
  const result = await updateLogRetention({
    companyId,
    actorId: String(actor._id),
    expectedRevision: 0,
    detailDays: 45,
    eventMonths: 8,
  });
  assert.deepEqual(result, { companyId, detailDays: 45, eventMonths: 8, revision: 1 });

  const eventFilter = { companyId, category: 'activity_records', actionCode: 'logs.retention.updated' };
  await waitForLogEventCount(eventFilter, 1, models.LogEvent);
  const event = await models.LogEvent.findOne(eventFilter).lean().exec();
  assert.ok(event);
  assert.deepEqual(event.changes.map(({ field, before, after }) => [field, before, after]), [
    ['detailDays', 30, 45],
    ['eventMonths', 6, 8],
  ]);

  await updateLogRetention({
    companyId,
    actorId: String(actor._id),
    expectedRevision: 1,
    detailDays: 45,
    eventMonths: 8,
  });
  assert.equal(await models.LogEvent.countDocuments(eventFilter).exec(), 1);
});

test('a central business mutation stays committed when writing its company event fails', async context => {
  const companyId = String(company._id);
  const eventId = 'central-mutation-audit-failure';
  const insert = context.mock.method(tenantModels.LogEvent.collection, 'insertOne', async () => {
    throw new Error('forced event write failure');
  });
  try {
    await withCompanyLogAfterCommit(
      {
        eventId,
        companyId,
        category: 'parameters',
        actionCode: 'virtual_parameter.created',
        result: 'success',
        actor: { type: 'system' },
        entity: { type: 'virtual_parameter' },
      },
      session => VirtualParamModel.create([{
        externalDbId: externalDb._id,
        tableName: 'Customer',
        name: 'committedWithoutAudit',
        parameterType: 'text',
        populationMethod: 'manual',
        status: 'configuring',
      }], { session })
    );
    for (let attempt = 0; insert.mock.callCount() === 0 && attempt < 100; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(insert.mock.callCount(), 1);
  } finally {
    insert.mock.restore();
  }
  assert.equal(await VirtualParamModel.countDocuments({ name: 'committedWithoutAudit' }), 1);
  assert.equal(await tenantModels.LogEvent.countDocuments({ eventId }), 0);
});

test('virtual-parameter value edits and deletion persist before/after audit changes', async () => {
  const parameter = await createVirtualParam(
    {
      externalDbId: String(externalDb._id),
      tableName: 'Customer',
      name: 'testDefault',
      parameterType: 'text',
      populationMethod: 'manual',
      defaultValue: 'before',
    },
    undefined,
    { actorId: String(actor._id) }
  );
  const createQuery = {
    actionCode: 'virtual_parameter.created',
    'entity.id': String(parameter._id),
  };
  await waitForLogEventCount(createQuery, 1);
  const createEvent = await tenantModels.LogEvent.findOne(createQuery).lean().exec();
  assert.ok(createEvent);
  assert.ok(createEvent.changeCount > 0);

  await VirtualParamModel.updateOne({ _id: parameter._id }, { $set: { status: 'running' } }).exec();

  await updateVirtualParam(String(parameter._id), { defaultValue: 'after' }, undefined, {
    actorId: String(actor._id),
  });
  const updateQuery = {
    actionCode: 'virtual_parameter.updated',
    'entity.id': String(parameter._id),
  };
  await waitForLogEventCount(updateQuery, 1);
  const updateEvent = await tenantModels.LogEvent.findOne(updateQuery).lean().exec();
  assert.ok(updateEvent);
  const updateChanges = await getLogDetail({
    companyId: String(company._id),
    id: updateEvent.eventId,
    canReadChanges: true,
    canReadTraces: false,
    canRestore: false,
  });
  assert.deepEqual(
    updateChanges.changes?.find(change => change.field === 'defaultValue')?.before,
    'before'
  );
  assert.deepEqual(
    updateChanges.changes?.find(change => change.field === 'defaultValue')?.after,
    'after'
  );
  await updateVirtualParam(String(parameter._id), { defaultValue: 'after' }, undefined, {
    actorId: String(actor._id),
  });
  const updateEvents = await tenantModels.LogEvent.find({
    actionCode: 'virtual_parameter.updated',
    'entity.id': String(parameter._id),
  })
    .lean()
    .exec();
  assert.equal(updateEvents.length, 1, JSON.stringify(updateEvents.map(event => event.changes)));

  await deleteVirtualParam(String(parameter._id), undefined, { actorId: String(actor._id) });
  const deleteQuery = {
    actionCode: 'virtual_parameter.deleted',
    'entity.id': String(parameter._id),
  };
  await waitForLogEventCount(deleteQuery, 1);
  const deleteEvent = await tenantModels.LogEvent.findOne(deleteQuery).lean().exec();
  assert.ok(deleteEvent);
  assert.ok(deleteEvent.changeCount > 0);
  assert.equal(
    (
      await getLogDetail({
        companyId: String(company._id),
        id: deleteEvent.eventId,
        canReadChanges: true,
        canReadTraces: false,
        canRestore: false,
      })
    ).changes?.length,
    deleteEvent.changeCount
  );
});

test('each Excel import records one data event with only effective deltas', async () => {
  await Company.updateOne(
    { _id: company._id },
    { $set: { dataDbName: defaultTenantDbName(String(company._id)) } }
  ).exec();
  const importSource = await ExternalDb.create({
    name: 'Excel import source',
    companyId: company._id,
    endpointUrl: 'https://example.test/import-source',
    tables: [
      {
        name: 'ImportCustomers',
        params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'Name', type: 'string' },
        ],
      },
    ],
  });
  const importSourceId = String(importSource._id);
  const parameter = await VirtualParamModel.create({
    externalDbId: importSource._id,
    tableName: 'ImportCustomers',
    name: 'reviewStatus',
    parameterType: 'text',
    populationMethod: 'excel',
  });
  const registry = DynamicModelRegistry.getInstance();
  const collectionName = registry.getCollectionName('ImportCustomers', importSourceId);
  const importConnection = await getTenantConnection(
    defaultTenantDbName(String(company._id))
  ).asPromise();
  await importConnection.db!.collection(collectionName).insertMany([
    { Id: 'customer-1', Name: 'Example', reviewStatus: 'Pending' },
    { Id: 'customer-2', Name: 'Other', reviewStatus: 'Reviewed' },
  ]);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Import');
  sheet.addRow(['Id', 'reviewStatus']);
  sheet.addRow(['customer-1', 'Reviewed']);
  sheet.addRow(['customer-2', 'Reviewed']);
  await startExcelUpload(
    String(parameter._id),
    (await workbook.xlsx.writeBuffer()) as ExcelJS.Buffer,
    undefined,
    { actorId: String(actor._id) }
  );

  const importedCustomer = await importConnection
    .db!.collection(collectionName)
    .findOne({ Id: 'customer-1' });
  assert.equal(importedCustomer?.reviewStatus, 'Reviewed');
  const importEvent = (await tenantModels.LogEvent.find({ actionCode: 'data_record.imported' })
    .lean()
    .exec()).find(event => decryptLogName(event.context?.table ?? '') === 'ImportCustomers');
  assert.ok(importEvent);
  assert.equal(importEvent.category, 'data');
  assert.equal(importEvent.result, 'success');
  assert.equal(importEvent.entity?.type, 'data_record');
  assert.equal(importEvent.entity?.id, undefined);
  assert.equal(
    importEvent.bulk,
    true,
    'every Excel import uses the paginated detail format'
  );
  assert.equal(importEvent.changeCount, 1);
  assert.deepEqual(
    importEvent.changes.map(({ field, label, before, after }) => [field, decryptLogName(label ?? ''), before, after]),
    [['value', 'reviewStatus', 'Pending', 'Reviewed']]
  );
  const countImports = async () => (await tenantModels.LogEvent.find({
    actionCode: 'data_record.imported',
  }).lean().exec()).filter(event => decryptLogName(event.context?.table ?? '') === 'ImportCustomers').length;
  const firstImportCount = await countImports();
  assert.equal(firstImportCount, 1, 'a successful import creates one event');
  await startExcelUpload(
    String(parameter._id),
    (await workbook.xlsx.writeBuffer()) as ExcelJS.Buffer,
    undefined,
    { actorId: String(actor._id) }
  );
  const repeatedImportCount = await countImports();
  assert.equal(repeatedImportCount, 2, 'each import creates one event, even when it changes no values');
  const noOpImport = (await tenantModels.LogEvent.find({ actionCode: 'data_record.imported' })
    .lean()
    .exec()).find(event => event.eventId !== importEvent.eventId &&
      decryptLogName(event.context?.table ?? '') === 'ImportCustomers');
  assert.ok(noOpImport);
  assert.equal(noOpImport.result, 'success');
  assert.equal(noOpImport.changeCount, 0);
  const actorId = String(actor._id);
  for (const value of ['Pending', 'Pending']) {
    await updateRowParamValues(
      importSourceId,
      'ImportCustomers',
      'customer-1',
      { reviewStatus: value },
      undefined,
      { actorId }
    );
  }
  const edits = (await tenantModels.LogEvent.find({ actionCode: 'data_record.updated' })
    .lean()
    .exec()).filter(event => decryptLogName(event.context?.table ?? '') === 'ImportCustomers');
  assert.equal(edits.length, 1);
  assert.deepEqual(edits[0].actor, { type: 'user', id: actorId });
  assert.deepEqual(
    edits[0].changes.map(({ field, before, after }) => [field, before, after]),
    [['value', 'Reviewed', 'Pending']]
  );
  assert.equal(decryptLogName(edits[0].changes[0].label ?? ''), 'reviewStatus');
  assert.equal(decryptLogName(edits[0].changes[0].entity?.label ?? ''), 'Example');
  assert.equal(edits[0].context?.dataSource?.id, importSourceId);
  assert.equal(decryptLogName(edits[0].context?.table ?? ''), 'ImportCustomers');
  const detail = await getLogDetail({
    companyId: String(company._id),
    id: String(edits[0].eventId),
    canReadChanges: true,
    canReadTraces: false,
    canRestore: false,
    canReadResourceNames: true,
  });
  assert.equal(detail.changes?.[0].field, 'value');
  assert.equal(detail.changes?.[0].label, 'reviewStatus');
  assert.equal(detail.changes?.[0].entity?.label, 'Example');
  assert.equal(detail.context?.dataSource?.label, 'Excel import source');
  assert.equal(detail.context?.table, 'ImportCustomers');
});

test('a multi-parameter Excel import writes one tenant event with actual deltas', async () => {
  const { defaultTablesByExternalDb, TypeOfOriginEnum } = await import(
    '@ikxvxn/databi-sharedtypes'
  );
  const catalog = defaultTablesByExternalDb[
    TypeOfOriginEnum.quickbooks_desktop
  ] as unknown as Array<{
    table: string;
    defaultParams?: Array<Record<string, unknown>>;
  }>;
  const tableName = 'AuditBulkImport';
  catalog.push({
    table: tableName,
    defaultParams: [
      { name: 'firstField', parameterType: 'text', populationMethod: 'excel' },
      { name: 'secondField', parameterType: 'text', populationMethod: 'excel' },
      { name: 'FullName', parameterType: 'text', populationMethod: 'excel' },
    ],
  });

  try {
    const importSource = await ExternalDb.create({
      name: 'Bulk Excel import source',
      companyId: company._id,
      endpointUrl: 'https://example.test/bulk-import-source',
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      tables: [
        {
          name: tableName,
          params: [
            { name: 'Id', type: 'string', isKey: true },
            { name: 'FullName', alias: 'Nombre Cliente', type: 'string' },
          ],
        },
      ],
    });
    const importSourceId = String(importSource._id);
    await VirtualParamModel.create([
      {
        externalDbId: importSource._id,
        tableName,
        name: 'firstField',
        parameterType: 'text',
        populationMethod: 'excel',
        status: 'configuring',
      },
      {
        externalDbId: importSource._id,
        tableName,
        name: 'secondField',
        parameterType: 'text',
        populationMethod: 'excel',
        status: 'configuring',
      },
    ]);

    const registry = DynamicModelRegistry.getInstance();
    const collectionName = registry.getCollectionName(tableName, importSourceId);
    const importConnection = await getTenantConnection(
      defaultTenantDbName(String(company._id))
    ).asPromise();
    await importConnection.db!.collection(collectionName).insertMany([
      { Id: 'bulk-1', FullName: 'Cliente Uno', firstField: 'old-a', secondField: 'old-b' },
      { Id: 'bulk-2', FullName: 'Cliente Dos', firstField: 'old-c', secondField: 'old-d' },
    ]);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Import');
    sheet.addRow(['Id', 'firstField', 'secondField', 'FullName']);
    sheet.addRow(['bulk-1', 'new-a', 'new-b', 'Cliente Uno Nuevo']);
    sheet.addRow(['bulk-2', 'new-c', 'new-d', 'Cliente Dos Nuevo']);
    const buffer = (await workbook.xlsx.writeBuffer()) as ExcelJS.Buffer;

    const firstResult = await processAllParamsUpload(importSourceId, tableName, buffer, undefined, {
      actorId: String(actor._id),
    });
    assert.deepEqual(firstResult.processed, ['firstField', 'secondField', 'FullName']);
    assert.deepEqual(firstResult.errors, []);
    const importedRows = await importConnection
      .db!.collection(collectionName)
      .find({})
      .sort({ Id: 1 })
      .toArray();
    assert.deepEqual(
      importedRows.map(row => [row.firstField, row.secondField, row.FullName]),
      [
        ['new-a', 'new-b', 'Cliente Uno Nuevo'],
        ['new-c', 'new-d', 'Cliente Dos Nuevo'],
      ]
    );

  const importEvents = (await tenantModels.LogEvent.find({
    actionCode: 'data_record.imported',
  }).lean().exec()).filter(event => decryptLogName(event.context?.table ?? '') === tableName);
    assert.equal(importEvents.length, 1);
    assert.equal(importEvents[0].changeCount, 6);
    assert.equal(importEvents[0].bulk, true);
    assert.deepEqual([...new Set(importEvents[0].changes.map(change => decryptLogName(change.label ?? '')))].sort(), [
      'FullName',
      'firstField',
      'secondField',
    ]);
    assert.deepEqual(
      importEvents[0].changes.map(change => change.entity?.label?.startsWith('log:v1:')),
      Array(6).fill(true)
    );
    assert.equal(JSON.stringify(importEvents[0]).includes('Cliente Uno Nuevo'), false);

    const detail = await getLogDetail({
      companyId: String(company._id), id: String(importEvents[0].eventId), canReadChanges: true,
      canReadTraces: false, canRestore: false, canReadResourceNames: true,
    });
    assert.deepEqual(
      detail.changeRows?.map(row => row.entity?.label),
      ['Cliente Uno Nuevo', 'Cliente Dos Nuevo']
    );
    assert.deepEqual(
      detail.changeRows?.map(row => row.changes.find(change => change.label === 'FullName'))
        .map(change => [change?.before, change?.after]),
      [['Cliente Uno', 'Cliente Uno Nuevo'], ['Cliente Dos', 'Cliente Dos Nuevo']]
    );
    assert.deepEqual([...detail.changeColumns].sort(), ['FullName', 'firstField', 'secondField']);
    assert.deepEqual(detail.changesPage, { page: 1, pageSize: 25, total: 2 });
    assert.equal(detail.changes, undefined, 'bulk events expose grouped rows, not a flat delta list');
    const secondRowPage = await getLogChanges({
      companyId: String(company._id), id: String(importEvents[0].eventId), page: 2,
      pageSize: 1, canReadChanges: true, canReadResourceNames: true,
    });
    assert.equal(secondRowPage.total, 2);
    assert.equal(secondRowPage.items.length, 1);
    assert.equal(secondRowPage.items[0].changes.length, 3);
    assert.deepEqual([...secondRowPage.columns].sort(), ['FullName', 'firstField', 'secondField']);
    const hiddenDetail = await getLogDetail({
      companyId: String(company._id), id: String(importEvents[0].eventId), canReadChanges: true,
      canReadTraces: false, canRestore: false,
    });
    assert.equal(hiddenDetail.changeRows?.some(row =>
      JSON.stringify(row).includes('Cliente Uno') || JSON.stringify(row).includes('Cliente Dos')
    ), false);
  const hiddenParameterLabels = hiddenDetail.changeRows?.flatMap(row => row.changes.map(change => change.label).filter(Boolean)) ?? [];
  assert.ok(hiddenParameterLabels.length > 0);
  assert.equal(hiddenParameterLabels.some(label =>
    label.includes('Cliente Uno') || label.includes('Cliente Dos')
  ), false);

    const repeatedResult = await processAllParamsUpload(importSourceId, tableName, buffer);
    assert.deepEqual(repeatedResult.processed, ['firstField', 'secondField', 'FullName']);
    const repeatedImportCount = (await tenantModels.LogEvent.find({
      actionCode: 'data_record.imported',
    }).lean().exec()).filter(event => decryptLogName(event.context?.table ?? '') === tableName).length;
    assert.equal(
      repeatedImportCount,
      2,
      'each multi-parameter upload creates one event, including no-op imports'
    );
  } finally {
    const index = catalog.findIndex(item => item.table === tableName);
    if (index >= 0) catalog.splice(index, 1);
  }
});

test('data-source activity never exposes actor IDs without the resource-name permission', async () => {
  const { listDataSourceActivity } = await import('../services/dataSourceActivityService.js');
  const { updateExternalDb } = await import('../services/externalDbService.js');
  const companyId = String(company._id);
  const sourceId = String(externalDb._id);
  const actorId = String(actor._id);
  await Company.updateOne(
    { _id: company._id },
    { $set: { dataDbName: defaultTenantDbName(companyId) } }
  ).exec();
  await recordCompanyLog({
    companyId,
    category: 'data_sources',
    actionCode: 'data_source.configuration.updated',
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: { type: 'data_source', id: sourceId },
    changes: [{ id: 'name', field: 'name', before: 'Old name', after: 'New name' }],
  });

  const history = await listDataSourceActivity(sourceId, companyId);
  const event = history.items.find(
    item => item.kind === 'event' && item.event.eventType === 'configUpdated'
  );
  assert.ok(event && event.kind === 'event');
  assert.equal(event.event.executedBy, 'Usuario');
  assert.equal(JSON.stringify(event).includes(actorId), false);

  await updateExternalDb(sourceId, { status: DataSourceStatusEnum.inactive });
  const configurationQuery = {
    actionCode: 'data_source.configuration.updated',
    'entity.id': sourceId,
    'changes.field': 'status',
  };
  await waitForLogEventCount(configurationQuery, 1);
  const configurationEvent = await tenantModels.LogEvent.findOne(configurationQuery).sort({ occurredAt: -1 }).lean().exec();
  assert.equal(decryptLogName(configurationEvent?.entity?.label ?? ''), 'Test source');
});

test('source table CRUD and batch writes persist one audit event per actual operation', async () => {
  const {
    addTableToExternalDb,
    updateTableToExternalDb,
    removeTableFromExternalDb,
    upsertTablesBatch,
  } = await import('../services/externalDbService.js');
  const sourceId = String(externalDb._id);
  const actorId = String(actor._id);
  const table = {
    name: 'AuditTable',
    params: [{ name: 'Id', type: 'string' as const, isKey: true }],
  };
  await addTableToExternalDb(sourceId, table, undefined, actorId);
  await updateTableToExternalDb(sourceId, table.name, { alias: 'Readable' }, actorId);
  await updateTableToExternalDb(sourceId, table.name, { alias: 'Readable' }, actorId);
  await upsertTablesBatch(
    sourceId,
    [
      { ...table, alias: 'Changed' },
      { ...table, name: 'AuditSecondTable' },
    ],
    actorId
  );
  await removeTableFromExternalDb(sourceId, table.name, actorId);
  const query = {
    'entity.id': sourceId,
    actionCode: /^data_source\.tables\./,
  };
  await waitForLogEventCount(query, 4);
  const events = await tenantModels.LogEvent.find(query)
    .sort({ occurredAt: 1, _id: 1 })
    .lean()
    .exec();
  assert.deepEqual(
    events.map(event => [event.actionCode, event.changeCount]),
    [
      ['data_source.tables.created', 1],
      ['data_source.tables.updated', 1],
      ['data_source.tables.upserted', 2],
      ['data_source.tables.deleted', 1],
    ]
  );
  assert.equal(events[2].bulk, true);
  assert.equal((events[1].changes[0].after as { alias: string }).alias, 'Readable');
});

test('downloading the data-backed parameter workbook records one company export event', async () => {
  const { defaultTablesByExternalDb, TypeOfOriginEnum } = await import(
    '@ikxvxn/databi-sharedtypes'
  );
  const catalog = defaultTablesByExternalDb[
    TypeOfOriginEnum.quickbooks_desktop
  ] as unknown as Array<{
    table: string;
    defaultParams?: Array<Record<string, unknown>>;
  }>;
  const tableName = 'AuditDataExport';
  catalog.push({
    table: tableName,
    defaultParams: [
      { name: 'reviewStatus', parameterType: 'text', populationMethod: 'excel' },
    ],
  });

  try {
    await Company.updateOne(
      { _id: company._id },
      { $set: { dataDbName: defaultTenantDbName(String(company._id)) } }
    ).exec();
    const source = await ExternalDb.create({
      name: 'Data export source',
      companyId: company._id,
      typeOfOrigin: TypeOfOriginEnum.quickbooks_desktop,
      endpointUrl: 'https://example.test/data-export-source',
      tables: [{
        name: tableName,
        params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'FullName', type: 'string' },
        ],
      }],
    });
    const sourceId = String(source._id);
    const registry = DynamicModelRegistry.getInstance();
    const collectionName = registry.getCollectionName(tableName, sourceId);
    const connection = await getTenantConnection(
      defaultTenantDbName(String(company._id))
    ).asPromise();
    await connection.db!.collection(collectionName).insertOne({
      Id: 'export-row-1',
      FullName: 'Cliente exportado',
      reviewStatus: 'Pending',
    });

    const { getAllParamsTemplate } = await import('../controllers/tableDataController.js');
    const params = { externalDbId: sourceId, tableName };
    const sent = await new Promise<unknown>((resolve, reject) => {
      const req = {
        params,
        validated: { params },
        authSession: { user: { id: String(actor._id) } },
      };
      const res = {
        locals: {
          lang: 'es',
          authorizedCompany: { companyId: String(company._id) },
          requestId: 'data-export-test',
        },
        setHeader: () => res,
        send: (body: unknown) => resolve(body),
      };
      getAllParamsTemplate(req as never, res as never, reject);
    });
    assert.ok(sent);

    const eventFilter = {
      companyId: String(company._id),
      category: 'data',
      actionCode: 'data_record.exported',
      correlationId: 'data-export-test',
    };
    await waitForLogEventCount(eventFilter, 1);
    const event = await tenantModels.LogEvent.findOne(eventFilter).lean().exec();
    assert.equal(event?.result, 'success');
    assert.equal(event?.entity?.type, 'data_source_table');
    assert.equal(decryptLogName(event?.entity?.label ?? ''), tableName);
    assert.equal(event?.context?.dataSource?.id, sourceId);
    assert.equal(decryptLogName(event?.context?.dataSource?.label ?? ''), 'Data export source');
    assert.equal(decryptLogName(event?.context?.table ?? ''), tableName);

    const named = (await getLogPage({
      companyId: String(company._id),
      categories: ['data'],
      canReadResourceNames: true,
    })).items.find(item => item.actionCode === 'data_record.exported');
    assert.equal(named?.entity?.label, tableName);
    assert.equal(named?.context?.dataSource?.label, 'Data export source');
    assert.equal(named?.context?.table, tableName);

    const redacted = (await getLogPage({
      companyId: String(company._id),
      categories: ['data'],
    })).items.find(item => item.actionCode === 'data_record.exported');
    assert.equal(redacted?.entity?.label, 'Tabla de la fuente');
    assert.equal(redacted?.context?.dataSource?.id, undefined);
    assert.equal(redacted?.context?.table, 'Tabla no disponible');
  } finally {
    const index = catalog.findIndex(entry => entry.table === tableName);
    if (index >= 0) catalog.splice(index, 1);
  }
});

test('template mutations and saved export lifecycle publish events without storing results', async () => {
  const { createTemplate, updateTemplate, deleteTemplate, createSnapshot } = await import(
    '../services/reportTemplateService.js'
  );
  const companyId = String(company._id);
  const actorId = String(actor._id);
  const template = await createTemplate(
    { name: 'Audit Template', reportKey: 'invoices', externalDbId: String(externalDb._id) },
    actorId,
    companyId
  );
  const templateId = String(template._id);
  await updateTemplate(templateId, { name: 'Updated Audit Template' }, companyId, actorId);
  const priorToken = process.env.BLOB_READ_WRITE_TOKEN;
  process.env.BLOB_READ_WRITE_TOKEN = 'blob-test-local';
  try {
    const snapshot = await createSnapshot({ templateId }, 'xlsx', actorId, companyId);
    await deleteTemplate(templateId, companyId, actorId);
    await waitForLogEventCount({ 'entity.id': String(snapshot._id) }, 2);
    const snapshotEvents = await tenantModels.LogEvent.find({ 'entity.id': String(snapshot._id) })
      .sort({ occurredAt: 1, _id: 1 })
      .lean()
      .exec();
    assert.deepEqual(
      snapshotEvents.map(event => [event.actionCode, event.changeCount]),
      [
        ['report_snapshot.created', 0],
        ['report_snapshot.deleted', 0],
      ]
    );
    assert.deepEqual(
      snapshotEvents.map(event => decryptLogName(event.entity?.label ?? '')),
      [snapshot.reportName, snapshot.reportName]
    );
  } finally {
    if (priorToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = priorToken;
  }
  await waitForLogEventCount({ 'entity.id': templateId }, 3);
  const templateEvents = await tenantModels.LogEvent.find({ 'entity.id': templateId })
    .sort({ occurredAt: 1, _id: 1 })
    .lean()
    .exec();
  assert.deepEqual(
    templateEvents.map(event => event.actionCode),
    ['report_template.created', 'report_template.updated', 'report_template.deleted']
  );
  for (const event of templateEvents) {
    assert.equal(event.context?.dataSource?.id, String(externalDb._id));
    assert.equal(event.context?.report?.id, 'invoices');
    assert.match(event.context?.dataSource?.label ?? '', /^log:v1:/);
    assert.match(event.context?.report?.label ?? '', /^log:v1:/);
  }
  assert.equal(JSON.stringify(templateEvents).includes('Test source'), false);

  const redactedTemplateEvent = (await getLogPage({
    companyId,
    categories: ['reports'],
  })).items.find(item => item.actionCode === 'report_template.created');
  assert.equal(redactedTemplateEvent?.context?.dataSource?.label, 'Fuente de datos');
  assert.equal(redactedTemplateEvent?.context?.report?.label, 'Reporte');
  assert.equal(redactedTemplateEvent?.context?.dataSource?.id, undefined);
  assert.equal(redactedTemplateEvent?.context?.report?.id, undefined);

  const namedTemplateEvent = (await getLogPage({
    companyId,
    categories: ['reports'],
    canReadResourceNames: true,
  })).items.find(item => item.actionCode === 'report_template.created');
  assert.equal(namedTemplateEvent?.context?.dataSource?.label, 'Test source');
  assert.equal(namedTemplateEvent?.context?.report?.label, 'Facturas');
  assert.equal(namedTemplateEvent?.context?.report?.id, 'invoices');

  const redactedTemplateDetail = await getLogDetail({
    companyId,
    id: String(templateEvents[0].eventId),
    visibleCategories: ['reports'],
    canReadChanges: true,
    canReadTraces: false,
    canRestore: false,
  });
  assert.equal(redactedTemplateDetail.context?.dataSource?.label, 'Fuente de datos');
  assert.equal(redactedTemplateDetail.context?.dataSource?.id, undefined);
  assert.equal(redactedTemplateDetail.context?.report?.label, 'Reporte');
  assert.equal(redactedTemplateDetail.context?.report?.id, undefined);

  const namedTemplateDetail = await getLogDetail({
    companyId,
    id: String(templateEvents[0].eventId),
    visibleCategories: ['reports'],
    canReadChanges: true,
    canReadTraces: false,
    canRestore: false,
    canReadResourceNames: true,
  });
  assert.equal(namedTemplateDetail.context?.dataSource?.label, 'Test source');
  assert.equal(namedTemplateDetail.context?.dataSource?.id, String(externalDb._id));
  assert.equal(namedTemplateDetail.context?.report?.label, 'Facturas');
  assert.equal(namedTemplateDetail.context?.report?.id, 'invoices');

  const nameChange = templateEvents[1].changes.find(change => change.field === 'name');
  assert.deepEqual(
    [decryptLogName(String(nameChange?.before)), decryptLogName(String(nameChange?.after))],
    ['Audit Template', 'Updated Audit Template']
  );
});

test('report queries and file exports record outcomes with report labels and source context', async () => {
  const { reportExportLog, reportQueryLog } = await import('../controllers/reportController.js');
  const input = {
    companyId: String(company._id),
    actorId: String(actor._id),
    reportKey: 'invoices',
    externalDbId: String(externalDb._id),
    filters: { customer: 'Sensitive Customer' },
    visibleColumns: ['customer', 'amount'],
    requestId: 'report-export-audit-test',
  };
  const failed = reportExportLog({ ...input, filters: { ...input.filters, page: 10, pageSize: 50 }, result: 'failure' });
  const succeeded = reportExportLog({ ...input, filters: { ...input.filters, page: 10, pageSize: 50 }, result: 'success' });
  const query = reportQueryLog({ ...input, filters: { ...input.filters, page: 10, pageSize: 50 }, result: 'success' });

  assert.deepEqual(
    [failed.category, failed.actionCode, failed.result, failed.context?.dataSource?.id],
    ['advanced_activity', 'report.export.failed', 'failure', input.externalDbId]
  );
  assert.deepEqual(
    [succeeded.category, succeeded.actionCode, succeeded.result, succeeded.entity?.id],
    ['advanced_activity', 'report.export.completed', 'success', input.reportKey]
  );
  const reportName = getReportTexts().reportAliases.invoices?.name ?? input.reportKey;
  assert.equal(succeeded.entity?.label, reportName);
  assert.equal(succeeded.context?.report?.label, reportName);
  assert.deepEqual(succeeded.changes?.map(change => change.field), ['filters', 'visibleColumns']);
  assert.deepEqual(failed.changes?.[0]?.after, { customer: 'Sensitive Customer' });
  assert.deepEqual(succeeded.changes?.[0]?.after, { customer: 'Sensitive Customer' });
  assert.deepEqual(query.changes?.[0]?.after, { customer: 'Sensitive Customer' });
  assert.equal(query.actionCode, 'report.query.executed');
  assert.equal(query.entity?.label, reportName);
  assert.equal(query.context?.report?.label, reportName);
});

test('advanced activity encrypts sensitive report filters and exposes them only with its permission', async () => {
  const { reportQueryLog } = await import('../controllers/reportController.js');
  const eventId = 'advanced-report-query-sensitive';
  const filters = {
    customerName: 'Sensitive Customer Name',
    password: 'password-sentinel',
    apiToken: 'token-sentinel',
    page: 10,
    pageSize: 50,
  };
  await recordCompanyLog({
    ...reportQueryLog({
      companyId: String(company._id),
      actorId: String(actor._id),
      reportKey: 'invoices',
      externalDbId: String(externalDb._id),
      filters,
      result: 'success',
    }),
    eventId,
    entity: { type: 'report', id: 'invoices', label: 'Sensitive Invoice Report' },
  });

  {
    const companyId = String(company._id);
    await Company.updateOne({ _id: company._id }, { $set: { dataDbName: defaultTenantDbName(companyId) } });
    const source = await ExternalDb.create({
      name: 'Viewed row source',
      companyId: company._id,
      endpointUrl: 'https://example.test/row',
      tables: [{
        name: 'ViewedCustomers',
        params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'Name', type: 'string' },
          { name: 'password', type: 'string' },
          { name: 'apiToken', type: 'string' },
          { name: 'privateValue', alias: 'Contraseña', type: 'string' },
          { name: 'Details', type: 'object' },
        ],
      }, {
        name: 'ViewedNumericCustomers',
        params: [
          { name: 'Id', type: 'number', isKey: true },
          { name: 'Name', type: 'string' },
        ],
      }],
    });
    const sourceId = String(source._id);
    const collection = tenantConnection.db!.collection(
      DynamicModelRegistry.getInstance().getCollectionName('ViewedCustomers', sourceId)
    );
    await collection.insertOne({
      Id: 'row-secret-id',
      Name: 'Current customer',
      password: 'password-sentinel',
      apiToken: 'token-sentinel',
      privateValue: 'alias-password',
      Details: { note: 'Business information', nested: [{ contraseña: 'nested-password', token: 'nested-token', value: 'Visible' }] },
    });
    const { getDataRecordReadTarget } = await import('../services/tableDataService.js');
    const readTarget = await getDataRecordReadTarget(sourceId, 'ViewedCustomers', 'row-secret-id');
    assert.deepEqual(readTarget.entity, { type: 'data_record', id: 'row-secret-id' });
    await recordCompanyLog({
      eventId: 'viewed-row-reconstruction',
      companyId,
      category: 'advanced_activity',
      actionCode: 'data_record.detail_viewed',
      result: 'success',
      actor: { type: 'user', id: String(actor._id) },
      entity: readTarget.entity,
      rowTable: 'ViewedCustomers',
      context: readTarget.context,
    });
    const stored = await tenantModels.LogEvent.findOne({ eventId: 'viewed-row-reconstruction' }).lean();
    assert.equal(JSON.stringify(stored).includes('row-secret-id'), false);
    assert.equal(JSON.stringify(stored).includes('Current customer'), false);
    assert.equal(stored?.entity?.label, undefined);
    const page = await getLogPage({ companyId, categories: ['advanced_activity'], canReadAdvancedActivity: true });
    const viewedItem = page.items.find(item => item.id === 'viewed-row-reconstruction');
    assert.equal(viewedItem?.hasDetails, true);
    assert.equal(viewedItem?.entity?.id, undefined);
    await assert.rejects(getLogViewedRow({ companyId, id: 'viewed-row-reconstruction', canReadAdvancedActivity: false }),
      (error: { status?: number }) => error.status === 403);
    const result = await getLogViewedRow({ companyId, id: 'viewed-row-reconstruction', canReadAdvancedActivity: true });
    assert.deepEqual(result.fields, [
      { label: 'Name', value: 'Current customer' },
      { label: 'Details', value: { note: 'Business information', nested: [{ value: 'Visible' }] } },
    ]);
    assert.doesNotMatch(JSON.stringify(result), /row-secret-id|password-sentinel|token-sentinel|alias-password|nested-password|nested-token/);
    const numericCollection = tenantConnection.db!.collection(
      DynamicModelRegistry.getInstance().getCollectionName('ViewedNumericCustomers', sourceId)
    );
    await numericCollection.insertOne({ Id: 42, Name: 'Numeric customer' });
    await recordCompanyLog({
      eventId: 'viewed-numeric-row',
      companyId,
      category: 'advanced_activity',
      actionCode: 'data_record.detail_viewed',
      result: 'success',
      actor: { type: 'user', id: String(actor._id) },
      entity: { type: 'data_record', id: '42' },
      rowTable: 'ViewedNumericCustomers',
      context: { dataSource: { type: 'data_source', id: sourceId }, table: 'ViewedNumericCustomers' },
    });
    const numericResult = await getLogViewedRow({ companyId, id: 'viewed-numeric-row', canReadAdvancedActivity: true });
    assert.deepEqual(numericResult.fields, [{ label: 'Name', value: 'Numeric customer' }]);
    const otherCompany = await Company.create({ name: 'Other row company' });
    await assert.rejects(getLogViewedRow({ companyId: String(otherCompany._id), id: 'viewed-row-reconstruction', canReadAdvancedActivity: true }),
      (error: { status?: number }) => error.status === 404);
    await recordCompanyLog({
      eventId: 'expired-viewed-row',
      companyId,
      occurredAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      category: 'advanced_activity',
      actionCode: 'data_record.detail_viewed',
      result: 'success',
      actor: { type: 'user', id: String(actor._id) },
      entity: { type: 'data_record', id: 'row-secret-id' },
      rowTable: 'ViewedCustomers',
      context: { dataSource: { type: 'data_source', id: sourceId }, table: 'ViewedCustomers' },
    });
    await assert.rejects(getLogViewedRow({ companyId, id: 'expired-viewed-row', canReadAdvancedActivity: true }),
      (error: { status?: number }) => error.status === 410);
    await runLogRetention();
    const purgedRow = await tenantModels.LogEvent.findOne({ eventId: 'expired-viewed-row' }).lean();
    assert.equal(purgedRow?.entity?.id, undefined);
    assert.equal(purgedRow?.rowTable, undefined);
    await collection.deleteOne({ Id: 'row-secret-id' });
    await assert.rejects(getLogViewedRow({ companyId, id: 'viewed-row-reconstruction', canReadAdvancedActivity: true }),
      (error: { status?: number }) => error.status === 404);
  }

  const persisted = await tenantModels.LogEvent.findOne({ eventId }).lean().exec();
  const storedFilters = persisted?.changes.find(change => change.field === 'filters')?.after;
  assert.equal(typeof storedFilters, 'string');
  assert.match(String(storedFilters), /^log:v1:/);
  assert.deepEqual(JSON.parse(decryptLogName(String(storedFilters))), { customerName: 'Sensitive Customer Name' });
  assert.equal(JSON.stringify(persisted).includes('Sensitive Customer Name'), false);
  assert.equal(JSON.stringify(persisted).includes('password-sentinel'), false);
  assert.equal(JSON.stringify(persisted).includes('token-sentinel'), false);

  const hidden = await getLogPage({
    companyId: String(company._id),
    categories: ['advanced_activity'],
    canReadChanges: true,
    canReadResourceNames: true,
  });
  assert.equal(hidden.details, undefined);
  assert.notEqual(hidden.items.find(item => item.id === eventId)?.actor.name, actor.name);

  await assert.rejects(getLogChanges({
    companyId: String(company._id),
    id: eventId,
    page: 1,
    pageSize: 25,
    visibleCategories: ['advanced_activity'],
    canReadChanges: true,
  }), (error: { status?: number }) => error.status === 403);

  const authorized = await getLogPage({
    companyId: String(company._id),
    categories: ['advanced_activity'],
    canReadAdvancedActivity: true,
  });
  const item = authorized.items.find(candidate => candidate.id === eventId);
  const detail = authorized.details?.[eventId];
  assert.equal(item?.actor.name, actor.name);
  assert.equal(item?.entity?.label, 'Sensitive Invoice Report');
  assert.deepEqual(detail?.changes?.[0]?.after, { customerName: 'Sensitive Customer Name' });
  assert.equal(JSON.stringify(detail?.changes).includes('password-sentinel'), false);
  assert.equal(JSON.stringify(detail?.changes).includes('token-sentinel'), false);

  const detailWithoutAdvancedPermission = await getLogDetail({
    companyId: String(company._id),
    id: eventId,
    visibleCategories: ['advanced_activity'],
    canReadChanges: true,
    canReadResourceNames: true,
    canReadTraces: false,
    canRestore: false,
  });
  assert.equal(detailWithoutAdvancedPermission.changes, undefined);
  assert.notEqual(detailWithoutAdvancedPermission.item.actor.name, actor.name);

  const rowEventId = 'advanced-row-detail-sensitive';
  await recordCompanyLog({
    eventId: rowEventId,
    companyId: String(company._id),
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'data_record', id: 'sensitive-row-key', label: 'Sensitive Row Name' },
    context: {
      dataSource: { type: 'data_source', id: String(externalDb._id), label: 'Test source' },
      table: 'Sensitive table',
    },
  });
  const persistedRowEvent = await tenantModels.LogEvent.findOne({ eventId: rowEventId }).lean().exec();
  assert.match(persistedRowEvent?.entity?.id ?? '', /^log:v1:/);
  assert.equal(JSON.stringify(persistedRowEvent).includes('sensitive-row-key'), false);
  const authorizedRowDetail = await getLogDetail({
    companyId: String(company._id),
    id: rowEventId,
    visibleCategories: ['advanced_activity'],
    canReadChanges: false,
    canReadAdvancedActivity: true,
    canReadTraces: false,
    canRestore: false,
  });
  assert.equal(authorizedRowDetail.item.entity?.id, undefined);
  assert.equal(authorizedRowDetail.item.entity?.label, 'Sensitive Row Name');
});

test('all log records are stored in one collection per company and company reads are isolated', async () => {
  for (const model of Object.values(tenantModels)) {
    assert.equal(model.collection.name, 'logs');
  }
  await tenantModels.LogEvent.init();
  const dedicatedNames = [
    'logs',
    'log_events',
    'log_changes',
    'log_retention_settings',
    'log_restore_previews',
    'internal_log_events',
  ];
  for (const connection of [mongoose.connection, tenantConnection]) {
    const collections = await connection.db!.listCollections({}, { nameOnly: true }).toArray();
    assert.deepEqual(
      collections.map(collection => collection.name).filter(name => dedicatedNames.includes(name)),
      connection === tenantConnection ? ['logs'] : []
    );
  }
  const otherCompany = await Company.create({ name: 'Isolated audit company' });
  const page = await getLogPage({
    companyId: String(otherCompany._id),
    categories: ['parameters', 'users'],
  });
  assert.equal(page.total, 0);
});

test('expired or empty events do not advertise details', async () => {
  const { models } = await getCompanyLogModels(String(company._id));
  const expiredId = 'expired-trace-test';
  await models.LogEvent.create({
    eventId: expiredId,
    companyId: String(company._id),
    occurredAt: new Date(Date.now() - 46 * 24 * 60 * 60 * 1000),
    category: 'activity_records',
    actionCode: 'http.server_error',
    result: 'failure',
    actor: { type: 'system' },
    changeCount: 0,
    fields: [],
    traces: ['expired trace sentinel'],
  });
  const emptyId = 'empty-detail-test';
  await models.LogEvent.create({
    eventId: emptyId,
    companyId: String(company._id),
    occurredAt: new Date(),
    category: 'activity_records',
    actionCode: 'authorization.request.granted',
    result: 'success',
    actor: { type: 'system' },
    changeCount: 0,
    fields: [],
  });

  const page = await getLogPage({ companyId: String(company._id), categories: ['activity_records'] });
  assert.equal(page.items.find(item => item.id === expiredId)?.hasTraces, false);
  assert.equal(page.items.find(item => item.id === emptyId)?.hasDetails, false);
  const expiredDetail = await getLogDetail({
    companyId: String(company._id),
    id: expiredId,
    canReadChanges: true,
    canReadTraces: true,
    canRestore: false,
  });
  assert.equal(expiredDetail.detailStatus, 'purged');
  assert.equal(expiredDetail.traces, undefined);
  const emptyDetail = await getLogDetail({
    companyId: String(company._id),
    id: emptyId,
    canReadChanges: true,
    canReadTraces: true,
    canRestore: false,
  });
  assert.equal(emptyDetail.detailStatus, 'not_applicable');
  const before = await models.LogEvent.findOne({ eventId: expiredId }).lean().exec();
  assert.ok(before?.traces?.length);
  await runLogRetention(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));
  const after = await models.LogEvent.findOne({ eventId: expiredId }).lean().exec();
  assert.ok(after?.detailsPurgedAt);
  assert.equal(after?.traces, undefined);
});

test('logins without an attributable company and request middleware do not create audit events', async context => {
  const bcrypt = (await import('bcryptjs')).default;
  const { loginLocal } = await import('../controllers/authController.js');
  const { createRequireAuth } = await import('../middlewares/requireAuth.js');
  const { signSession } = await import('../utils/sessionToken.js');
  const { requireCompanyPermission } = await import('../middlewares/authorization.js');

  const password = 'Q7!river-Lamp-84';
  const loginUser = await User.create({
    name: 'Logger Login Actor',
    email: 'logger-login@example.test',
    passwordHash: await bcrypt.hash(password, 4),
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const invokeLogin = (attemptedPassword: string, requestId: string, email = loginUser.email) =>
    new Promise<unknown>((resolve, reject) => {
      const req = {
        validated: { body: { email, password: attemptedPassword } },
        headers: {},
        secure: false,
      };
      const res = {
        locals: { requestId },
        cookie: () => undefined,
        json: resolve,
      };
      loginLocal(req as never, res as never, reject);
    });

  await invokeLogin(password, 'login-granted-test');
  await assert.rejects(
    invokeLogin('wrong-password', 'login-denied-test'),
    (error: { status?: number }) => error.status === 401
  );
  await assert.rejects(
    invokeLogin('wrong-password', 'login-unknown-test', 'unknown-account@example.test'),
    (error: { status?: number }) => error.status === 401
  );

  const session = {
    user: {
      id: String(loginUser._id),
      email: loginUser.email,
      name: loginUser.name,
      companyIds: [],
      provider: 'local',
    },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    provider: 'local',
  };
  const requireAuth = createRequireAuth(async () => ({ companyIds: [] }));
  const deniedSessionResponse: {
    locals: { requestId: string };
    statusCode?: number;
    status: (code: number) => unknown;
    json: () => void;
  } = {
    locals: { requestId: 'session-denied-test' },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json() {},
  };
  let sessionNextCalled = false;
  await requireAuth({ cookies: {}, headers: {} } as never, deniedSessionResponse as never, () => {
    sessionNextCalled = true;
  });
  assert.equal(deniedSessionResponse.statusCode, 401);
  assert.equal(sessionNextCalled, false);

  let denyAuthorization = false;
  context.mock.method(companyAuthorizationFacade, 'authorize', async () => {
    if (denyAuthorization) throw Object.assign(new Error('forbidden'), { status: 403 });
    return { companyId: String(company._id) };
  });
  const permissionMiddleware = requireCompanyPermission('virtual_parameter', 'read', async () => ({
    kind: 'company',
    companyId: String(company._id),
  }));
  const authorizeRequest = (requestId: string) =>
    new Promise<unknown>(resolve => {
      const req = {
        authSession: { user: { id: String(actor._id), companyIds: [String(company._id)] } },
        baseUrl: '/virtual-parameters',
        path: '/',
        params: {},
        query: {},
        body: {},
      };
      const res = { locals: { requestId } };
      permissionMiddleware(req as never, res as never, (error?: unknown) => resolve(error));
    });
  assert.equal(await authorizeRequest('authorization-granted-test'), undefined);
  denyAuthorization = true;
  assert.equal(
    ((await authorizeRequest('authorization-denied-test')) as { status?: number }).status,
    403
  );

  const centralEvents = await mongoose.connection.collection('logs').countDocuments({
    correlationId: { $in: ['login-granted-test', 'login-denied-test', 'login-unknown-test', 'session-denied-test'] },
  });
  assert.equal(centralEvents, 0);
  const companyEvents = await tenantModels.LogEvent.find({
    correlationId: { $in: ['login-granted-test', 'login-denied-test', 'login-unknown-test', 'session-denied-test', 'authorization-granted-test', 'authorization-denied-test'] },
  })
    .lean()
    .exec();
  assert.deepEqual(companyEvents, []);
});

test('user activity is stored once in each company with a current membership', async () => {
  const bcrypt = (await import('bcryptjs')).default;
  const { loginWithPassword } = await import('../services/authService.js');
  const accountCompany = await Company.create({
    name: 'Multi-business account company',
    businesses: [{ name: 'North business' }, { name: 'South business' }],
  });
  const companyId = String(accountCompany._id);
  const { models: accountModels } = await getCompanyLogModels(companyId);
  const uniqueUser = await User.create({
    name: 'Unique Scope User',
    email: 'unique-scope@example.test',
    passwordHash: await bcrypt.hash('unique-scope-password', 4),
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  await AuthorizationAssignment.create({
    userId: uniqueUser._id,
    companyId: accountCompany._id,
    roleKey: 'employee',
  });

  const successfulLogin = await loginWithPassword({ email: uniqueUser.email, password: 'unique-scope-password' });
  assert.ok(successfulLogin.session);
  await waitForLogEventCount({
    category: 'users',
    actionCode: 'auth.login.succeeded',
    'entity.id': String(uniqueUser._id),
  }, 1, accountModels.LogEvent);
  assert.equal(await accountModels.LogEvent.countDocuments({
    category: 'users',
    actionCode: 'auth.login.succeeded',
    'entity.id': String(uniqueUser._id),
  }), 1, 'multiple businesses share one company-level event');

  await assert.rejects(loginWithPassword({ email: uniqueUser.email, password: 'wrong-password' }));
  let uniqueEvent = null;
  const deadline = Date.now() + 1_000;
  while (!uniqueEvent && Date.now() < deadline) {
    uniqueEvent = await accountModels.LogEvent.findOne({
      category: 'users',
      actionCode: 'auth.login.failed',
      'entity.id': String(uniqueUser._id),
    }).lean().exec();
    if (!uniqueEvent) await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.ok(uniqueEvent);
  assert.equal(uniqueEvent.companyId, companyId);
  assert.equal(uniqueEvent.result, 'failure');

  const ambiguousUser = await User.create({
    name: 'Ambiguous Scope User',
    email: 'ambiguous-scope@example.test',
    passwordHash: await bcrypt.hash('ambiguous-scope-password', 4),
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const secondCompany = await Company.create({ name: 'Second audit scope company' });
  await AuthorizationAssignment.create([
    { userId: ambiguousUser._id, companyId: company._id, roleKey: 'employee' },
    { userId: ambiguousUser._id, companyId: secondCompany._id, roleKey: 'employee' },
  ]);

  await assert.rejects(loginWithPassword({ email: ambiguousUser.email, password: 'wrong-password' }));
  const failedLoginEvent = {
    category: 'users',
    actionCode: 'auth.login.failed',
    'entity.id': String(ambiguousUser._id),
  };
  await waitForLogEventCount(failedLoginEvent, 1, tenantModels.LogEvent);
  const secondTenantModels = getLogModels(getTenantConnection(defaultTenantDbName(String(secondCompany._id))));
  await waitForLogEventCount(failedLoginEvent, 1, secondTenantModels.LogEvent);
  assert.equal(await tenantModels.LogEvent.countDocuments(failedLoginEvent), 1);
  assert.equal(await secondTenantModels.LogEvent.countDocuments(failedLoginEvent), 1);
  assert.equal(await mongoose.connection.collection('logs').countDocuments({ 'entity.id': String(ambiguousUser._id) }), 0);
});

test('confirmed password changes, password resets and explicit logout create user activity events', async () => {
  const bcrypt = (await import('bcryptjs')).default;
  const { changePassword, issuePasswordReset, resetPassword } = await import('../services/passwordResetService.js');
  const { updateAccountName } = await import('../services/authService.js');
  const { setMailTransport } = await import('../utils/mailer.js');
  const { logout } = await import('../controllers/authController.js');
  const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
  const { signSession } = await import('../utils/sessionToken.js');
  const initialPassword = 'temporary-password';
  const user = await User.create({
    name: 'Password Audit User',
    email: 'password-audit@example.test',
    passwordHash: await bcrypt.hash(initialPassword, 4),
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const userId = String(user._id);
  await AuthorizationAssignment.create({
    userId: user._id,
    companyId: company._id,
    roleKey: 'employee',
    actorId: actor._id,
  });
  await updateAccountName(userId, 'Renamed Password Audit User');
  await waitForLogEventCount({ category: 'users', actionCode: 'managed_user.updated', 'entity.id': userId }, 1);
  await updateAccountName(userId, 'Renamed Password Audit User');
  assert.equal(await tenantModels.LogEvent.countDocuments({
    category: 'users', actionCode: 'managed_user.updated', 'entity.id': userId,
  }).exec(), 1, 'a no-op name update creates no second event');
  const mail: string[] = [];
  setMailTransport(async message => { mail.push(message.text); });
  try {
    await changePassword(userId, initialPassword, 'Q7!river-Lamp-84');
    await waitForLogEventCount({ category: 'users', actionCode: 'auth.password.changed', 'entity.id': userId }, 1);

    assert.equal(await issuePasswordReset(userId), true);
    const resetToken = /#token=([A-Za-z0-9_-]{43})/.exec(mail[1] ?? '')?.[1];
    assert.ok(resetToken);
    await resetPassword(resetToken, 'Q8!river-Lamp-85');
    await waitForLogEventCount({ category: 'users', actionCode: 'auth.password.reset', 'entity.id': userId }, 1);

    const session: AuthSession = {
      user: {
        id: userId,
        email: user.email,
        name: user.name,
        companyIds: [String(company._id)],
        provider: 'local',
      },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      provider: 'local',
    };
    const response = await new Promise<unknown>((resolve, reject) => {
      const res = {
        locals: { requestId: 'explicit-logout-audit' },
        clearCookie: () => res,
        json: resolve,
      };
      logout({
        cookies: { [SESSION_COOKIE_NAME]: signSession(session) },
        secure: false,
        headers: {},
      } as never, res as never, reject);
    });
    assert.deepEqual(response, { ok: true });
    await waitForLogEventCount({
      category: 'users',
      actionCode: 'auth.logout',
      correlationId: 'explicit-logout-audit',
      'entity.id': userId,
    }, 1);
  } finally {
    setMailTransport(null);
  }

  const events = await tenantModels.LogEvent.find({ 'entity.id': userId, category: 'users' }).lean().exec();
  assert.deepEqual(events.map(event => event.actionCode).sort(), [
    'auth.logout',
    'auth.password.changed',
    'auth.password.reset',
    'managed_user.updated',
  ]);
  const serializedEvents = JSON.stringify(events);
  assert.equal(serializedEvents.includes(initialPassword), false);
  assert.equal(serializedEvents.includes('Q7!river-Lamp-84'), false);
  assert.equal(serializedEvents.includes('Q8!river-Lamp-85'), false);
});

test('email verification creates one user event after a known company account is verified', async () => {
  const bcrypt = (await import('bcryptjs')).default;
  const { issueVerificationEmail, verifyEmailToken } = await import('../services/emailVerificationService.js');
  const { setMailTransport } = await import('../utils/mailer.js');
  const user = await User.create({
    name: 'Email Verification Audit User',
    email: 'email-verification-audit@example.test',
    passwordHash: await bcrypt.hash('verification-password', 4),
    provider: 'local',
    emailVerified: false,
    companyIds: [],
  });
  const userId = String(user._id);
  await AuthorizationAssignment.create({
    userId: user._id,
    companyId: company._id,
    roleKey: 'employee',
    actorId: actor._id,
  });
  let emailText = '';
  setMailTransport(async message => { emailText = message.text; });
  try {
    assert.equal(await issueVerificationEmail(userId), true);
    const token = /#token=([A-Za-z0-9_-]{43})/.exec(emailText)?.[1];
    assert.ok(token);
    await verifyEmailToken(token);
    await waitForLogEventCount({
      category: 'users',
      actionCode: 'managed_user.email.verified',
      'entity.id': userId,
    }, 1);
    const event = await tenantModels.LogEvent.findOne({
      category: 'users',
      actionCode: 'managed_user.email.verified',
      'entity.id': userId,
    }).lean().exec();
    assert.equal(event?.result, 'success');
  } finally {
    setMailTransport(null);
  }
});

test('every allowed log entity type has an explicit Spanish label in server i18n', async () => {
  const { getServerTexts } = await import('../i18n/index.js');
  const labels = getServerTexts('es').LOG_ENTITY_TYPE_LABELS as Record<string, string>;
  for (const entityType of [...getAllowedLogEntityTypes(), 'data_record', 'log']) {
    assert.ok(labels[entityType]?.trim(), `Missing LOG_ENTITY_TYPE_LABELS entry for ${entityType}`);
  }
});

test('custom company roles log create, diffed update, and delete while skipping no-op updates and 409 deletes', async () => {
  const authService = await import('../services/authorizationService.js');
  const roleAdmin = await User.create({
    name: 'Role Audit Admin',
    email: 'role-audit-admin@example.test',
    passwordHash: 'test-hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const roleAdminId = String(roleAdmin._id);
  const roleOrg = await Organization.create({ name: 'Role Audit Org', ownerUserId: roleAdmin._id });
  const roleCompany = await Company.create({ name: 'Role Audit Company', organizationId: roleOrg._id });
  const roleCompanyId = String(roleCompany._id);
  const roleMember = await User.create({
    name: 'Role Audit Member',
    email: 'role-audit-member@example.test',
    passwordHash: 'test-hash',
    provider: 'local',
    emailVerified: true,
    organizationId: roleOrg._id,
    companyIds: [],
  });
  await authService.seedOrganizationRoles(roleOrg._id as Types.ObjectId);
  await AuthorizationPolicy.create({
    organizationId: roleOrg._id,
    revision: 1,
    updatedAt: new Date(),
    updatedBy: roleAdminId,
    grants: [
      { roleKey: 'admin', resourceKey: 'company_membership', actionKey: 'update' },
      { roleKey: 'admin', resourceKey: 'report', actionKey: 'read' },
      { roleKey: 'admin', resourceKey: 'report', actionKey: 'run' },
    ],
    history: [],
  });
  await AuthorizationAssignment.create({
    userId: roleAdmin._id,
    companyId: roleCompany._id,
    roleKey: 'admin',
    actorId: roleAdmin._id,
  });

  const { models } = await getCompanyLogModels(roleCompanyId);
  const created = await authService.createCompanyRole(roleAdminId, roleCompanyId, 'Analista Secreto', [
    { resourceKey: 'report', actionKey: 'read' },
  ]);
  await waitForLogEventCount({ companyId: roleCompanyId, actionCode: 'company_role.created' }, 1, models.LogEvent);

  // No-op update must not emit a second event.
  await authService.updateCompanyRole(roleAdminId, roleCompanyId, created.key, 'Analista Secreto', [
    { resourceKey: 'report', actionKey: 'read' },
  ]);
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(await models.LogEvent.countDocuments({ companyId: roleCompanyId, actionCode: 'company_role.updated' }), 0);

  // Effective update logs diffed name and grant.
  await authService.updateCompanyRole(roleAdminId, roleCompanyId, created.key, 'Analista Senior', [
    { resourceKey: 'report', actionKey: 'read' },
    { resourceKey: 'report', actionKey: 'run' },
  ]);
  await waitForLogEventCount({ companyId: roleCompanyId, actionCode: 'company_role.updated' }, 1, models.LogEvent);

  // Assigned role delete fails with 409 and must not emit delete event.
  const assignment = await AuthorizationAssignment.create({
    userId: roleMember._id,
    companyId: roleCompany._id,
    roleKey: created.key,
    actorId: roleAdmin._id,
  });
  await assert.rejects(
    authService.deleteCompanyRole(roleAdminId, roleCompanyId, created.key),
    (error: { status?: number }) => error.status === 409
  );
  assert.equal(await models.LogEvent.countDocuments({ companyId: roleCompanyId, actionCode: 'company_role.deleted' }), 0);

  // Removing assignment allows delete and emits delete event.
  await AuthorizationAssignment.deleteOne({ _id: assignment._id });
  await authService.deleteCompanyRole(roleAdminId, roleCompanyId, created.key);
  await waitForLogEventCount({ companyId: roleCompanyId, actionCode: 'company_role.deleted' }, 1, models.LogEvent);

  // Redaction: without read_resource_names, encrypted role name is not leaked.
  const redacted = await getLogPage({
    companyId: roleCompanyId,
    categories: ['roles'],
    canReadResourceNames: false,
    canReadChanges: true,
    lang: 'es',
  });
  assert.equal(redacted.items.length, 3);
  assert.equal(JSON.stringify(redacted).includes('Analista Secreto'), false);
  assert.equal(JSON.stringify(redacted).includes('Analista Senior'), false);
  assert.ok(redacted.items.every(item => item.entity?.label === 'Rol personalizado'));

  // Authorized read exposes role names.
  const named = await getLogPage({
    companyId: roleCompanyId,
    categories: ['roles'],
    canReadResourceNames: true,
    canReadChanges: true,
    lang: 'es',
  });
  assert.ok(named.items.some(item => item.entity?.label === 'Analista Senior'));
});

test('getLogPage marks data_record.detail_viewed as unavailable when row is missing, legacy, or purged', async () => {
  const viewCompany = await Company.create({ name: 'Viewed Row Availability Company' });
  const viewCompanyId = String(viewCompany._id);
  await Company.updateOne({ _id: viewCompany._id }, { $set: { dataDbName: defaultTenantDbName(viewCompanyId) } });
  const viewActor = await User.create({
    name: 'Viewed Row Actor',
    email: 'viewed-row-availability@example.test',
    passwordHash: 'test-hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const source = await ExternalDb.create({
    companyId: viewCompany._id,
    name: 'Viewed Row Source',
    endpointUrl: 'https://example.test/availability',
    tables: [{
      name: 'AvailCustomers',
      params: [
        { name: 'Id', type: 'string', isKey: true, visible: true },
        { name: 'Name', type: 'string', visible: true },
      ],
    }, {
      name: 'AvailNumeric',
      params: [
        { name: 'Id', type: 'number', isKey: true, visible: true },
        { name: 'Name', type: 'string', visible: true },
      ],
    }],
  });
  const sourceId = String(source._id);
  const tenantConn = getTenantConnection(defaultTenantDbName(viewCompanyId));
  await tenantConn.asPromise();
  const strModel = DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConn,
    DynamicModelRegistry.getInstance().getCollectionName('AvailCustomers', sourceId),
    source.tables[0].params
  );
  const numModel = DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConn,
    DynamicModelRegistry.getInstance().getCollectionName('AvailNumeric', sourceId),
    source.tables[1].params
  );
  await strModel.create({ Id: 'alive-1', Name: 'Cliente Vivo' });
  await numModel.create({ Id: 42, Name: 'Cliente Numérico' });

  await recordCompanyLog({
    eventId: 'view-alive-str',
    companyId: viewCompanyId,
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: String(viewActor._id) },
    entity: { type: 'data_record', id: 'alive-1' },
    rowTable: 'AvailCustomers',
    context: { dataSource: { type: 'data_source', id: sourceId }, table: 'AvailCustomers' },
  });
  await recordCompanyLog({
    eventId: 'view-alive-num',
    companyId: viewCompanyId,
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: String(viewActor._id) },
    entity: { type: 'data_record', id: '42' },
    rowTable: 'AvailNumeric',
    context: { dataSource: { type: 'data_source', id: sourceId }, table: 'AvailNumeric' },
  });
  await recordCompanyLog({
    eventId: 'view-deleted-row',
    companyId: viewCompanyId,
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: String(viewActor._id) },
    entity: { type: 'data_record', id: 'deleted-999' },
    rowTable: 'AvailCustomers',
    context: { dataSource: { type: 'data_source', id: sourceId }, table: 'AvailCustomers' },
  });
  await recordCompanyLog({
    eventId: 'view-purged-row',
    companyId: viewCompanyId,
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: String(viewActor._id) },
    entity: { type: 'data_record', id: 'alive-1' },
    rowTable: 'AvailCustomers',
    context: { dataSource: { type: 'data_source', id: sourceId }, table: 'AvailCustomers' },
  });
  const { models } = await getCompanyLogModels(viewCompanyId);
  await models.LogEvent.collection.updateOne(
    { eventId: 'view-purged-row' },
    { $set: { detailsPurgedAt: new Date() } }
  );
  await models.LogEvent.collection.insertOne({
    recordType: 'company_event',
    eventId: 'view-legacy-plain-id',
    companyId: viewCompanyId,
    occurredAt: new Date(),
    category: 'advanced_activity',
    actionCode: 'data_record.detail_viewed',
    result: 'success',
    actor: { type: 'user', id: String(viewActor._id) },
    entity: { type: 'data_record', id: 'plain-unencrypted-id' },
    context: { dataSource: { type: 'data_source', id: sourceId }, table: 'AvailCustomers' },
    bulk: false,
    changeCount: 0,
    fields: [],
    changes: [],
  });

  const page = await getLogPage({
    companyId: viewCompanyId,
    categories: ['advanced_activity'],
    canReadAdvancedActivity: true,
    canReadResourceNames: true,
    lang: 'es',
  });
  const byId = new Map(page.items.map(item => [item.id, item.hasDetails]));
  assert.equal(byId.get('view-alive-str'), true);
  assert.equal(byId.get('view-alive-num'), true);
  assert.equal(byId.get('view-deleted-row'), false);
  assert.equal(byId.get('view-purged-row'), false);
  assert.equal(byId.get('view-legacy-plain-id'), false);
});

test('audits A1 org-wide policy/delete fan-out, category_renamed, data_record single-row batch, and redacted data_source config', async context => {
  const authorization = await import('../services/authorizationService.js');
  const { renameVirtualParameterCategory, updateDataViewerParameterBatch } = await import(
    '../services/virtualParamService.js'
  );
  const { dataSourceConfigurationLog } = await import('../services/dataSourceActivityService.js');

  const owner = await User.create({
    name: 'Audit Fanout Owner',
    email: 'audit-fanout-owner@example.test',
    passwordHash: 'hash',
    provider: 'local',
    emailVerified: true,
    companyIds: [],
  });
  const org = await Organization.create({ name: 'Audit Fanout Org', ownerUserId: owner._id });
  const [compA, compB] = await Company.create([
    { name: 'Fanout Company A', organizationId: org._id },
    { name: 'Fanout Company B', organizationId: org._id },
  ]);
  await Company.updateOne({ _id: compA._id }, { $set: { dataDbName: defaultTenantDbName(String(compA._id)) } }).exec();
  await Company.updateOne({ _id: compB._id }, { $set: { dataDbName: defaultTenantDbName(String(compB._id)) } }).exec();
  await User.updateOne({ _id: owner._id }, { $set: { organizationId: org._id } }).exec();
  await AuthorizationAssignment.create([
    { userId: owner._id, companyId: compA._id, roleKey: 'admin', actorId: owner._id },
    { userId: owner._id, companyId: compB._id, roleKey: 'admin', actorId: owner._id },
  ]);

  const dbA = await ExternalDb.create({
    name: 'Fanout Source A',
    companyId: compA._id,
    endpointUrl: 'https://example.test/fanout-a',
    typeOfOrigin: 'quickbooks_desktop',
    tables: [
      {
        name: 'Customer',
        params: [
          { name: 'Id', type: 'string', isKey: true },
          { name: 'Name', type: 'string' },
        ],
      },
    ],
  });
  const tenantConnA = getTenantConnection(defaultTenantDbName(String(compA._id)));
  await tenantConnA.asPromise();
  const dataModelA = DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConnA,
    DynamicModelRegistry.getInstance().getCollectionName('Customer', String(dbA._id)),
    dbA.tables[0].params
  );
  await dataModelA.create({ Id: 'ROW-100', Name: 'Cliente Cien' });

  const categoryParam = await createVirtualParam(
    {
      externalDbId: String(dbA._id),
      tableName: 'Customer',
      name: 'segment',
      parameterType: 'category',
      categories: ['VIP', 'Standard'],
      populationMethod: 'manual',
    },
    undefined,
    { actorId: String(owner._id) }
  );

  context.after(async () => {
    await ExternalDb.deleteOne({ _id: dbA._id }).exec();
    if (await Company.exists({ _id: compA._id })) {
      await companyService.deleteCompany(String(compA._id), String(owner._id));
    }
    if (await Company.exists({ _id: compB._id })) {
      await companyService.deleteCompany(String(compB._id), String(owner._id));
    }
  });

  // 1. A1: updatePolicy emits authorization.policy.updated to BOTH compA and compB; 0-op emits none
  const policyA = await authorization.getPolicyResponse(String(compA._id));
  await authorization.updatePolicy(String(owner._id), String(compA._id), policyA.revision, policyA.grants);
  const { models: modelsA } = await getCompanyLogModels(String(compA._id));
  const { models: modelsB } = await getCompanyLogModels(String(compB._id));
  assert.equal(
    await modelsA.LogEvent.countDocuments({ actionCode: 'authorization.policy.updated' }).exec(),
    0
  );

  const policyAfter = await authorization.updatePolicy(String(owner._id), String(compA._id), policyA.revision, [
    ...policyA.grants,
    { roleKey: 'analyst', resourceKey: 'report', actionKey: 'export' },
  ]);
  assert.ok(policyAfter.revision > policyA.revision);
  await waitForLogEventCount({ actionCode: 'authorization.policy.updated' }, 1, modelsA.LogEvent);
  await waitForLogEventCount({ actionCode: 'authorization.policy.updated' }, 1, modelsB.LogEvent);

  // 2. renameVirtualParameterCategory emits virtual_parameter.category_renamed with category + context.dataSource
  await renameVirtualParameterCategory(
    String(categoryParam._id),
    { oldValue: 'VIP', newValue: 'Enterprise', expectedRevision: Number((categoryParam as { revision?: number }).revision ?? 0) },
    'es',
    { actorId: String(owner._id) }
  );
  await waitForLogEventCount({ actionCode: 'virtual_parameter.category_renamed' }, 1, modelsA.LogEvent);
  const renameEvent = await modelsA.LogEvent.findOne({ actionCode: 'virtual_parameter.category_renamed' })
    .lean()
    .exec();
  assert.ok(renameEvent);
  assert.equal(String((renameEvent.context as { dataSource?: { id?: string } })?.dataSource?.id), String(dbA._id));
  assert.ok((renameEvent.changes as Array<{ field?: string }>)?.some(c => c.field === 'category'));

  // 3. Single-row updateDataViewerParameterBatch logs under data_record entity cleanly inside tenant tx
  await updateDataViewerParameterBatch(
    String(dbA._id),
    'Customer',
    String(categoryParam._id),
    { recordIds: ['ROW-100'], value: 'Enterprise' },
    'es',
    { actorId: String(owner._id) }
  );
  await waitForLogEventCount({ actionCode: 'data_record.updated', category: 'data' }, 1, modelsA.LogEvent);
  const rowUpdateEvent = await modelsA.LogEvent.findOne({
    actionCode: 'data_record.updated',
    category: 'data',
  })
    .lean()
    .exec();
  assert.equal((rowUpdateEvent?.entity as { type?: string })?.type, 'data_record');

  // 4. Redacted endpointUrl & auth in dataSourceConfigurationLog persist without exposing secret values
  const dsConfigPayload = dataSourceConfigurationLog({
    externalDbId: String(dbA._id),
    externalDbName: 'Fanout Source A',
    companyId: String(compA._id),
    executedBy: String(owner._id),
    changedFields: ['endpointUrl', 'auth', 'homeCurrency'],
    changes: [
      { field: 'endpointUrl', before: 'https://old.secret/db', after: 'https://new.secret/db' },
      { field: 'auth', before: { user: 'a' }, after: { user: 'b', pass: 'secret' } },
      { field: 'homeCurrency', before: 'CRC', after: 'USD' },
    ],
  });
  assert.ok(dsConfigPayload);
  await recordCompanyLog(dsConfigPayload);
  const dsLog = await modelsA.LogEvent.findOne({ actionCode: 'data_source.configuration.updated' }).lean().exec();
  assert.ok(dsLog);
  const endpointChange = (dsLog.changes as Array<{ field?: string; before?: unknown; after?: unknown }>).find(
    c => c.field === 'endpointUrl'
  );
  assert.equal(endpointChange?.before, undefined);
  assert.equal(endpointChange?.after, true);

  // 5. A1: deleting compB fans out company.deleted into surviving sibling compA
  await companyService.deleteCompany(String(compB._id), String(owner._id));
  await waitForLogEventCount({ actionCode: 'company.deleted', 'entity.id': String(compB._id) }, 1, modelsA.LogEvent);
});

test('log persistence and legacy projection never expose page or pageSize in report filters', async () => {
  const companyId = String(company._id);
  const directEventId = 'report-filters-omit-pagination-write';
  await recordCompanyLog({
    eventId: directEventId,
    companyId,
    category: 'advanced_activity',
    actionCode: 'report.query.executed',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'report', id: 'invoices', label: 'Facturas' },
    changes: [
      { id: 'filters', field: 'filters', after: { currency: 'CRC', page: 10, pageSize: 50 } },
    ],
  });
  const persistedDirect = await tenantModels.LogEvent.findOne({ eventId: directEventId }).lean().exec();
  const storedDirectFilters = persistedDirect?.changes.find(change => change.field === 'filters')?.after;
  assert.deepEqual(JSON.parse(decryptLogName(String(storedDirectFilters))), { currency: 'CRC' });

  const legacyEventId = 'report-filters-omit-pagination-legacy-read';
  await tenantModels.LogEvent.create({
    eventId: legacyEventId,
    companyId,
    occurredAt: new Date(),
    category: 'advanced_activity',
    actionCode: 'report.query.executed',
    result: 'success',
    actor: { type: 'user', id: String(actor._id) },
    entity: { type: 'report', id: 'invoices', label: encryptLogName('Facturas') },
    changeCount: 1,
    fields: ['filters'],
    changes: [
      {
        index: 0,
        id: 'filters',
        field: 'filters',
        after: encryptLogName(JSON.stringify({ currency: 'USD', page: 10, pageSize: 50 })),
      },
    ],
  });
  const legacyDetail = await getLogDetail({
    companyId,
    id: legacyEventId,
    visibleCategories: ['advanced_activity'],
    canReadChanges: true,
    canReadAdvancedActivity: true,
    canReadResourceNames: true,
    canReadTraces: false,
    canRestore: false,
  });
  assert.deepEqual(legacyDetail.changes?.[0]?.after, { currency: 'USD' });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { setTimeout as delay } from 'node:timers/promises';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { getInterruptedSyncRunStatus } from '../utils/syncRunRecovery.js';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
const ExternalDb = (await import('../models/externalDbModel.js')).default;
const { Company } = await import('../models/companyModel.js');
const { MultiDbManager } = await import('../utils/multiDbManager.js');
const { getCompanyLogModels } = await import('../services/logService.js');
const { SyncRun } = await import('../models/syncRunModel.js');
const {
  createSyncRun,
  failSyncRun,
  finalizeSyncRun,
  getSyncRunDetail,
  getSyncTableRows,
  prepareTableRetry,
  recordInsertedRows,
  startTableAttempt,
  updateTableProgress,
} = await import('../services/syncRunService.js');

test('interrupted run is failed when no table completed', () => {
  assert.equal(
    getInterruptedSyncRunStatus([{ status: 'loading' }, { status: 'pending' }], 2),
    'failed'
  );
});

test('interrupted run is partial when completed tables coexist with unfinished tables', () => {
  assert.equal(
    getInterruptedSyncRunStatus([{ status: 'completed' }, { status: 'writing' }], 2),
    'partially_completed'
  );
});

test('interrupted finalization stays completed when every table already completed', () => {
  assert.equal(
    getInterruptedSyncRunStatus([{ status: 'completed' }, { status: 'completed' }], 2),
    'completed'
  );
});

test('a successful table retry clears current errors, preserves attempts, and updates the run', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  const companyId = new mongoose.Types.ObjectId().toString();
  let createdRunId: string | undefined;
  t.after(async () => {
    try {
      if (createdRunId) {
        await failSyncRun(createdRunId, companyId, 'Test cleanup');
      }
    } finally {
      await MultiDbManager.getInstance().closeAll();
      await mongoose.disconnect();
      await mongo.stop();
      if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
      else process.env.TENANT_CLUSTER_URI = previousTenantUri;
    }
  });
  await mongoose.connect(mongo.getUri(), { dbName: 'sync_run_recovery' });
  await Company.create({ _id: companyId, name: 'Sync recovery company' });

  const externalDbId = new mongoose.Types.ObjectId().toString();
  const { id: runId } = await createSyncRun({
    externalDbId,
    companyId,
    tableNames: ['Customer', 'Invoice'],
    trigger: 'manual',
  });
  createdRunId = runId;
  const update = (tableName: string, attempt: number, status: 'failed' | 'completed') =>
    updateTableProgress({
      runId,
      companyId,
      tableName,
      attempt,
      status,
      ...(status === 'failed'
        ? { errorMessage: `Could not load ${tableName}`, errorCode: 'ORIGIN_ERROR' }
        : {}),
    });

  for (const tableName of ['Customer', 'Invoice']) {
    const attempt = await startTableAttempt(runId, companyId, tableName);
    await update(tableName, attempt, 'failed');
  }
  await finalizeSyncRun(runId, companyId, 'Previous run error');

  const customerRetry = await prepareTableRetry(runId, companyId, 'Customer');
  const retrying = await getSyncRunDetail(runId, companyId);
  assert.equal(retrying.completedAt, undefined);
  assert.equal(retrying.errorSummary, undefined);
  assert.equal(retrying.tables[0].completedAt, undefined);
  await update('Customer', customerRetry.attempt, 'completed');
  const partial = await finalizeSyncRun(runId, companyId);
  assert.equal(partial.status, 'partially_completed');
  const { models } = await getCompanyLogModels(companyId);
  const auditFilter = { actionCode: 'data_source.sync.partially_completed', 'entity.id': runId };
  let auditCount = await models.LogEvent.countDocuments(auditFilter);
  for (let attempt = 0; auditCount < 1 && attempt < 40; attempt += 1) {
    await delay(25);
    auditCount = await models.LogEvent.countDocuments(auditFilter);
  }
  assert.equal(auditCount, 1);
  assert.equal(partial.errorSummary, 'Falló 1 tabla');

  const partialDetail = await getSyncRunDetail(runId, companyId);
  assert.equal(partialDetail.tables[0].errorMessage, undefined);
  assert.equal(partialDetail.tables[0].attempts?.[0].errorMessage, 'Could not load Customer');
  assert.equal(partialDetail.tables[1].errorMessage, 'Could not load Invoice');
  const persisted = await SyncRun.findById(runId).orFail();
  assert.equal(persisted.tables[0].errorMessage, undefined);
  assert.equal(persisted.tables[0].errorCode, undefined);

  const invoiceRetry = await prepareTableRetry(runId, companyId, 'Invoice');
  await update('Invoice', invoiceRetry.attempt, 'completed');
  const completed = await finalizeSyncRun(runId, companyId);
  assert.equal(completed.status, 'completed');
  assert.equal(completed.errorSummary, undefined);
  const completionAuditFilter = { actionCode: 'data_source.sync.completed', 'entity.id': runId };
  let completionAuditCount = await models.LogEvent.countDocuments(completionAuditFilter);
  for (let attempt = 0; completionAuditCount < 1 && attempt < 40; attempt += 1) {
    await delay(25);
    completionAuditCount = await models.LogEvent.countDocuments(completionAuditFilter);
  }
  assert.equal(completionAuditCount, 1);
  const completedRun = await SyncRun.findById(runId).orFail();
  assert.equal(completedRun.errorSummary, undefined);
});

test('sync row snapshots expose inserted rows and row-change counters', async t => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  const companyId = new mongoose.Types.ObjectId().toString();
  const externalDbId = new mongoose.Types.ObjectId().toString();
  let createdRunId: string | undefined;
  t.after(async () => {
    try {
      if (createdRunId) await failSyncRun(createdRunId, companyId, 'Test cleanup');
    } finally {
      await MultiDbManager.getInstance().closeAll();
      await mongoose.disconnect();
      await mongo.stop();
      if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
      else process.env.TENANT_CLUSTER_URI = previousTenantUri;
    }
  });
  await mongoose.connect(mongo.getUri(), { dbName: 'sync_row_snapshots' });
  await Company.create({ _id: companyId, name: 'Sync snapshot company' });

  await ExternalDb.create({
    _id: externalDbId,
    companyId,
    name: 'Test source',
    endpointUrl: 'https://example.test/source',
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
  const { id: runId } = await createSyncRun({
    externalDbId,
    companyId,
    tableNames: ['Customer'],
    trigger: 'manual',
  });
  createdRunId = runId;
  const attempt = await startTableAttempt(runId, companyId, 'Customer');

  await recordInsertedRows({
    runId,
    companyId,
    externalDbId,
    tableName: 'Customer',
    table: {
      name: 'Customer',
      params: [
        { name: 'Id', type: 'string', isKey: true },
        { name: 'Name', type: 'string' },
      ],
    },
    rows: [
      { Id: 'C-1', Name: 'Ada' },
      { Id: 'C-2', Name: 'Grace' },
    ],
    updatedRows: 3,
  });
  await updateTableProgress({
    runId,
    companyId,
    tableName: 'Customer',
    attempt,
    status: 'completed',
  });

  const detail = await getSyncRunDetail(runId, companyId);
  assert.equal(detail.tables[0].insertedRows, 2);
  assert.equal(detail.tables[0].updatedRows, 3);
  assert.equal(detail.totalInsertedRows, 2);
  assert.equal(detail.totalUpdatedRows, 3);

  const rows = await getSyncTableRows(externalDbId, runId, companyId, 'Customer');
  assert.deepEqual(
    rows.items.map(item => item.values),
    [
      { Id: 'C-1', Name: 'Ada' },
      { Id: 'C-2', Name: 'Grace' },
    ]
  );
  assert.deepEqual(rows.columns, [
    { name: 'Id', type: 'string' },
    { name: 'Name', type: 'string' },
  ]);
  await finalizeSyncRun(runId, companyId);
  const { models } = await getCompanyLogModels(companyId);
  const auditFilter = { actionCode: 'data_source.sync.completed', 'entity.id': runId };
  let auditCount = await models.LogEvent.countDocuments(auditFilter);
  for (let attempt = 0; auditCount < 1 && attempt < 40; attempt += 1) {
    await delay(25);
    auditCount = await models.LogEvent.countDocuments(auditFilter);
  }
  assert.equal(auditCount, 1);
  createdRunId = undefined;
});

test('getSyncRunDetail and prepareTableRetry enforce externalDbId scoping (VULN-08)', async context => {
  const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const previousTenantUri = process.env.TENANT_CLUSTER_URI;
  process.env.TENANT_CLUSTER_URI = mongo.getUri();
  await mongoose.connect(mongo.getUri(), { dbName: 'sync_run_scope_test' });

  const company = await Company.create({ name: 'Sync scope test company' });
  const sourceA = await ExternalDb.create({
    name: 'Source A',
    companyId: company._id,
    endpointUrl: 'https://example.test/source-a',
    tables: [{ name: 'Customer', params: [{ name: 'Id', type: 'string', isKey: true }] }],
  });
  const sourceB = await ExternalDb.create({
    name: 'Source B',
    companyId: company._id,
    endpointUrl: 'https://example.test/source-b',
    tables: [{ name: 'Customer', params: [{ name: 'Id', type: 'string', isKey: true }] }],
  });
  const companyId = String(company._id);
  const sourceAId = String(sourceA._id);
  const sourceBId = String(sourceB._id);

  const run = await createSyncRun({
    companyId,
    externalDbId: sourceAId,
    trigger: 'manual_table',
    tableNames: ['Customer'],
  });
  const runId = String(run.id);
  const attempt = await startTableAttempt(runId, companyId, 'Customer');
  assert.ok(attempt > 0);
  await updateTableProgress({
    runId,
    companyId,
    tableName: 'Customer',
    attempt,
    status: 'failed',
    errorMessage: 'Transient source failure',
  });
  await failSyncRun(runId, companyId, 'Transient source failure');

  context.after(async () => {
    await SyncRun.deleteMany({ _id: run.id }).exec();
    await ExternalDb.deleteMany({ _id: { $in: [sourceA._id, sourceB._id] } }).exec();
    await Company.deleteOne({ _id: company._id }).exec();
    await MultiDbManager.getInstance().closeAll();
    await mongoose.disconnect();
    await mongo.stop();
    if (previousTenantUri === undefined) delete process.env.TENANT_CLUSTER_URI;
    else process.env.TENANT_CLUSTER_URI = previousTenantUri;
  });

  await assert.rejects(
    getSyncRunDetail(runId, companyId, sourceBId),
    (error: { status?: number }) => error.status === 404
  );
  await assert.rejects(
    prepareTableRetry(runId, companyId, 'Customer', sourceBId),
    (error: { status?: number }) => error.status === 404
  );

  const matched = await getSyncRunDetail(runId, companyId, sourceAId);
  assert.equal(String(matched.externalDbId), sourceAId);
});

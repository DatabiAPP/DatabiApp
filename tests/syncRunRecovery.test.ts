import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import ExternalDb from '../models/externalDbModel.js';
import { SyncRun } from '../models/syncRunModel.js';
import {
  createSyncRun,
  failSyncRun,
  finalizeSyncRun,
  getSyncRunDetail,
  getSyncTableRows,
  prepareTableRetry,
  recordInsertedRows,
  startTableAttempt,
  updateTableProgress,
} from '../services/syncRunService.js';
import { getInterruptedSyncRunStatus } from '../utils/syncRunRecovery.js';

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
  const mongo = await MongoMemoryServer.create();
  const companyId = new mongoose.Types.ObjectId().toString();
  let createdRunId: string | undefined;
  t.after(async () => {
    try {
      if (createdRunId) {
        await failSyncRun(createdRunId, companyId, 'Test cleanup');
      }
    } finally {
      await mongoose.disconnect();
      await mongo.stop();
    }
  });
  await mongoose.connect(mongo.getUri(), { dbName: 'sync_run_recovery' });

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
  const completedRun = await SyncRun.findById(runId).orFail();
  assert.equal(completedRun.errorSummary, undefined);
});

test('sync row snapshots expose inserted rows and row-change counters', async t => {
  const mongo = await MongoMemoryServer.create();
  const companyId = new mongoose.Types.ObjectId().toString();
  const externalDbId = new mongoose.Types.ObjectId().toString();
  let createdRunId: string | undefined;
  t.after(async () => {
    try {
      if (createdRunId) await failSyncRun(createdRunId, companyId, 'Test cleanup');
    } finally {
      await mongoose.disconnect();
      await mongo.stop();
    }
  });
  await mongoose.connect(mongo.getUri(), { dbName: 'sync_row_snapshots' });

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
});

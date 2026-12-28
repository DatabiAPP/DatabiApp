import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import type {
  SyncProcessingPhase,
  SyncRunDetail,
  SyncRunHistoryPage,
  SyncRunStatus,
  SyncRunSummary,
  SyncTableAttempt,
  SyncTableProgress,
  SyncTableRowColumn,
  SyncTableRowsPage,
  SyncTableStatus,
  SyncTrigger,
  ITable,
} from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { bumpCompanyReportDataRevision } from '../reports/reportExecutionCache.js';
import ExternalDb from '../models/externalDbModel.js';
import {
  SyncRun,
  SyncTableAttempt as SyncTableAttemptModel,
  SyncTableRowSnapshot,
} from '../models/syncRunModel.js';
import type { ISyncRun, ISyncRunTable } from '../models/syncRunModel.js';
import { withCompanyLogAfterCommit } from './logService.js';
import { getInterruptedSyncRunStatus } from '../utils/syncRunRecovery.js';

const oid = (id: string) => {
  assertOrThrow(Types.ObjectId.isValid(id), 404, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);
  return new Types.ObjectId(id);
};

const SYNC_RUN_HEARTBEAT_INTERVAL_MS = 15_000;
const SYNC_RUN_STALE_AFTER_MS = 60_000;
const heartbeatTimers = new Map<string, ReturnType<typeof setInterval>>();

function stopSyncRunHeartbeat(runId: string): void {
  const timer = heartbeatTimers.get(runId);
  if (timer === undefined) return;
  clearInterval(timer);
  heartbeatTimers.delete(runId);
}

function startSyncRunHeartbeat(runId: string, companyId: string): void {
  stopSyncRunHeartbeat(runId);
  let writeInProgress = false;
  const timer = setInterval(() => {
    if (writeInProgress) return;
    writeInProgress = true;
    void SyncRun.updateOne(
      {
        _id: oid(runId),
        companyId: oid(companyId),
        status: { $in: ['pending', 'syncing'] },
      },
      { $set: { lastUpdatedAt: new Date() } }
    )
      .exec()
      .then(result => {
        if (result.matchedCount === 0) stopSyncRunHeartbeat(runId);
      })
      .catch(error => {
        console.error(`[syncRunService] No se pudo actualizar heartbeat del run ${runId}:`, error);
      })
      .finally(() => {
        writeInProgress = false;
      });
  }, SYNC_RUN_HEARTBEAT_INTERVAL_MS);
  heartbeatTimers.set(runId, timer);
}

function isStaleSyncRun(run: Pick<ISyncRun, 'lastUpdatedAt'>, now = Date.now()): boolean {
  return now - run.lastUpdatedAt.getTime() >= SYNC_RUN_STALE_AFTER_MS;
}

const dateString = (value: Date | undefined) => value?.toISOString();

function calculateProgress(completed: number, total: number): number | undefined {
  return total > 0 ? Math.round((completed / total) * 100) : undefined;
}

function toTableProgress(table: ISyncRunTable, attempts?: SyncTableAttempt[]): SyncTableProgress {
  return {
    name: table.name,
    status: table.status,
    ...(table.phase ? { phase: table.phase } : {}),
    processedRows: table.processedRows,
    insertedRows: table.insertedRows ?? 0,
    updatedRows: table.updatedRows ?? 0,
    ...(table.totalRows !== undefined ? { totalRows: table.totalRows } : {}),
    ...(table.progressPercent !== undefined ? { progressPercent: table.progressPercent } : {}),
    ...(table.startedAt ? { startedAt: table.startedAt.toISOString() } : {}),
    ...(table.lastUpdatedAt ? { lastUpdatedAt: table.lastUpdatedAt.toISOString() } : {}),
    ...(table.completedAt ? { completedAt: table.completedAt.toISOString() } : {}),
    ...(table.status === 'failed' && table.errorCode ? { errorCode: table.errorCode } : {}),
    ...(table.status === 'failed' && table.errorMessage
      ? { errorMessage: table.errorMessage }
      : {}),
    attempt: table.attempt,
    ...(attempts ? { attempts } : {}),
  };
}

function toSummary(run: ISyncRun): SyncRunSummary {
  return {
    id: String(run._id),
    externalDbId: String(run.externalDbId),
    companyId: String(run.companyId),
    trigger: run.trigger,
    status: run.status,
    startedAt: run.startedAt.toISOString(),
    lastUpdatedAt: run.lastUpdatedAt.toISOString(),
    ...(run.completedAt ? { completedAt: run.completedAt.toISOString() } : {}),
    totalTables: run.totalTables,
    completedTableCount: run.completedTableCount,
    failedTableCount: run.failedTableCount,
    totalProcessedRows: run.totalProcessedRows,
    totalInsertedRows: run.totalInsertedRows ?? 0,
    totalUpdatedRows: run.totalUpdatedRows ?? 0,
    ...(run.totalRows !== undefined ? { totalRows: run.totalRows } : {}),
    ...(run.progressPercent !== undefined ? { progressPercent: run.progressPercent } : {}),
    ...(run.status !== 'completed' && run.errorSummary ? { errorSummary: run.errorSummary } : {}),
  };
}

async function getAttempts(runId: string, companyId: string) {
  const attempts = await SyncTableAttemptModel.find({
    runId: oid(runId),
    companyId: oid(companyId),
  })
    .sort({ tableName: 1, attempt: 1 })
    .lean()
    .exec();

  const grouped = new Map<string, SyncTableAttempt[]>();
  for (const attempt of attempts) {
    const item: SyncTableAttempt = {
      attempt: attempt.attempt,
      status: attempt.status,
      ...(attempt.phase ? { phase: attempt.phase } : {}),
      processedRows: attempt.processedRows,
      insertedRows: attempt.insertedRows ?? 0,
      updatedRows: attempt.updatedRows ?? 0,
      ...(attempt.totalRows !== undefined ? { totalRows: attempt.totalRows } : {}),
      startedAt: attempt.startedAt.toISOString(),
      lastUpdatedAt: attempt.lastUpdatedAt.toISOString(),
      ...(attempt.completedAt ? { completedAt: attempt.completedAt.toISOString() } : {}),
      ...(attempt.errorCode ? { errorCode: attempt.errorCode } : {}),
      ...(attempt.errorMessage ? { errorMessage: attempt.errorMessage } : {}),
    };
    const values = grouped.get(attempt.tableName) ?? [];
    values.push(item);
    grouped.set(attempt.tableName, values);
  }
  return grouped;
}

async function toDetail(run: ISyncRun): Promise<SyncRunDetail> {
  const attempts = await getAttempts(String(run._id), String(run.companyId));
  return {
    ...toSummary(run),
    tables: run.tables.map(table => toTableProgress(table, attempts.get(table.name) ?? [])),
  };
}

async function refreshSummary(runId: string): Promise<void> {
  const run = await SyncRun.findById(runId).exec();
  if (!run) return;

  const completedTableCount = run.tables.filter(table => table.status === 'completed').length;
  const failedTableCount = run.tables.filter(table => table.status === 'failed').length;
  const totalProcessedRows = run.tables.reduce((sum, table) => sum + table.processedRows, 0);
  const totalInsertedRows = run.tables.reduce((sum, table) => sum + (table.insertedRows ?? 0), 0);
  const totalUpdatedRows = run.tables.reduce((sum, table) => sum + (table.updatedRows ?? 0), 0);
  const knownTotals = run.tables
    .map(table => table.totalRows)
    .filter((value): value is number => value !== undefined);
  const totalRows =
    knownTotals.length === run.tables.length
      ? knownTotals.reduce((sum, value) => sum + value, 0)
      : undefined;

  await SyncRun.updateOne(
    { _id: run._id },
    {
      $set: {
        completedTableCount,
        failedTableCount,
        totalProcessedRows,
        totalInsertedRows,
        totalUpdatedRows,
        ...(totalRows !== undefined ? { totalRows } : { totalRows: undefined }),
        progressPercent: calculateProgress(completedTableCount, run.totalTables),
      },
    }
  ).exec();
}

async function recordSyncTransition(
  filter: FilterQuery<ISyncRun>,
  update: UpdateQuery<ISyncRun>,
  status: SyncRunStatus,
  arrayFilters?: Record<string, unknown>[]
) {
  const sourceRef =
    filter.externalDbId && Types.ObjectId.isValid(String(filter.externalDbId))
      ? await ExternalDb.findById(filter.externalDbId).select('name').lean<{ name?: string } | null>().exec()
      : null;
  let resolvedSourceName = sourceRef?.name;
  return withCompanyLogAfterCommit<ISyncRun | null>(previous => {
    if (!previous) return null;
    const sourceLabel = resolvedSourceName;
    const sourceId = String(previous.externalDbId);
    return {
      companyId: String(previous.companyId),
      category: 'data_sources',
      actionCode: `data_source.sync.${status}`,
      result: status === 'completed' ? 'success' : 'failure',
      actor: previous.requestedBy ? { type: 'user', id: String(previous.requestedBy) } : { type: 'system' },
      entity: {
        type: 'sync_run',
        id: String(previous._id),
        ...(sourceLabel ? { label: sourceLabel } : {}),
      },
      context: {
        dataSource: {
          type: 'data_source',
          id: sourceId,
          ...(sourceLabel ? { label: sourceLabel } : {}),
        },
      },
      changes: [{ id: 'status', field: 'status', before: previous.status, after: status }],
    };
  }, async session => {
    const previous = await SyncRun.findOneAndUpdate(
      { ...filter, status: { $in: ['pending', 'syncing'] } },
      update,
      { session, arrayFilters, returnDocument: 'before' }
    ).exec();
    if (previous && !resolvedSourceName) {
      const db = await ExternalDb.findById(previous.externalDbId).select('name').session(session).lean<{ name?: string } | null>().exec();
      resolvedSourceName = db?.name;
    }
    return previous;
  });
}

export async function reconcileStaleSyncRuns(input: {
  companyId: string;
  externalDbId?: string;
  runId?: string;
}): Promise<void> {
  const staleBefore = new Date(Date.now() - SYNC_RUN_STALE_AFTER_MS);
  const staleFilter: FilterQuery<ISyncRun> = {
    companyId: oid(input.companyId),
    status: { $in: ['pending', 'syncing'] },
    lastUpdatedAt: { $lt: staleBefore },
  };
  if (input.externalDbId) staleFilter.externalDbId = oid(input.externalDbId);
  if (input.runId) staleFilter._id = oid(input.runId);

  const staleRuns = await SyncRun.find(staleFilter).exec();
  for (const run of staleRuns) {
    const now = new Date();
    const status = getInterruptedSyncRunStatus(run.tables, run.totalTables);
    const interruptionMessage = getServerTexts().ERR_SYNC_RUN_INTERRUPTED;
    const set: Record<string, unknown> = {
      status,
      completedAt: now,
      lastUpdatedAt: now,
      'tables.$[unfinished].status': 'failed',
      'tables.$[unfinished].phase': 'unknown',
      'tables.$[unfinished].errorCode': 'SYNC_INTERRUPTED',
      'tables.$[unfinished].errorMessage': interruptionMessage,
      'tables.$[unfinished].completedAt': now,
      'tables.$[unfinished].lastUpdatedAt': now,
    };
    if (status !== 'completed') set.errorSummary = interruptionMessage;

    const previous = await recordSyncTransition(
      {
        _id: run._id,
        companyId: run.companyId,
        status: { $in: ['pending', 'syncing'] },
        lastUpdatedAt: { $lt: staleBefore },
      },
      {
        $set: set,
        ...(status === 'completed' ? { $unset: { errorSummary: 1 } } : {}),
      },
      status,
      [{ 'unfinished.status': { $in: ['pending', 'loading', 'writing', 'retrying'] } }]
    );

    if (previous) {
      stopSyncRunHeartbeat(String(run._id));
      await refreshSummary(String(run._id));
    }
  }
}

export async function createSyncRun(input: {
  externalDbId: string;
  companyId: string;
  tableNames: string[];
  trigger: SyncTrigger;
  requestedBy?: string;
}): Promise<SyncRunSummary> {
  const now = new Date();
  const run = await SyncRun.create({
    externalDbId: oid(input.externalDbId),
    companyId: oid(input.companyId),
    ...(input.requestedBy ? { requestedBy: oid(input.requestedBy) } : {}),
    trigger: input.trigger,
    status: 'pending',
    startedAt: now,
    lastUpdatedAt: now,
    totalTables: input.tableNames.length,
    tables: input.tableNames.map(name => ({
      name,
      status: 'pending',
      processedRows: 0,
      insertedRows: 0,
      updatedRows: 0,
      attempt: 0,
    })),
  });
  return toSummary(run);
}

export async function markRunSyncing(runId: string, companyId: string): Promise<void> {
  const result = await SyncRun.updateOne(
    { _id: oid(runId), companyId: oid(companyId), status: { $in: ['pending', 'syncing'] } },
    { $set: { status: 'syncing', lastUpdatedAt: new Date() } }
  ).exec();
  if (result.matchedCount > 0) startSyncRunHeartbeat(runId, companyId);
}

export async function startTableAttempt(
  runId: string,
  companyId: string,
  tableName: string,
  phase: SyncProcessingPhase = 'loading',
  initialStatus: SyncTableStatus = 'loading'
): Promise<number> {
  const run = await SyncRun.findOne({ _id: oid(runId), companyId: oid(companyId) }).exec();
  assertOrThrow(run, 404, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);
  const table = run.tables.find(item => item.name === tableName);
  assertOrThrow(table, 404, getServerTexts().ERR_SYNC_TABLE_NOT_FOUND(tableName));

  const attempt = table.attempt + 1;
  const now = new Date();
  await SyncTableAttemptModel.create({
    runId: run._id,
    externalDbId: run.externalDbId,
    companyId: run.companyId,
    tableName,
    attempt,
    status: initialStatus,
    phase,
    processedRows: 0,
    startedAt: now,
    lastUpdatedAt: now,
  });

  await SyncRun.updateOne(
    { _id: run._id, companyId: run.companyId, 'tables.name': tableName },
    {
      $set: {
        status: 'syncing',
        lastUpdatedAt: now,
        'tables.$.status': initialStatus,
        'tables.$.phase': phase,
        'tables.$.processedRows': 0,
        'tables.$.startedAt': now,
        'tables.$.lastUpdatedAt': now,
        'tables.$.attempt': attempt,
        ...(table.attempt === 0
          ? {
              'tables.$.insertedRows': 0,
              'tables.$.updatedRows': 0,
            }
          : {}),
      },
      $unset: {
        'tables.$.completedAt': 1,
        'tables.$.errorCode': 1,
        'tables.$.errorMessage': 1,
      },
    }
  ).exec();
  await refreshSummary(runId);
  return attempt;
}

export async function updateTableProgress(input: {
  runId: string;
  companyId: string;
  tableName: string;
  attempt: number;
  status?: SyncTableStatus;
  phase?: SyncProcessingPhase;
  processedRows?: number;
  incrementRows?: number;
  incrementInsertedRows?: number;
  incrementUpdatedRows?: number;
  totalRows?: number;
  errorCode?: string;
  errorMessage?: string;
}): Promise<void> {
  const now = new Date();
  const runUpdate: Record<string, unknown> = {
    'tables.$.lastUpdatedAt': now,
    lastUpdatedAt: now,
  };
  const attemptUpdate: Record<string, unknown> = { lastUpdatedAt: now };
  const runIncrement: Record<string, number> = {};
  const attemptIncrement: Record<string, number> = {};

  if (input.status) {
    runUpdate['tables.$.status'] = input.status;
    attemptUpdate.status = input.status;
  }
  if (input.phase) {
    runUpdate['tables.$.phase'] = input.phase;
    attemptUpdate.phase = input.phase;
  }
  if (input.processedRows !== undefined) {
    runUpdate['tables.$.processedRows'] = input.processedRows;
    attemptUpdate.processedRows = input.processedRows;
  }
  if (input.incrementRows) {
    runIncrement['tables.$.processedRows'] = input.incrementRows;
    attemptIncrement.processedRows = input.incrementRows;
  }
  if (input.incrementInsertedRows) {
    runIncrement['tables.$.insertedRows'] = input.incrementInsertedRows;
    attemptIncrement.insertedRows = input.incrementInsertedRows;
  }
  if (input.incrementUpdatedRows) {
    runIncrement['tables.$.updatedRows'] = input.incrementUpdatedRows;
    attemptIncrement.updatedRows = input.incrementUpdatedRows;
  }
  if (input.totalRows !== undefined) {
    runUpdate['tables.$.totalRows'] = input.totalRows;
    attemptUpdate.totalRows = input.totalRows;
  }
  if (input.errorCode !== undefined) {
    runUpdate['tables.$.errorCode'] = input.errorCode;
    attemptUpdate.errorCode = input.errorCode;
  }
  if (input.errorMessage !== undefined) {
    runUpdate['tables.$.errorMessage'] = input.errorMessage;
    attemptUpdate.errorMessage = input.errorMessage;
  }
  if (input.status === 'completed' || input.status === 'failed') {
    runUpdate['tables.$.completedAt'] = now;
    attemptUpdate.completedAt = now;
  }

  await SyncRun.updateOne(
    { _id: oid(input.runId), companyId: oid(input.companyId), 'tables.name': input.tableName },
    { $set: runUpdate, ...(Object.keys(runIncrement).length ? { $inc: runIncrement } : {}) }
  ).exec();
  if (Object.keys(attemptIncrement).length > 0) {
    await SyncTableAttemptModel.updateOne(
      {
        runId: oid(input.runId),
        companyId: oid(input.companyId),
        tableName: input.tableName,
        attempt: input.attempt,
      },
      { $set: attemptUpdate, $inc: attemptIncrement }
    ).exec();
  } else {
    await SyncTableAttemptModel.updateOne(
      {
        runId: oid(input.runId),
        companyId: oid(input.companyId),
        tableName: input.tableName,
        attempt: input.attempt,
      },
      { $set: attemptUpdate }
    ).exec();
  }
  await refreshSummary(input.runId);
}

function serializeRowKey(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export async function recordInsertedRows(input: {
  runId: string;
  companyId: string;
  externalDbId: string;
  tableName: string;
  table: ITable;
  rows: Record<string, unknown>[];
  updatedRows?: number;
}): Promise<void> {
  const keyName = input.table.params?.find(param => param.isKey === true)?.name;
  assertOrThrow(keyName, 400, getServerTexts().ERR_TABLE_UNIQUE_KEY(input.tableName, 0));

  const snapshotsByKey = new Map<
    string,
    Parameters<typeof SyncTableRowSnapshot.bulkWrite>[0][number]
  >();
  for (const row of input.rows) {
    const keyValue = row[keyName];
    assertOrThrow(
      keyValue !== undefined && keyValue !== null,
      500,
      getServerTexts().ERR_SYNC_ROW_KEY_MISSING(input.tableName, keyName)
    );
    const rowKey = serializeRowKey(keyValue);
    snapshotsByKey.set(rowKey, {
      updateOne: {
        filter: {
          runId: oid(input.runId),
          tableName: input.tableName,
          rowKey,
        },
        update: {
          $setOnInsert: {
            runId: oid(input.runId),
            externalDbId: oid(input.externalDbId),
            companyId: oid(input.companyId),
            tableName: input.tableName,
            rowKey,
            values: row,
          },
        },
        upsert: true,
      },
    });
  }
  const snapshots = [...snapshotsByKey.values()];

  let insertedRows = 0;
  if (snapshots.length > 0) {
    const result = await SyncTableRowSnapshot.bulkWrite(snapshots, { ordered: false });
    insertedRows = result.upsertedCount;
  }

  if (insertedRows > 0 || input.updatedRows) {
    const run = await SyncRun.findOne({
      _id: oid(input.runId),
      companyId: oid(input.companyId),
      'tables.name': input.tableName,
    })
      .select('tables')
      .lean()
      .exec();
    const table = run?.tables.find(item => item.name === input.tableName);
    const attempt = table?.attempt;
    assertOrThrow(
      attempt !== undefined,
      404,
      getServerTexts().ERR_SYNC_TABLE_NOT_FOUND(input.tableName)
    );
    await updateTableProgress({
      runId: input.runId,
      companyId: input.companyId,
      tableName: input.tableName,
      attempt,
      ...(insertedRows > 0 ? { incrementInsertedRows: insertedRows } : {}),
      ...(input.updatedRows ? { incrementUpdatedRows: input.updatedRows } : {}),
    });
    await bumpCompanyReportDataRevision(input.companyId);
  }
}

export async function finalizeSyncRun(
  runId: string,
  companyId: string,
  errorSummary?: string
): Promise<SyncRunSummary> {
  const run = await SyncRun.findOne({ _id: oid(runId), companyId: oid(companyId) }).exec();
  assertOrThrow(run, 404, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);

  const completed = run.tables.filter(table => table.status === 'completed').length;
  const failed = run.tables.filter(table => table.status === 'failed').length;
  const status: SyncRunStatus =
    failed === 0 && completed === run.totalTables
      ? 'completed'
      : completed > 0 && failed > 0
      ? 'partially_completed'
      : 'failed';
  const now = new Date();
  const summary =
    status === 'completed'
      ? undefined
      : errorSummary ?? (failed > 0 ? getServerTexts().SYNC_FAILED_TABLE_COUNT(failed) : undefined);

  await recordSyncTransition(
    { _id: run._id, companyId: run.companyId },
    {
      $set: {
        status,
        completedAt: now,
        lastUpdatedAt: now,
        ...(summary ? { errorSummary: summary } : {}),
      },
      ...(!summary ? { $unset: { errorSummary: 1 } } : {}),
    },
    status
  );
  stopSyncRunHeartbeat(runId);
  await refreshSummary(runId);
  await bumpCompanyReportDataRevision(companyId);
  const finalRun = await SyncRun.findById(run._id).exec();
  assertOrThrow(finalRun, 500, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);
  return toSummary(finalRun);
}

export async function failSyncRun(
  runId: string,
  companyId: string,
  errorMessage: string
): Promise<void> {
  const now = new Date();
  await recordSyncTransition(
    { _id: oid(runId), companyId: oid(companyId) },
    {
      $set: {
        status: 'failed',
        errorSummary: errorMessage,
        completedAt: now,
        lastUpdatedAt: now,
      },
    },
    'failed'
  );
  stopSyncRunHeartbeat(runId);
  await bumpCompanyReportDataRevision(companyId);
}

export async function getSyncRunDetail(
  runId: string,
  companyId: string,
  externalDbId?: string
): Promise<SyncRunDetail> {
  const filter: FilterQuery<ISyncRun> = {
    _id: oid(runId),
    companyId: oid(companyId),
    ...(externalDbId ? { externalDbId: oid(externalDbId) } : {}),
  };
  let run = await SyncRun.findOne(filter).exec();
  if (run && ['pending', 'syncing'].includes(run.status) && isStaleSyncRun(run)) {
    await reconcileStaleSyncRuns({ runId, companyId, externalDbId: String(run.externalDbId) });
    run = await SyncRun.findOne(filter).exec();
  }

  assertOrThrow(run, 404, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);
  return toDetail(run);
}

export async function getSyncTableRows(
  externalDbId: string,
  runId: string,
  companyId: string,
  tableName: string,
  page = 1,
  pageSize = 50
): Promise<SyncTableRowsPage> {
  const run = await SyncRun.findOne({
    _id: oid(runId),
    externalDbId: oid(externalDbId),
    companyId: oid(companyId),
  })
    .select('externalDbId')
    .lean()
    .exec();
  assertOrThrow(run, 404, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);

  const externalDb = await ExternalDb.findOne({
    _id: oid(externalDbId),
    companyId: oid(companyId),
  })
    .select('tables')
    .lean<{ tables: ITable[] }>()
    .exec();
  assertOrThrow(externalDb, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
  const table = externalDb.tables.find(candidate => candidate.name === tableName);
  assertOrThrow(table, 404, getServerTexts().ERR_SYNC_TABLE_NOT_FOUND(tableName));

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const filter = {
    runId: oid(runId),
    externalDbId: oid(externalDbId),
    companyId: oid(companyId),
    tableName,
  };
  const [rows, total] = await Promise.all([
    SyncTableRowSnapshot.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((safePage - 1) * safePageSize)
      .limit(safePageSize)
      .lean()
      .exec(),
    SyncTableRowSnapshot.countDocuments(filter).exec(),
  ]);

  const columns: SyncTableRowColumn[] = (table.params ?? []).map(param => ({
    name: param.name,
    ...(param.alias ? { alias: param.alias } : {}),
    type: param.type,
  }));
  const knownColumns = new Set(columns.map(column => column.name));
  for (const row of rows) {
    for (const key of Object.keys(row.values)) {
      if (key !== '_id' && !knownColumns.has(key)) {
        columns.push({ name: key, type: 'string' });
        knownColumns.add(key);
      }
    }
  }

  return {
    items: rows.map(row => ({
      key: row.rowKey,
      values: row.values,
    })),
    columns,
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.ceil(total / safePageSize),
  };
}

export async function getActiveSyncRun(
  externalDbId: string,
  companyId: string
): Promise<SyncRunDetail | null> {
  let run = await SyncRun.findOne({
    externalDbId: oid(externalDbId),
    companyId: oid(companyId),
    status: { $in: ['pending', 'syncing'] },
  })
    .sort({ startedAt: -1 })
    .exec();
  if (run && isStaleSyncRun(run)) {
    await reconcileStaleSyncRuns({ runId: String(run._id), companyId });
    run = await SyncRun.findOne({
      externalDbId: oid(externalDbId),
      companyId: oid(companyId),
      status: { $in: ['pending', 'syncing'] },
    })
      .sort({ startedAt: -1 })
      .exec();
  }
  return run ? toDetail(run) : null;
}

export async function listSyncRuns(
  externalDbId: string,
  companyId: string,
  page = 1,
  pageSize = 20
): Promise<SyncRunHistoryPage> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const filter = { externalDbId: oid(externalDbId), companyId: oid(companyId) };
  await reconcileStaleSyncRuns({ externalDbId, companyId });
  const [runs, total] = await Promise.all([
    SyncRun.find(filter)
      .sort({ startedAt: -1 })
      .skip((safePage - 1) * safePageSize)
      .limit(safePageSize)
      .exec(),
    SyncRun.countDocuments(filter).exec(),
  ]);
  return {
    items: runs.map(toSummary),
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.ceil(total / safePageSize),
  };
}

export async function prepareTableRetry(
  runId: string,
  companyId: string,
  tableName: string,
  externalDbId?: string,
  actorId?: string
): Promise<{ externalDbId: string; attempt: number; originalTrigger: SyncTrigger }> {
  const run = await SyncRun.findOne({
    _id: oid(runId),
    companyId: oid(companyId),
    ...(externalDbId ? { externalDbId: oid(externalDbId) } : {}),
  }).exec();
  assertOrThrow(run, 404, getServerTexts().ERR_SYNC_RUN_NOT_FOUND);
  const table = run.tables.find(item => item.name === tableName);
  assertOrThrow(table, 404, getServerTexts().ERR_SYNC_TABLE_NOT_FOUND(tableName));
  assertOrThrow(
    table.status === 'failed',
    409,
    getServerTexts().ERR_SYNC_TABLE_NOT_FAILED(tableName)
  );

  const attempt = await startTableAttempt(runId, companyId, tableName, 'loading', 'retrying');
  await SyncRun.updateOne(
    { _id: run._id, companyId: run.companyId },
    {
      $unset: { completedAt: 1, errorSummary: 1 },
      ...(actorId && Types.ObjectId.isValid(actorId) ? { $set: { requestedBy: oid(actorId) } } : {}),
    }
  ).exec();
  startSyncRunHeartbeat(runId, companyId);
  return {
    externalDbId: String(run.externalDbId),
    attempt,
    originalTrigger: run.trigger,
  };
}

export async function getLatestSyncSummary(
  externalDbId: string,
  companyId: string
): Promise<SyncRunSummary | null> {
  let run = await SyncRun.findOne({ externalDbId: oid(externalDbId), companyId: oid(companyId) })
    .sort({ startedAt: -1 })
    .exec();
  if (run && ['pending', 'syncing'].includes(run.status) && isStaleSyncRun(run)) {
    await reconcileStaleSyncRuns({ runId: String(run._id), companyId });
    run = await SyncRun.findOne({ externalDbId: oid(externalDbId), companyId: oid(companyId) })
      .sort({ startedAt: -1 })
      .exec();
  }
  return run ? toSummary(run) : null;
}

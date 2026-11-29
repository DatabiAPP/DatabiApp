import { Types, type ClientSession } from 'mongoose';
import ExternalDb from '../models/externalDbModel.js';
import { DataSourceActivity } from '../models/dataSourceActivityModel.js';
import { SyncRun } from '../models/syncRunModel.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { reconcileStaleSyncRuns } from './syncRunService.js';
import {
  buildSyncRunActivityItem,
  type DataSourceActivityEvent,
  type DataSourceActivityItem,
  type DataSourceActivityPage,
} from '../utils/dataSourceActivityUtils.js';

const oid = (id: string) => new Types.ObjectId(id);

export async function recordDataSourceConfigurationUpdate(input: {
  externalDbId: string;
  companyId: string;
  executedBy?: string;
  changedFields: string[];
  session?: ClientSession;
}): Promise<void> {
  if (input.changedFields.length === 0) return;

  const activity = {
    externalDbId: oid(input.externalDbId),
    companyId: oid(input.companyId),
    eventType: 'configUpdated',
    timestamp: new Date(),
    ...(input.executedBy ? { executedBy: input.executedBy } : {}),
    changedFields: input.changedFields,
  };
  if (input.session) {
    await DataSourceActivity.create([activity], { session: input.session });
    return;
  }
  await DataSourceActivity.create(activity);
}

export async function listDataSourceActivity(
  externalDbId: string,
  companyId: string,
  page = 1,
  pageSize = 20
): Promise<DataSourceActivityPage> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const offset = (safePage - 1) * safePageSize;
  const candidateCount = offset + safePageSize;
  const externalDbObjectId = oid(externalDbId);
  const companyObjectId = oid(companyId);
  const sourceFilter = { _id: externalDbObjectId, companyId: companyObjectId };
  const runFilter = { externalDbId: externalDbObjectId, companyId: companyObjectId };

  await reconcileStaleSyncRuns({ externalDbId, companyId });

  const [
    source,
    runs,
    initialRun,
    configUpdates,
    totalRuns,
    totalConfigUpdates,
  ] =
    await Promise.all([
      ExternalDb.findOne(sourceFilter)
        .select('createdAt')
        .lean<{ createdAt: Date } | null>()
        .exec(),
      SyncRun.find(runFilter)
        .select(
          'requestedBy trigger status startedAt completedAt totalTables completedTableCount failedTableCount totalProcessedRows errorSummary tables.name tables.status'
        )
        .sort({ startedAt: -1 })
        .limit(candidateCount)
        .lean()
        .exec(),
      SyncRun.findOne({ ...runFilter, trigger: 'initial' })
        .select('requestedBy')
        .lean()
        .exec(),
      DataSourceActivity.find(runFilter)
        .sort({ timestamp: -1 })
        .limit(candidateCount)
        .lean()
        .exec(),
      SyncRun.countDocuments(runFilter).exec(),
      DataSourceActivity.countDocuments(runFilter).exec(),
    ]);

  assertOrThrow(source, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);

  const text = getServerTexts();
  const items: DataSourceActivityItem[] = [
    ...(safePage === 1
      ? [
          {
            kind: 'event' as const,
            id: `source:${externalDbId}:created`,
            timestamp: source.createdAt.toISOString(),
            event: {
              id: `source:${externalDbId}:created`,
              eventType: 'connectionCreated' as const,
              timestamp: source.createdAt.toISOString(),
              executedBy: initialRun?.requestedBy
                ? text.DATA_SOURCE_ACTIVITY_USER
                : text.DATA_SOURCE_ACTIVITY_UNKNOWN_ACTOR,
              details: text.DATA_SOURCE_ACTIVITY_CONNECTION_CREATED,
            },
          },
        ]
      : []),
    ...configUpdates.map(update => {
      const event: DataSourceActivityEvent = {
        id: String(update._id),
        eventType: 'configUpdated',
        timestamp: update.timestamp.toISOString(),
        executedBy: update.executedBy ?? text.DATA_SOURCE_ACTIVITY_UNKNOWN_ACTOR,
        changedFields: update.changedFields,
      };
      return {
        kind: 'event' as const,
        id: event.id,
        timestamp: event.timestamp,
        event,
      };
    }),
    ...runs.map(run => buildSyncRunActivityItem(run)),
  ];
  items.sort((left, right) => {
    const leftIsCreated =
      left.kind === 'event' && left.event.eventType === 'connectionCreated';
    const rightIsCreated =
      right.kind === 'event' && right.event.eventType === 'connectionCreated';
    if (leftIsCreated !== rightIsCreated) return leftIsCreated ? -1 : 1;
    const dateOrder = right.timestamp.localeCompare(left.timestamp);
    return dateOrder || right.id.localeCompare(left.id);
  });

  const total = 1 + totalConfigUpdates + totalRuns;
  const sliceStart = safePage > 1 ? offset - 1 : 0;
  return {
    items: items.slice(sliceStart, sliceStart + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.ceil(total / safePageSize),
  };
}

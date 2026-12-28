import { Types } from 'mongoose';
import ExternalDb from '../models/externalDbModel.js';
import { getCompanyLogModels, type CompanyLogInput } from './logService.js';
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

export type DataSourceConfigurationUpdate = {
  externalDbId: string;
  externalDbName: string;
  companyId: string;
  executedBy?: string;
  changedFields: string[];
  changes?: Array<{ field: string; before?: unknown; after?: unknown }>;
};

export function dataSourceConfigurationLog(input: DataSourceConfigurationUpdate): CompanyLogInput | null {
  if (input.changedFields.length === 0) return null;
  const allowedFields = new Set([
    'name',
    'status',
    'syncMode',
    'automaticSyncMode',
    'endpointUrl',
    'auth',
    'typeOfOrigin',
    'homeCurrency',
  ]);
  const changes = (input.changes ?? [])
    .filter(change => allowedFields.has(change.field))
    .map((change, index) => ({ id: `${input.externalDbId}:${index}`, ...change }));
  return {
    companyId: input.companyId,
    category: 'data_sources' as const,
    actionCode: 'data_source.configuration.updated',
    result: 'success' as const,
    actor: input.executedBy
      ? { type: 'user' as const, id: input.executedBy }
      : { type: 'system' as const },
    entity: { type: 'data_source', id: input.externalDbId, label: input.externalDbName },
    changes,
  };
}

const MAX_ACTIVITY_CANDIDATES = 1000;

export async function listDataSourceActivity(
  externalDbId: string,
  companyId: string,
  page = 1,
  pageSize = 20,
  lang?: string
): Promise<DataSourceActivityPage> {
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const maxSafePage = Math.max(1, Math.floor(MAX_ACTIVITY_CANDIDATES / safePageSize));
  const safePage = Math.min(maxSafePage, Math.max(1, page));
  const offset = (safePage - 1) * safePageSize;
  const candidateCount = Math.min(MAX_ACTIVITY_CANDIDATES, offset + safePageSize);
  const externalDbObjectId = oid(externalDbId);
  const companyObjectId = oid(companyId);
  const sourceFilter = { _id: externalDbObjectId, companyId: companyObjectId };
  const runFilter = { externalDbId: externalDbObjectId, companyId: companyObjectId };
  const { models } = await getCompanyLogModels(companyId);

  await reconcileStaleSyncRuns({ externalDbId, companyId });

  const [source, runs, initialRun, createEvent, activityEvents, totalRuns, totalActivityEvents] =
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
      models.LogEvent.findOne({
        companyId,
        category: 'data_sources',
        'entity.id': externalDbId,
        actionCode: 'data_source.created',
      })
        .lean()
        .exec(),
      models.LogEvent.find({
        companyId,
        category: 'data_sources',
        'entity.id': externalDbId,
        actionCode: 'data_source.configuration.updated',
      })
        .sort({ occurredAt: -1 })
        .limit(candidateCount)
        .lean()
        .exec(),
      SyncRun.countDocuments(runFilter).exec(),
      models.LogEvent.countDocuments({
        companyId,
        category: 'data_sources',
        'entity.id': externalDbId,
        actionCode: 'data_source.configuration.updated',
      }).exec(),
    ]);

  assertOrThrow(source, 404, getServerTexts(lang).ERR_EXTERNAL_DB_NOT_FOUND);

  const text = getServerTexts(lang);
  const items: DataSourceActivityItem[] = [
    ...(safePage === 1
      ? [
          {
            kind: 'event' as const,
            id: createEvent ? String(createEvent.eventId) : `source:${externalDbId}:created`,
            timestamp: createEvent?.occurredAt?.toISOString() ?? source.createdAt.toISOString(),
            event: {
              id: createEvent ? String(createEvent.eventId) : `source:${externalDbId}:created`,
              eventType: 'connectionCreated' as const,
              timestamp: createEvent?.occurredAt?.toISOString() ?? source.createdAt.toISOString(),
              executedBy:
                createEvent?.actor.type === 'user'
                  ? text.DATA_SOURCE_ACTIVITY_USER
                  : initialRun?.requestedBy
                  ? text.DATA_SOURCE_ACTIVITY_USER
                  : text.DATA_SOURCE_ACTIVITY_UNKNOWN_ACTOR,
              details: text.DATA_SOURCE_ACTIVITY_CONNECTION_CREATED,
            },
          },
        ]
      : []),
    ...activityEvents.map(update => {
      const event: DataSourceActivityEvent = {
        id: String(update.eventId),
        eventType: 'configUpdated',
        timestamp: update.occurredAt.toISOString(),
        executedBy:
          update.actor.type === 'user'
            ? text.DATA_SOURCE_ACTIVITY_USER
            : text.DATA_SOURCE_ACTIVITY_UNKNOWN_ACTOR,
        changedFields: update.fields,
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
    const leftIsCreated = left.kind === 'event' && left.event.eventType === 'connectionCreated';
    const rightIsCreated = right.kind === 'event' && right.event.eventType === 'connectionCreated';
    if (leftIsCreated !== rightIsCreated) return leftIsCreated ? -1 : 1;
    const dateOrder = right.timestamp.localeCompare(left.timestamp);
    return dateOrder || right.id.localeCompare(left.id);
  });

  const total = 1 + totalActivityEvents + totalRuns;
  const sliceStart = safePage > 1 ? offset - 1 : 0;
  return {
    items: items.slice(sliceStart, sliceStart + safePageSize),
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.ceil(total / safePageSize),
  };
}

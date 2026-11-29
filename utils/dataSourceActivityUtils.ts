import type { SyncRunStatus } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';

export type DataSourceActivityEventType =
  | 'connectionCreated'
  | 'syncStarted'
  | 'syncCompleted'
  | 'syncFailed'
  | 'configUpdated';

export interface DataSourceActivityEvent {
  id: string;
  eventType: DataSourceActivityEventType;
  timestamp: string;
  executedBy: string;
  details?: string;
  syncRunId?: string;
  changedFields?: string[];
}

export interface DataSourceActivityPage {
  items: DataSourceActivityItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export type DataSourceActivityItem =
  | {
      kind: 'event';
      id: string;
      timestamp: string;
      event: DataSourceActivityEvent;
    }
  | {
      kind: 'sync';
      id: string;
      syncRunId: string;
      timestamp: string;
      status: SyncRunStatus;
      trigger: string;
      totalTables: number;
      completedTableCount: number;
      failedTableCount: number;
      totalProcessedRows: number;
      events: DataSourceActivityEvent[];
    };

export type ActivityRun = {
  _id: unknown;
  requestedBy?: unknown;
  trigger: string;
  status: SyncRunStatus;
  startedAt: Date;
  completedAt?: Date;
  totalTables: number;
  completedTableCount: number;
  failedTableCount: number;
  totalProcessedRows: number;
  errorSummary?: string;
  tables: Array<{ name: string; status: string; errorMessage?: string }>;
};

export function buildSyncRunActivityEvents(run: ActivityRun): DataSourceActivityEvent[] {
  const text = getServerTexts();
  const runId = String(run._id);
  const triggerLabels: Record<string, string> = {
    initial: text.DATA_SOURCE_ACTIVITY_TRIGGER_INITIAL,
    manual: text.DATA_SOURCE_ACTIVITY_TRIGGER_MANUAL,
    automatic: text.DATA_SOURCE_ACTIVITY_TRIGGER_AUTOMATIC,
    retry: text.DATA_SOURCE_ACTIVITY_TRIGGER_RETRY,
  };
  const executedBy = run.requestedBy
    ? text.DATA_SOURCE_ACTIVITY_USER
    : text.DATA_SOURCE_ACTIVITY_SYSTEM;
  const events: DataSourceActivityEvent[] = [
    {
      id: `${runId}:started`,
      eventType: 'syncStarted',
      timestamp: run.startedAt.toISOString(),
      executedBy,
      details: text.DATA_SOURCE_ACTIVITY_SYNC_STARTED(
        triggerLabels[run.trigger] ?? run.trigger,
        run.totalTables
      ),
      syncRunId: runId,
    },
  ];

  if (!run.completedAt || run.status === 'pending' || run.status === 'syncing') {
    return events;
  }

  const summary = text.DATA_SOURCE_ACTIVITY_SYNC_COMPLETED(
    run.completedTableCount,
    run.totalTables,
    run.totalProcessedRows
  );
  if (run.status === 'completed' || run.status === 'partially_completed') {
    events.push({
      id: `${runId}:completed`,
      eventType: 'syncCompleted',
      timestamp: run.completedAt.toISOString(),
      executedBy,
      details: summary,
      syncRunId: runId,
    });
  }

  if (run.status === 'failed' || run.status === 'partially_completed') {
    const failedTables = run.tables
      .filter(table => table.status === 'failed')
      .map(table => table.name);
    const failureDetails = text.DATA_SOURCE_ACTIVITY_SYNC_FAILED(
      failedTables.join(', '),
      run.errorSummary,
      run.totalProcessedRows
    );
    events.push({
      id: `${runId}:failed`,
      eventType: 'syncFailed',
      timestamp: run.completedAt.toISOString(),
      executedBy,
      details: failureDetails || summary,
      syncRunId: runId,
    });
  }

  return events;
}

export function buildSyncRunActivityItem(run: ActivityRun): DataSourceActivityItem {
  const id = String(run._id);
  return {
    kind: 'sync',
    id,
    syncRunId: id,
    timestamp: run.startedAt.toISOString(),
    status: run.status,
    trigger: run.trigger,
    totalTables: run.totalTables,
    completedTableCount: run.completedTableCount,
    failedTableCount: run.failedTableCount,
    totalProcessedRows: run.totalProcessedRows,
    events: buildSyncRunActivityEvents(run),
  };
}

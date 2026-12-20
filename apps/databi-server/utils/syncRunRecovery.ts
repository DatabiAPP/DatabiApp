import type { SyncRunStatus } from '@ikxvxn/databi-sharedtypes';

const INCOMPLETE_TABLE_STATUSES = new Set(['pending', 'loading', 'writing', 'retrying']);

export function getInterruptedSyncRunStatus(
  tables: Array<{ status: string }>,
  totalTables: number
): SyncRunStatus {
  const completed = tables.filter(table => table.status === 'completed').length;
  const failed = tables.filter(
    table => table.status === 'failed' || INCOMPLETE_TABLE_STATUSES.has(table.status)
  ).length;

  if (failed === 0 && completed === totalTables) return 'completed';
  if (completed > 0 && failed > 0) return 'partially_completed';
  return 'failed';
}

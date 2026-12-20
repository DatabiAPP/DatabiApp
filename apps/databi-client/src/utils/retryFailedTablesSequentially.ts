import type { SyncRunDetail } from '@ikxvxn/databi-sharedtypes';

export type TableRetryOutcome = 'completed' | 'failed';
export type TableRetryRequestResult = TableRetryOutcome | 'started';

export interface RetryBatchResult {
  completed: string[];
  failed: string[];
  stoppedAt?: string;
  error?: unknown;
}

export async function retryTableWithReconciliation(input: {
  run: SyncRunDetail;
  tableName: string;
  retryRequest: () => Promise<TableRetryRequestResult>;
  fetchRun: () => Promise<SyncRunDetail>;
  waitForNextPoll: () => Promise<void>;
  maxPolls: number;
  tableNotFoundMessage: string;
  unconfirmedMessage: string;
  onRunUpdate?: (run: SyncRunDetail) => void;
}): Promise<TableRetryOutcome> {
  const previousAttempt = input.run.tables.find(table => table.name === input.tableName)?.attempt;
  if (previousAttempt === undefined) {
    throw new Error(input.tableNotFoundMessage);
  }

  let requestError: unknown;
  try {
    const outcome = await input.retryRequest();
    if (outcome !== 'started') return outcome;
  } catch (error: unknown) {
    requestError = error;
  }

  let lastReadError: unknown;
  for (let poll = 0; poll < input.maxPolls; poll += 1) {
    await input.waitForNextPoll();
    try {
      const currentRun = await input.fetchRun();
      input.onRunUpdate?.(currentRun);
      const table = currentRun.tables.find(item => item.name === input.tableName);
      if (!table) throw new Error(input.tableNotFoundMessage);
      if (table.attempt > previousAttempt && table.status === 'completed') return 'completed';
      if (table.attempt > previousAttempt && table.status === 'failed') return 'failed';
      const runIsTerminal = ['completed', 'partially_completed', 'failed'].includes(currentRun.status);
      if (table.attempt > previousAttempt && runIsTerminal) return 'failed';
      if (table.attempt === previousAttempt && runIsTerminal) break;
    } catch (error: unknown) {
      lastReadError = error;
    }
  }

  throw requestError ?? lastReadError ?? new Error(input.unconfirmedMessage);
}

export async function retryFailedTablesSequentially(
  tableNames: string[],
  retryTable: (tableName: string) => Promise<TableRetryOutcome>,
  onTableStart: (tableName: string) => void = () => {}
): Promise<RetryBatchResult> {
  const result: RetryBatchResult = { completed: [], failed: [] };

  for (const tableName of tableNames) {
    onTableStart(tableName);
    try {
      const outcome = await retryTable(tableName);
      result[outcome].push(tableName);
    } catch (error: unknown) {
      result.stoppedAt = tableName;
      result.error = error;
      break;
    }
  }

  return result;
}

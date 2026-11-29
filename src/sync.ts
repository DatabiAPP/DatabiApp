export type SyncRunStatus =
  | 'pending'
  | 'syncing'
  | 'completed'
  | 'partially_completed'
  | 'failed'
  | (string & {});

export type SyncTableStatus =
  | 'pending'
  | 'loading'
  | 'writing'
  | 'completed'
  | 'failed'
  | 'retrying'
  | (string & {});

export type SyncProcessingPhase =
  | 'loading'
  | 'writing'
  | 'finalizing'
  | 'unknown'
  | (string & {});

export type SyncTrigger = 'initial' | 'manual' | 'automatic' | 'retry' | (string & {});

export interface SyncTableAttempt {
  attempt: number;
  status: SyncTableStatus;
  phase?: SyncProcessingPhase;
  processedRows: number;
  insertedRows: number;
  updatedRows: number;
  totalRows?: number;
  startedAt?: string;
  lastUpdatedAt?: string;
  completedAt?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface SyncTableProgress {
  name: string;
  status: SyncTableStatus;
  phase?: SyncProcessingPhase;
  processedRows: number;
  insertedRows: number;
  updatedRows: number;
  totalRows?: number;
  progressPercent?: number;
  startedAt?: string;
  lastUpdatedAt?: string;
  completedAt?: string;
  errorCode?: string;
  errorMessage?: string;
  attempt: number;
  attempts?: SyncTableAttempt[];
}

export interface SyncRunSummary {
  id: string;
  externalDbId: string;
  companyId: string;
  trigger: SyncTrigger;
  status: SyncRunStatus;
  startedAt: string;
  lastUpdatedAt: string;
  completedAt?: string;
  totalTables: number;
  completedTableCount: number;
  failedTableCount: number;
  totalProcessedRows: number;
  totalInsertedRows: number;
  totalUpdatedRows: number;
  totalRows?: number;
  progressPercent?: number;
  errorSummary?: string;
}

export interface SyncRunDetail extends SyncRunSummary {
  tables: SyncTableProgress[];
}

export interface SyncRunHistoryPage {
  items: SyncRunSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SyncRetryResponse {
  runId: string;
  externalDbId: string;
  tableName: string;
  status: SyncTableStatus;
}

export interface SyncTableRowColumn {
  name: string;
  alias?: string;
  type?: string;
}

export interface SyncTableRowSnapshot {
  key: string;
  values: Record<string, unknown>;
}

export interface SyncTableRowsPage {
  items: SyncTableRowSnapshot[];
  columns: SyncTableRowColumn[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

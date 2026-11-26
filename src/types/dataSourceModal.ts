/** Modo del modal de fuente de datos */
export enum DataSourceModalMode {
  Create = 'create',
  Edit = 'edit',
}
/** Tipos de eventos del historial de actividad de una fuente. */
export enum LogEventType {
  ConnectionCreated = 'connectionCreated',
  SyncStarted = 'syncStarted',
  SyncCompleted = 'syncCompleted',
  SyncFailed = 'syncFailed',
  ConfigUpdated = 'configUpdated',
}

/** Entrada del historial de actividad. */
export interface LogEntry {
  id: string;
  eventType: LogEventType;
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
      event: LogEntry;
    }
  | {
      kind: 'sync';
      id: string;
      syncRunId: string;
      timestamp: string;
      status: string;
      trigger: string;
      totalTables: number;
      completedTableCount: number;
      failedTableCount: number;
      totalProcessedRows: number;
      events: LogEntry[];
    };

/** Props del modal principal de fuente de datos */
export interface DataSourceModalProps {
  mode: DataSourceModalMode;
  dataSourceId?: string;
  initialSyncRunId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

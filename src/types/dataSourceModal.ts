/** Modo del modal de fuente de datos */
export enum DataSourceModalMode {
  Create = 'create',
  Edit = 'edit',
}

/** Tipos de eventos del log de actividad */
export enum LogEventType {
  ConnectionCreated = 'connectionCreated',
  SyncStarted = 'syncStarted',
  SyncCompleted = 'syncCompleted',
  SyncFailed = 'syncFailed',
  ConfigUpdated = 'configUpdated',
}

/** Entrada del log de actividad */
export interface LogEntry {
  id: string;
  eventType: LogEventType;
  timestamp: Date;
  executedBy: string;
  details?: string;
}

/** Props del modal principal de fuente de datos */
export interface DataSourceModalProps {
  mode: DataSourceModalMode;
  dataSourceId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

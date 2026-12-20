export type TableSyncState = 'pending' | 'processing' | 'done' | 'error';

export interface TableSyncProgress {
  name: string;
  state: TableSyncState;
  error?: string;
}

export interface SyncProgressSnapshot {
  dbId: string;
  totalTables: number;
  tables: TableSyncProgress[];
  startedAt: number;
  finishedAt?: number;
}

/**
 * Rastrea en memoria el progreso tabla-por-tabla de una actualización
 * (`overwriteTables`) para que el cliente pueda consultarlo por polling
 * mientras corre "Actualizar tablas". Sigue el mismo patrón de singleton en
 * memoria que `SyncLockManager`/`DeletionQueue`: sujeto a la misma limitación
 * de no sobrevivir entre instancias serverless distintas, pero suficiente
 * para mostrar progreso en el caso común (misma instancia atendiendo la
 * petición que dispara el sync y la que hace polling).
 */
class SyncProgressTracker {
  private static _instance: SyncProgressTracker | undefined;
  private snapshots: Map<string, SyncProgressSnapshot>;

  private constructor() {
    this.snapshots = new Map();
  }

  static getInstance(): SyncProgressTracker {
    if (!SyncProgressTracker._instance) {
      SyncProgressTracker._instance = new SyncProgressTracker();
    }
    return SyncProgressTracker._instance;
  }

  start(dbId: string, tableNames: string[]): void {
    this.snapshots.set(dbId, {
      dbId,
      totalTables: tableNames.length,
      tables: tableNames.map(name => ({ name, state: 'pending' })),
      startedAt: Date.now(),
    });
  }

  setTableState(dbId: string, tableName: string, state: TableSyncState, error?: string): void {
    const snapshot = this.snapshots.get(dbId);
    const table = snapshot?.tables.find(t => t.name === tableName);
    if (table) {
      table.state = state;
      table.error = error;
    }
  }

  finish(dbId: string): void {
    const snapshot = this.snapshots.get(dbId);
    if (snapshot) snapshot.finishedAt = Date.now();
  }

  get(dbId: string): SyncProgressSnapshot | undefined {
    return this.snapshots.get(dbId);
  }
}

export default SyncProgressTracker;

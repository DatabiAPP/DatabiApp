class SyncLockManager {
  private static _instance: SyncLockManager | undefined;
  private activeUpdates: Set<string>;

  private constructor() {
    this.activeUpdates = new Set<string>();
  }

  static getInstance(): SyncLockManager {
    if (!SyncLockManager._instance) {
      SyncLockManager._instance = new SyncLockManager();
    }
    return SyncLockManager._instance;
  }

  /**
   * Intenta adquirir lock para una DB. Retorna true si se adquirió, false si ya está bloqueada
   */
  tryLock(dbId: string): boolean {
    if (this.activeUpdates.has(dbId)) {
      return false;
    }
    this.activeUpdates.add(dbId);
    return true;
  }

  /**
   * Libera el lock de una DB
   */
  unlock(dbId: string): void {
    this.activeUpdates.delete(dbId);
  }

  /**
   * Verifica si una DB está siendo actualizada
   */
  isLocked(dbId: string): boolean {
    return this.activeUpdates.has(dbId);
  }

  /**
   * Retorna todas las DBs actualmente en sincronización
   */
  getActiveLocks(): string[] {
    return Array.from(this.activeUpdates);
  }
}

export default SyncLockManager;



class DeletionQueue {
  private static _instance: DeletionQueue | undefined;
  private queued: Set<string>;
  private actorsById: Map<string, string>;

  private constructor() {
    this.queued = new Set<string>();
    this.actorsById = new Map<string, string>();
  }

  static getInstance(): DeletionQueue {
    if (!DeletionQueue._instance) {
      DeletionQueue._instance = new DeletionQueue();
    }
    return DeletionQueue._instance;
  }

  enqueue(id: string, actorId?: string) {
    this.queued.add(id);
    if (actorId) this.actorsById.set(id, actorId);
  }

  getActor(id: string): string | undefined {
    return this.actorsById.get(id);
  }

  remove(id: string) {
    this.queued.delete(id);
    this.actorsById.delete(id);
  }

  isQueued(id: string): boolean {
    return this.queued.has(id);
  }

  list(): string[] {
    return Array.from(this.queued);
  }
}

export default DeletionQueue;



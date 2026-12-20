class DeletionQueue {
  private static _instance: DeletionQueue | undefined;
  private queued: Set<string>;

  private constructor() {
    this.queued = new Set<string>();
  }

  static getInstance(): DeletionQueue {
    if (!DeletionQueue._instance) {
      DeletionQueue._instance = new DeletionQueue();
    }
    return DeletionQueue._instance;
  }

  enqueue(id: string) {
    this.queued.add(id);
  }

  remove(id: string) {
    this.queued.delete(id);
  }

  isQueued(id: string): boolean {
    return this.queued.has(id);
  }

  list(): string[] {
    return Array.from(this.queued);
  }
}

export default DeletionQueue;



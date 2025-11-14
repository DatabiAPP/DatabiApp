import mongoose from 'mongoose';

export default class DynamicModelRegistry {
  private static _instance: DynamicModelRegistry | undefined;
  private dynamicModels: Map<string, mongoose.Model<Record<string, unknown>>>;

  private constructor() {
    this.dynamicModels = new Map<string, mongoose.Model<Record<string, unknown>>>();
  }

  static getInstance(): DynamicModelRegistry {
    if (!DynamicModelRegistry._instance) {
      DynamicModelRegistry._instance = new DynamicModelRegistry();
    }
    return DynamicModelRegistry._instance;
  }

  sanitizeName(name: string): string {
    return String(name)
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toLowerCase();
  }

  buildCollectionName(tableName: string, dbId: string): string {
    const sanitized = this.sanitizeName(tableName);
    return `${sanitized}_${dbId}`;
  }

  getDynamicModel(collectionName: string): mongoose.Model<Record<string, unknown>> {
    const modelKey = `Dyn_${collectionName}`;
    if (this.dynamicModels.has(modelKey)) return this.dynamicModels.get(modelKey)!;

    const schema = new mongoose.Schema({}, { strict: false });

    const existing = (mongoose.models as Record<string, unknown>)[modelKey];
    const model =
      (existing as mongoose.Model<Record<string, unknown>> | undefined) ||
      mongoose.model<Record<string, unknown>>(modelKey, schema, collectionName);

    this.dynamicModels.set(modelKey, model);

    return model;
  }
}

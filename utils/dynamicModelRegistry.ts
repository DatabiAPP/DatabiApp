import mongoose from 'mongoose';
import type { IParam } from '@ikxvxn/databi-sharedtypes';
import { sanitizeName } from './sanitizeUtils.js';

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
  getCollectionName(tableName: string, dbId: string): string {
    const sanitized = sanitizeName(tableName);
    return `${sanitized}_${dbId}`;
  }

  private getModelKey(collectionName: string): string {
    return `Dyn_${collectionName}`;
  }

  private mapFieldTypeToMongoose(typeName?: string) {
    if (!typeName) return mongoose.Schema.Types.Mixed;
    switch (typeName.toLowerCase()) {
      case 'string':
        return String;
      case 'number':
      case 'int':
      case 'float':
        return Number;
      case 'boolean':
      case 'bool':
        return Boolean;
      case 'date':
      case 'datetime':
        return Date;
      case 'array':
        return Array;
      case 'object':
        return Object;
      default:
        return mongoose.Schema.Types.Mixed;
    }
  }

  private buildSchemaFromParams(params?: IParam[]) {
    if (!params || params.length === 0) {
      return new mongoose.Schema({}, { strict: false, versionKey: false });
    }
    const def: Record<string, unknown> = {};
    for (const p of params) {
      const type = this.mapFieldTypeToMongoose(p.type);
      if (type === Array) {
        def[p.name] = [{ type: mongoose.Schema.Types.Mixed }];
      } else {
        def[p.name] = { type, unique: p.isKey === true };
      }
    }
    return new mongoose.Schema(def, { strict: true, versionKey: false });
  }

  getDynamicModel(
    collectionName: string,
    params?: IParam[]
  ): mongoose.Model<Record<string, unknown>> {
    const modelKey = this.getModelKey(collectionName);
    if (this.dynamicModels.has(modelKey)) return this.dynamicModels.get(modelKey)!;

    const schema = this.buildSchemaFromParams(params);

    const existing = (mongoose.models as Record<string, unknown>)[modelKey];
    const model =
      (existing as mongoose.Model<Record<string, unknown>> | undefined) ||
      mongoose.model<Record<string, unknown>>(modelKey, schema, collectionName);

    this.dynamicModels.set(modelKey, model);

    return model;
  }

  /**
   * Elimina un modelo del registro y de mongoose
   */
  removeModel(collectionName: string): void {
    const modelKey = this.getModelKey(collectionName);
    this.dynamicModels.delete(modelKey);

    // Usar cast para evitar errores de readonly en mongoose.models
    const models = mongoose.models as Record<string, unknown>;
    delete models[modelKey];
  }

  /**
   * Elimina todas las colecciones dinámicas asociadas a una fuente de datos externa
   */
  async dropCollectionsForDb(dbId: string, tables: { name: string }[]): Promise<void> {
    const db = mongoose.connection.db!;

    for (const table of tables) {
      const collectionName = this.getCollectionName(table.name, dbId);

      try {
        const exists = await db.listCollections({ name: collectionName }).hasNext();

        if (exists) {
          await db.dropCollection(collectionName);
          console.log(`Colección eliminada: ${collectionName}`);
        }

        this.removeModel(collectionName);
      } catch (err) {
        console.warn(`No se pudo eliminar colección ${collectionName}:`, (err as Error).message);
      }
    }
  }
}

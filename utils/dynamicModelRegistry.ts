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

  // La clave incluye el nombre de la conexión para no cruzar modelos entre tenants.
  private getModelKey(conn: mongoose.Connection, collectionName: string): string {
    return `${conn.name}__Dyn_${collectionName}`;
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
      if (p.computed === true) continue;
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
    conn: mongoose.Connection,
    collectionName: string,
    params?: IParam[]
  ): mongoose.Model<Record<string, unknown>> {
    const modelKey = this.getModelKey(conn, collectionName);
    if (this.dynamicModels.has(modelKey)) return this.dynamicModels.get(modelKey)!;

    const schema = this.buildSchemaFromParams(params);

    // Registrar el modelo en la conexión del tenant, no en la conexión global.
    const model =
      (conn.models[collectionName] as mongoose.Model<Record<string, unknown>>) ??
      conn.model<Record<string, unknown>>(collectionName, schema, collectionName);

    this.dynamicModels.set(modelKey, model);
    return model;
  }

  /**
   * Elimina un modelo del registro y de la conexión del tenant.
   */
  removeModel(conn: mongoose.Connection, collectionName: string): void {
    const modelKey = this.getModelKey(conn, collectionName);
    this.dynamicModels.delete(modelKey);
    const models = conn.models as Record<string, unknown>;
    delete models[collectionName];
  }

  /**
   * Elimina todas las colecciones dinámicas asociadas a una fuente de datos externa.
   * Opera sobre la BD del tenant, nunca sobre la BD central.
   */
  async dropCollectionsForDb(
    conn: mongoose.Connection,
    dbId: string,
    tables: { name: string }[]
  ): Promise<void> {
    const db = conn.db!;

    for (const table of tables) {
      const collectionName = this.getCollectionName(table.name, dbId);

      try {
        const exists = await db.listCollections({ name: collectionName }).hasNext();

        if (exists) {
          await db.dropCollection(collectionName);
          console.log(`Colección eliminada: ${collectionName}`);
        }

        this.removeModel(conn, collectionName);
      } catch (err) {
        console.warn(`No se pudo eliminar colección ${collectionName}:`, (err as Error).message);
      }
    }
  }
}

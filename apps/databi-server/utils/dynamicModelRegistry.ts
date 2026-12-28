import mongoose from 'mongoose';
import type { IParam } from '@ikxvxn/databi-sharedtypes';
import { sanitizeName } from './sanitizeUtils.js';
import { IMPORTED_AT_FIELD } from './importDateMetadata.js';
import { getTenantIndexDefinitions } from '../reports/tenantIndexDefinitions.js';
import { logger } from './logger.js';

export default class DynamicModelRegistry {
  private static _instance: DynamicModelRegistry | undefined;
  private dynamicModels: Map<string, mongoose.Model<Record<string, unknown>>>;
  private indexedCollections: Set<string>;

  private constructor() {
    this.dynamicModels = new Map<string, mongoose.Model<Record<string, unknown>>>();
    this.indexedCollections = new Set<string>();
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

  private buildSchemaFromParams(params?: IParam[], tableOrCollectionName?: string) {
    const def: Record<string, unknown> = {
      [IMPORTED_AT_FIELD]: { type: Date },
    };
    for (const p of params ?? []) {
      if (p.name === IMPORTED_AT_FIELD) continue;

      const type = this.mapFieldTypeToMongoose(p.type);
      if (type === Array) {
        def[p.name] = [{ type: mongoose.Schema.Types.Mixed }];
      } else {
        def[p.name] = { type, unique: p.isKey === true };
      }
    }
    const schema = new mongoose.Schema(def, {
      strict: Boolean(params?.length),
      versionKey: false,
    });
    schema.index({ [IMPORTED_AT_FIELD]: 1 }, { sparse: true });
    if (tableOrCollectionName) {
      for (const indexSpec of getTenantIndexDefinitions(tableOrCollectionName, params)) {
        schema.index(indexSpec);
      }
    }
    return schema;
  }

  private ensureIndexesInBackground(
    model: mongoose.Model<Record<string, unknown>>,
    modelKey: string,
    collectionName: string
  ): void {
    if (this.indexedCollections.has(modelKey)) return;
    this.indexedCollections.add(modelKey);
    if (typeof model.createIndexes !== 'function') return;
    void model.createIndexes().catch((err: unknown) => {
      this.indexedCollections.delete(modelKey);
      logger.warn({
        event: 'tenant.indexes.create_failed',
        collectionName,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }

  getDynamicModel(
    conn: mongoose.Connection,
    collectionName: string,
    params?: IParam[],
    tableName?: string
  ): mongoose.Model<Record<string, unknown>> {
    const modelKey = this.getModelKey(conn, collectionName);
    if (this.dynamicModels.has(modelKey)) {
      const existing = this.dynamicModels.get(modelKey)!;
      this.ensureIndexesInBackground(existing, modelKey, collectionName);
      return existing;
    }

    const schema = this.buildSchemaFromParams(params, tableName ?? collectionName);

    // Registrar el modelo en la conexión del tenant, no en la conexión global.
    const model =
      (conn.models[collectionName] as mongoose.Model<Record<string, unknown>>) ??
      conn.model<Record<string, unknown>>(collectionName, schema, collectionName);

    this.dynamicModels.set(modelKey, model);
    this.ensureIndexesInBackground(model, modelKey, collectionName);
    return model;
  }

  /**
   * Elimina un modelo del registro y de la conexión del tenant.
   */
  removeModel(conn: mongoose.Connection, collectionName: string): void {
    const modelKey = this.getModelKey(conn, collectionName);
    this.dynamicModels.delete(modelKey);
    this.indexedCollections.delete(modelKey);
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

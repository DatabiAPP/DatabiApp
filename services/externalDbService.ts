import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import mongoose from 'mongoose';
import type { z } from 'zod';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import {
  type DataSourceDetailResponse,
  type SyncRunSummary,
  type IExternalDb,
  type TypeOfOrigin,
  type LogicalRuleExpression,
  defaultTablesByExternalDb,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';
import { validateAndGetUniqueKey } from '../utils/dbUtils.js';
import { normalizeTypeOfOrigin } from '../utils/modelUtils.js';
import { getOriginHandler } from '../externalDbHelpers/originStrategyHandlers.js';
import SyncLockManager from '../utils/syncLockManager.js';
import DeletionQueue from '../utils/deletionQueue.js';
import { syncSingleDB } from '../externalDbHelpers/externalDbGenericMaster.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { createSyncRun } from './syncRunService.js';
import { recordDataSourceConfigurationUpdate } from './dataSourceActivityService.js';
import { serializeExternalDb } from '../utils/externalDbResponse.js';
import type { externalDbSchemas, tableSchema } from '../schemas/externalDb.js';

type ExternalDbCreateFields = Omit<z.output<typeof externalDbSchemas.create.body>, 'companyId'>;
type ExternalDbCreate = Pick<ExternalDbCreateFields, 'name' | 'endpointUrl'> &
  Partial<Omit<ExternalDbCreateFields, 'name' | 'endpointUrl'>>;
type TableFields = z.output<typeof tableSchema>;
type TableParamFields = NonNullable<TableFields['params']>[number];
type TableParamInput = Pick<TableParamFields, 'name' | 'type'> &
  Partial<Omit<TableParamFields, 'name' | 'type'>>;
type TableCreate = Pick<TableFields, 'name'> & TableUpdate;
type ExternalDbUpdate = Partial<z.output<typeof externalDbSchemas.update.body>>;
type TableUpdate = Partial<Omit<z.output<typeof externalDbSchemas.updateTable.body>, 'params'>> & {
  params?: TableParamInput[];
};

// Convertir id a ObjectId; rechaza formatos inválidos con 400 en vez de dejar
// que el BSONError se propague como un 500 sin contexto.
const oid = (id: string) => {
  assertOrThrow(Types.ObjectId.isValid(id), 400, getServerTexts().ERR_EXTERNAL_DB_ID_INVALID);
  return new Types.ObjectId(id);
};

/**
 * Obtiene la BD externa o lanza 404. Devuelve el documento completo.
 * Reutilizable por cualquier servicio que necesite acceder a una BD externa.
 */
export async function getExternalDbOrThrow(
  externalDbId: string,
  lang?: string
): Promise<IExternalDb> {
  const t = getServerTexts(lang);
  const db = await ExternalDb.findById(oid(externalDbId)).exec();
  assertOrThrow(db, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
  const normalizedOrigin = normalizeTypeOfOrigin(db.typeOfOrigin);
  if (normalizedOrigin && normalizedOrigin !== db.typeOfOrigin) {
    db.typeOfOrigin = normalizedOrigin as IExternalDb['typeOfOrigin'];
    await db.save();
  }
  return db;
}

/**
 * Obtiene una tabla específica dentro de una BD externa, o lanza 404.
 * Reutilizable por cualquier servicio que necesite acceder a una tabla.
 */
export { getTableOrThrow } from '../reports/reportTableUtils.js';

// Verificar existencia de DB (helper privado interno)
async function ensureDbExists(externalDbId: string, lang?: string) {
  const t = getServerTexts(lang);
  const exists = await ExternalDb.exists({ _id: oid(externalDbId) });
  assertOrThrow(exists, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
}

// Ping a external DB by its URL
export const pingExternalDbByDbURL = async (
  endpointUrl: string,
  typeOfOrigin: TypeOfOrigin,
  token?: string
): Promise<boolean> => {
  const handler = getOriginHandler(typeOfOrigin);
  return handler.pingDbByUrl(endpointUrl, token);
};

// Actualización atómica genérica sobre tablas
async function atomicTableUpdate(
  externalDbId: string,
  filter: FilterQuery<IExternalDb>,
  update: UpdateQuery<IExternalDb>,
  session?: mongoose.ClientSession
) {
  const query = ExternalDb.findOneAndUpdate({ _id: oid(externalDbId), ...filter }, update, {
    new: true,
  });

  if (session) query.session(session);

  const updated = await query.exec();

  if (updated) return updated;

  await ensureDbExists(externalDbId);
  assertOrThrow(false, 404, getServerTexts().ERR_TABLE_NOT_FOUND_GENERIC);
}

// CRUD ExternalDb ---------------------------------------------

export const getExternalDbById = async (id: string) => {
  return serializeExternalDb(await getExternalDbOrThrow(id));
};

export const createExternalDb = async (
  { tables: _tables, ...configuration }: ExternalDbCreate & {
    companyId: string | Types.ObjectId;
    tables?: never;
  },
  session?: mongoose.ClientSession
) => {
  if (session) {
    const [created] = await ExternalDb.create([configuration], { session });
    return created;
  }
  return await new ExternalDb(configuration).save();
};

export const updateExternalDb = async (
  id: string,
  updates: ExternalDbUpdate,
  updatedBy?: string
) => {
  const session = await mongoose.startSession();
  assertOrThrow(session, 503, getServerTexts().ERR_SESSION_FAILED);
  let updated: IExternalDb | null = null;
  try {
    await session.withTransaction(async () => {
      const existing = await ExternalDb.findById(oid(id)).session(session).exec();
      assertOrThrow(existing, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
      const previous = existing.toObject() as Record<string, unknown>;
      const changedFields = Object.entries(updates)
        .filter(([key, value]) => JSON.stringify(previous[key]) !== JSON.stringify(value))
        .map(([key]) => key);

      updated = await ExternalDb.findByIdAndUpdate(id, updates, {
        new: true,
        runValidators: true,
        session,
      }).exec();
      assertOrThrow(updated, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
      if (changedFields.length > 0) {
        await recordDataSourceConfigurationUpdate({
          externalDbId: String(updated._id),
          companyId: String(updated.companyId),
          changedFields,
          ...(updatedBy ? { executedBy: updatedBy } : {}),
          session,
        });
      }
    });
  } finally {
    await session.endSession();
  }

  assertOrThrow(updated, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
  return serializeExternalDb(updated);
};

export const deleteExternalDb = async (id: string) => {
  const db = await ExternalDb.findById(id).exec();
  assertOrThrow(db, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);

  // Eliminar colecciones dinámicas de la BD del tenant, no de la BD central.
  // Si no hay companyId/dataDbName (entrada muy antigua sin backfill), se omite
  // el drop de colecciones pero igual se borra el documento de ExternalDb.
  const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.js');
  const company = await Company.findById(db.companyId).select('dataDbName').lean();
  if (company?.dataDbName) {
    const tenantConn = getTenantConnection(company.dataDbName);
    await DynamicModelRegistry.getInstance().dropCollectionsForDb(tenantConn, id, db.tables);
  }

  await ExternalDb.findByIdAndDelete(id).exec();
  return db;
};

type DeleteResult =
  | { queued: true }
  | { queued: false; deleted: DataSourceDetailResponse };

export const requestDeleteExternalDb = async (id: string): Promise<DeleteResult> => {
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();

  if (lockManager.isLocked(id)) {
    deletionQueue.enqueue(id);
    return { queued: true };
  }

  const deleted = serializeExternalDb(await deleteExternalDb(id));
  return { queued: false, deleted };
};

// Operaciones sobre tablas --------------------------------------

// Crear tabla
export const addTableToExternalDb = async (
  externalDbId: string,
  table: TableCreate,
  session?: mongoose.ClientSession
) => {
  const query = ExternalDb.findById(oid(externalDbId)).select('typeOfOrigin');
  if (session) query.session(session);
  const db = await query.exec();
  assertOrThrow(db, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
  const origin = normalizeTypeOfOrigin(db.typeOfOrigin) as TypeOfOrigin | undefined;
  if (origin) {
    const imports = getOriginHandler(origin).imports ?? [];
    assertOrThrow(!imports.some(route => route.source.name === table.name), 400, getServerTexts().ERR_TABLE_NOT_FOUND(table.name));
    if (imports.some(route => route.storageTable === table.name)) {
      const definition = defaultTablesByExternalDb[TypeOfOriginEnum[origin]]?.find(candidate => candidate.table === table.name);
      assertOrThrow(definition, 400, getServerTexts().ERR_TABLE_NOT_FOUND(table.name));
      table = { name: definition.table, alias: table.alias ?? definition.alias, params: definition.fields, initiallySynced: false };
    }
  }
  validateAndGetUniqueKey(table);

  return atomicTableUpdate(
    externalDbId,
    { 'tables.name': { $ne: table.name } },
    { $push: { tables: table } },
    session
  );
};

// Editar tabla existente
export const updateTableToExternalDb = async (
  externalDbId: string,
  tableName: string,
  updates: TableUpdate
) => {
  // Si el payload incluye cambios en params, validar uniqueKey
  if (updates.params) {
    const db = await getExternalDbOrThrow(externalDbId);
    const origin = db.typeOfOrigin;
    if (origin && getOriginHandler(origin).imports?.some(route => route.storageTable === tableName)) {
      const definition = defaultTablesByExternalDb[TypeOfOriginEnum[origin]]?.find(candidate => candidate.table === tableName);
      assertOrThrow(definition, 400, getServerTexts().ERR_TABLE_NOT_FOUND(tableName));
      updates = { ...updates, params: definition.fields };
    }
    validateAndGetUniqueKey({ name: tableName, params: updates.params });
  }

  // No permite cambiar el name
  const set: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(updates)) {
    if (key !== 'name') {
      set[`tables.$.${key}`] = val;
    }
  }

  return atomicTableUpdate(externalDbId, { 'tables.name': tableName }, { $set: set });
};

// Eliminar tabla
export const removeTableFromExternalDb = async (externalDbId: string, tableName: string) => {
  return atomicTableUpdate(
    externalDbId,
    { 'tables.name': tableName },
    { $pull: { tables: { name: tableName } } }
  );
};

// Upsert incremental por lote: crea o actualiza (por `name`) solo las tablas
// recibidas, sin tocar el resto del array `tables`. Reutiliza las mismas
// operaciones atómicas por tabla que usan add/updateTableToExternalDb.
export const upsertTablesBatch = async (externalDbId: string, tables: TableCreate[]) => {
  const db = await getExternalDbOrThrow(externalDbId);
  const existingNames = new Set(db.tables.map(table => table.name));

  let updated: IExternalDb | null = null;
  for (const table of tables) {
    updated = existingNames.has(table.name)
      ? await updateTableToExternalDb(externalDbId, table.name, table)
      : await addTableToExternalDb(externalDbId, table);
  }

  return updated;
};

// Crear base externa con tablas en una sola operación atómica
export const createExternalDbWithTables = async (
  { tables, ...configuration }: ExternalDbCreate & { tables?: TableCreate[] },
  companyId: string,
  requestedBy?: string
): Promise<DataSourceDetailResponse & { sync: SyncRunSummary; syncRunId: string }> => {
  // Incluir companyId en el documento para que sync y lecturas puedan
  // enrutar a la BD correcta del tenant desde el primer momento.
  const payloadWithOwner = { ...configuration, companyId: oid(companyId) };

  const session = await mongoose.startSession();
  const t = getServerTexts();
  assertOrThrow(session, 503, t.ERR_SESSION_FAILED);

  try {
    const persistedDb = await session.withTransaction(async () => {
      // Paso 1: Crear la base externa sin tablas (con companyId)
      const newDb = await createExternalDb(payloadWithOwner, session);
      assertOrThrow(newDb, 500, t.ERR_EXTERNAL_DB_CREATE_FAILED);

      const dbId = String(newDb._id);

      // Paso 2: Agregar cada tabla usando el método existente
      if (tables && tables.length > 0) {
        for (const table of tables) {
          await addTableToExternalDb(dbId, table, session);
        }
      }

      // Paso 3: Asociar a la compañía
      await Company.findByIdAndUpdate(
        companyId,
        { $addToSet: { externalDbs: newDb._id } },
        { session }
      ).exec();

      // Obtener el documento final
      const createdDb: IExternalDb | null = await ExternalDb.findById(newDb._id).session(session).exec();
      assertOrThrow(createdDb, 500, t.ERR_EXTERNAL_DB_CREATE_FAILED);
      return createdDb;
    });

    const syncRun = await createSyncRun({
      externalDbId: String(persistedDb._id),
      companyId,
      tableNames: persistedDb.tables.map(table => table.name),
      trigger: 'initial',
      ...(requestedBy ? { requestedBy } : {}),
    });

    void syncSingleDB(persistedDb, {
      runId: syncRun.id,
      companyId,
      trigger: 'initial',
      ...(requestedBy ? { requestedBy } : {}),
    }).catch(err => {
      console.error(
        `[createExternalDbWithTables] Error en sync inicial de "${persistedDb.name}":`,
        err
      );
    });

    // Crear VirtualParams por defecto para las tablas que los tengan definidos.
    autoCreateDefaultVirtualParams(persistedDb).catch(err => {
      console.warn('[createExternalDbWithTables] Error creando VirtualParams por defecto:', err);
    });

    return {
      ...serializeExternalDb(persistedDb),
      status: 'syncing',
      sync: syncRun,
      syncRunId: syncRun.id,
    };
  } finally {
    session.endSession();
  }
};

// ── Auto-creación de VirtualParams por defecto ────────────────────────────────

type TableSuggestionExt = {
  table: string;
  defaultParams?: Array<{
    name?: string;
    parameterType?: string;
    populationMethod?: string;
    categories?: string[];
    discreteCount?: number;
    expression?: LogicalRuleExpression;
  }>;
};

/**
 * Crea (o reutiliza) los VirtualParams definidos en `defaultParams` de
 * `defaultTablesByExternalDb` para cada tabla de la conexión.
 * Se llama de forma fire-and-forget tras la sincronización inicial.
 */
async function autoCreateDefaultVirtualParams(externalDb: IExternalDb): Promise<void> {
  const dbId = String(externalDb._id);
  // typeOfOrigin es la clave string del enum; defaultTablesByExternalDb está indexado por el valor numérico.
  const numericKey = (TypeOfOriginEnum as unknown as Record<string, number | undefined>)[
    String(externalDb.typeOfOrigin)
  ];
  const suggestions: TableSuggestionExt[] =
    numericKey !== undefined
      ? (defaultTablesByExternalDb as Record<number, TableSuggestionExt[]>)[numericKey] ?? []
      : [];

  // Import dinámico para romper dependencia circular (externalDbService ← virtualParamService ← externalDbService).
  const { createVirtualParam } = await import('./virtualParamService.js');

  for (const suggestion of suggestions) {
    if (!suggestion.defaultParams?.length) continue;

    for (const dp of suggestion.defaultParams) {
      if (!dp.name || !dp.parameterType) continue;
      try {
        await createVirtualParam({
          externalDbId: dbId,
          tableName: suggestion.table,
          name: dp.name,
          parameterType: dp.parameterType as
            | 'text'
            | 'category'
            | 'numeric_continuous'
            | 'numeric_discrete'
            | 'geolocation',
          populationMethod: (dp.populationMethod as 'manual' | 'excel' | 'logical_rule') ?? 'excel',
          categories: dp.categories,
          discreteCount: dp.discreteCount,
          expression: dp.expression,
        });
      } catch (err) {
        console.warn(
          `[autoCreateDefaultVirtualParams] No se pudo crear "${dp.name}" en ${suggestion.table}:`,
          (err as Error)?.message
        );
      }
    }
  }
}

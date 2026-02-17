import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.ts';
import { Company } from '../models/companyModel.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { getServerTexts } from '../i18n/index.ts';
import { type IExternalDb, type ITable, type TypeOfOrigin } from '@ikxvxn/databi-sharedtypes';
import { validateAndGetUniqueKey } from '../utils/dbUtils.ts';
import { getOriginHandler } from '../externalDbHelpers/originStrategyHandlers.ts';
import SyncLockManager from '../utils/syncLockManager.ts';
import DeletionQueue from '../utils/deletionQueue.ts';
import { syncSingleDB } from '../externalDbHelpers/externalDbGenericMaster.ts';

type ExternalDbPayload = Partial<IExternalDb>;
type TablePayload = Partial<ITable>;

// Convertir id a ObjectId
const oid = (id: string) => new Types.ObjectId(id);

/**
 * Obtiene la BD externa o lanza 404. Devuelve el documento completo.
 * Reutilizable por cualquier servicio que necesite acceder a una BD externa.
 */
export async function getExternalDbOrThrow(externalDbId: string, lang?: string): Promise<IExternalDb> {
  const t = getServerTexts(lang);
  const db = await ExternalDb.findById(oid(externalDbId)).exec();
  assertOrThrow(db, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
  return db;
}

/**
 * Obtiene una tabla específica dentro de una BD externa, o lanza 404.
 * Reutilizable por cualquier servicio que necesite acceder a una tabla.
 */
export function getTableOrThrow(db: IExternalDb, tableName: string, lang?: string): ITable {
  const t = getServerTexts(lang);
  const table = db.tables.find((t: ITable) => t.name === tableName);
  assertOrThrow(table, 404, t.ERR_TABLE_NOT_FOUND(tableName));
  return table;
}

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
  return getExternalDbOrThrow(id);
};

export const createExternalDb = async (
  payload: ExternalDbPayload,
  session?: mongoose.ClientSession
) => {
  const { tables, ...clean } = payload;

  // No crear tablas aquí — eso se hace explícitamente con addTable.
  if (session) {
    const [created] = await ExternalDb.create([clean], { session });
    return created;
  }
  return await new ExternalDb(clean).save();
};

export const updateExternalDb = async (id: string, updates: ExternalDbPayload) => {
  const updated = await ExternalDb.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).exec();

  assertOrThrow(updated, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
  return updated;
};

export const deleteExternalDb = async (id: string) => {
  const db = await ExternalDb.findById(id).exec();
  assertOrThrow(db, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);

  // Eliminar colecciones dinámicas asociadas antes de borrar el documento
  const { default: DynamicModelRegistry } = await import('../utils/dynamicModelRegistry.ts');
  await DynamicModelRegistry.getInstance().dropCollectionsForDb(id, db.tables);

  await ExternalDb.findByIdAndDelete(id).exec();
  return db;
};

export interface DeleteResult {
  queued: boolean;
  deleted?: IExternalDb;
}

export const requestDeleteExternalDb = async (id: string): Promise<DeleteResult> => {
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();

  if (lockManager.isLocked(id)) {
    deletionQueue.enqueue(id);
    return { queued: true };
  }

  const deleted = await deleteExternalDb(id);
  return { queued: false, deleted };
};

// Operaciones sobre tablas --------------------------------------

// Crear tabla
export const addTableToExternalDb = async (
  externalDbId: string,
  table: ITable,
  session?: mongoose.ClientSession
) => {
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
  updates: TablePayload
) => {
  // Si el payload incluye cambios en params, validar uniqueKey
  if (updates.params) {
    const temp: ITable = { name: tableName, params: updates.params } as ITable;
    validateAndGetUniqueKey(temp);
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

// Crear base externa con tablas en una sola operación atómica
export const createExternalDbWithTables = async (payload: ExternalDbPayload, companyId: string) => {
  const { tables } = payload;

  const session = await mongoose.startSession();
  assertOrThrow(session, 503, getServerTexts().ERR_SESSION_FAILED);

  try {
    let createdDb: IExternalDb | null = null;

    await session.withTransaction(async () => {
      // Paso 1: Crear la base externa sin tablas
      const newDb = await createExternalDb(payload, session);
      assertOrThrow(newDb, 500, getServerTexts().ERR_EXTERNAL_DB_CREATION_FAILED);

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
      createdDb = await ExternalDb.findById(newDb._id).session(session).exec();
    });

    syncSingleDB(createdDb as unknown as IExternalDb);

    return createdDb;
  } finally {
    session.endSession();
  }
};

import pLimit from 'p-limit';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.ts';
import type { IExternalDB, ITable, IParam } from '../interfaces/externalDbInterfaces.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';
import { getOriginHandler } from './originStrategyHandlers.ts';
import type { OriginHandler } from './originStrategyHandlers.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { getDynamicModel, computePageMaxTs, getUniqueKeyField } from '../utils/dbUtils.ts';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.ts';
import SyncLockManager from '../utils/syncLockManager.ts';

//pLimit define el límite de promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

async function syncSingleDB(db: IExternalDB) {
  const dbId = String(db._id);
  const lockManager = SyncLockManager.getInstance();

  assertOrThrow(
    lockManager.tryLock(dbId),
    409,
    `${db.name} - Sincronización ya en progreso, omitiendo...`
  );

  try {
    console.log(`${db.name} - Paso [1/3]: iniciando sincronización de tablas...`);

    const handler = getOriginHandler(db.typeOfOrigin || '');
    if (!Array.isArray(db.tables) || db.tables.length === 0) {
      console.warn(`${db.name} - Paso [1/3]: no hay tablas que sincronizar`);
      return;
    }

    async function startRequiredSession(): Promise<mongoose.ClientSession> {
      const session = await mongoose.startSession();
      assertOrThrow(session, 503, 'No se pudo iniciar sesión de base de datos DATABI');
      return session;
    }

    async function performSync(
      handler: OriginHandler,
      db: IExternalDB,
      table: ITable,
      DynModel: mongoose.Model<any>,
      session: mongoose.ClientSession
    ) {
      let pageToken: string | undefined = undefined;

      do {
        const result = (await handler.syncTable(db, table, pageToken)) as IQueryResult;
        const data: Record<string, unknown>[] = Array.isArray(result.data) ? result.data : [];

        const pageMaxTs = computePageMaxTs(data, table.initialSyncField);

        await session.withTransaction(async () => {
          !table.initiallySynced
            ? await DynModel.insertMany(data, { ordered: false, session })
            : await DynModel.bulkWrite(buildBulkUpsertOperations(table, data), {
                ordered: false,
                session,
              });

          table.lastSync = pageMaxTs ?? new Date();
          await db.save({ session });
        });

        pageToken = result.nextPageToken;
      } while (pageToken);

      // Marcar como sincronizada inicialmente cuando pageToken sea null
      await session.withTransaction(async () => {
        table.initiallySynced = true;
        await db.save({ session });
      });
    }

    async function processTable(
      handler: OriginHandler,
      db: IExternalDB,
      table: ITable,
      index: number
    ) {
      console.log(
        `${db.name} - Paso [2/3]: sincronizando ${table.name} → tabla (${index + 1} de ${
          db.tables.length
        })`
      );

      const totalTables = db.tables.length;

      const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
        table.name,
        String(db._id)
      );

      const DynModel = getDynamicModel(collectionName, table.params);

      const session = await startRequiredSession();

      try {
        await performSync(handler, db, table, DynModel, session);
      } finally {
        session.endSession();
      }

      console.log(
        `${db.name} - Paso [2/3]: sincronizado ${table.name} → tabla (${
          index + 1
        } de ${totalTables})`
      );
    }

    const tasks = db.tables.map((table, index) =>
      limit(() => processTable(handler, db, table, index))
    );

    await Promise.allSettled(tasks);

    console.log(`${db.name} - Paso [3/3]: sincronización completa.`);
  } catch (err) {
    console.error(`${db.name}: ERROR - sincronización fallida`, (err as Error).message);
  } finally {
    lockManager.unlock(dbId);
  }
}

export async function syncAllDatabases() {
  console.log('DATABI MAIN - sincronización global de BDs:', new Date().toISOString());

  const allDbs: IExternalDB[] = await ExternalDb.find();

  //esto permite actualizar los orígenes de múltiples empresas en paralelo
  const dbTasks = allDbs.map(db => limit(() => syncSingleDB(db)));
  await Promise.allSettled(dbTasks);

  console.log('DATABI MAIN - Sincronización global de BDs completa\n');
}

function buildBulkUpsertOperations(table: ITable, data: Record<string, unknown>[]) {
  // Asume que la tabla ya fue validada en el controller
  const key = getUniqueKeyField(table);

  const ops = data.map(record => {
    const keyValue = record[key];
    console.log(key, keyValue, record);
    return {
      updateOne: {
        filter: { [key]: keyValue },
        update: { $set: record },
        upsert: true,
      },
    };
  });

  return ops;
}

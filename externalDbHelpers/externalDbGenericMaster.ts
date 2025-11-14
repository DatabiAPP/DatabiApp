import pLimit from 'p-limit';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.ts';
import type { IExternalDB, ITable } from '../interfaces/externalDbInterfaces.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';
import { getOriginHandler } from './originStrategyHandlers.ts';
import type { OriginHandler } from './originStrategyHandlers.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { buildCollectionName, getDynamicModel, computePageMaxTs } from '../utils/dbUtils.ts';

const activeUpdates = new Set();

//pLimit define el límite de promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

async function syncSingleDB(db: IExternalDB) {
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

      activeUpdates.add(String(db._id) + table.name);

      const totalTables = db.tables.length;

      // Preparar colección/modelo dinámico
      const collectionName = buildCollectionName(table.name, String(db._id));
      const DynModel = getDynamicModel(collectionName);

      const session = await startRequiredSession();
      try {
        let pageToken: string | undefined = undefined;
        let firstPage = true;

        do {
          const result = (await handler.syncTable(db, table, pageToken)) as IQueryResult;
          const data: Record<string, unknown>[] = Array.isArray(result.data) ? result.data : [];

          let pageMaxTs: Date | undefined;
          if (table.syncField) {
            pageMaxTs = computePageMaxTs(data, table.syncField);
          }

          await session.withTransaction(async () => {
            if (firstPage && !table.lastSync) {
              await DynModel.deleteMany({}, { session });
            }

            if (data.length) {
              await DynModel.insertMany(data, { ordered: false, session });
            }

            table.lastSync = pageMaxTs ?? new Date();
            await db.save({ session });
          });

          firstPage = false;
          pageToken = result.nextPageToken ?? undefined;
        } while (pageToken);
      } finally {
        session.endSession();
        activeUpdates.delete(String(db._id) + table.name);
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

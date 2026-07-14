import pLimit from 'p-limit';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import type { IExternalDb, ITable, IParam, IQueryResult } from '@ikxvxn/databi-sharedtypes';
import { getOriginHandler } from './originStrategyHandlers.js';
import type { OriginHandler } from './originStrategyHandlers.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getDynamicModel, computePageMaxTs, getUniqueKeyField } from '../utils/dbUtils.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import SyncLockManager from '../utils/syncLockManager.js';
import DeletionQueue from '../utils/deletionQueue.js';
import * as externalDbService from '../services/externalDbService.js';

//pLimit define el límite de promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

export async function syncSingleDB(db: IExternalDb) {
  const dbId = String(db._id);
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();

  assertOrThrow(lockManager.tryLock(dbId), 409, getServerTexts().ERR_SYNC_IN_PROGRESS(db.name));
  //Tengo que revisar todo esto del delete... porque siguen habiendo errores.
  // If deletion was requested while acquiring lock, perform deletion and stop
  if (deletionQueue.isQueued(dbId)) {
    console.log(`${db.name} - Deletion queued, aborting sync and deleting entry`);
    try {
      await externalDbService.deleteExternalDb(dbId);
      try {
        deletionQueue.remove(dbId);
      } catch (e) {
        // non-fatal
      }
    } catch (err) {
      console.error(`${db.name} - Error deleting while queued:`, (err as Error).message);
    }
    lockManager.unlock(dbId);
    return;
  }

  // Resolver la BD del tenant dueño de esta conexión.
  // companyId se guarda en ExternalDb; las entradas viejas
  // lo reciben vía backfill (Etapa 8). Sin él no se puede enrutar el sync.
  const company = await Company.findById(db.companyId).select('dataDbName').lean();
  if (!company?.dataDbName) {
    console.error(`${db.name}: ExternalDb sin companyId/dataDbName — se omite el sync`);
    lockManager.unlock(dbId);
    return;
  }
  const tenantConn = getTenantConnection(company.dataDbName);

  try {
    console.log(`${db.name} - Paso [1/3]: iniciando sincronización de tablas...`);

    const handler = getOriginHandler(db.typeOfOrigin || '');
    if (!Array.isArray(db.tables) || db.tables.length === 0) {
      console.warn(`${db.name} - Paso [1/3]: no hay tablas que sincronizar`);
      return;
    }

    // La sesión se abre sobre la conexión del tenant para que las escrituras
    // de datos (DynModel) sean transaccionales en esa BD.
    // ExternalDb (BD central) no puede participar en esta misma sesión porque
    // vive en una conexión distinta; sus updates se hacen fuera de la transacción.
    async function startRequiredSession(
      conn: mongoose.Connection
    ): Promise<mongoose.ClientSession> {
      const session = await conn.startSession();
      assertOrThrow(session, 503, getServerTexts().ERR_SESSION_FAILED);
      return session;
    }

    async function performSync(
      handler: OriginHandler,
      db: IExternalDb,
      table: ITable,
      DynModel: mongoose.Model<any>,
      session: mongoose.ClientSession
    ) {
      let pageToken: string | undefined = undefined;

      do {
        const result = (await handler.syncTable(db, table, pageToken)) as IQueryResult;
        const data: Record<string, unknown>[] = Array.isArray(result.data) ? result.data : [];

        const pageMaxTs = computePageMaxTs(data, table.progressiveSyncField);

        // If deletion was requested, abort before writing
        if (deletionQueue.isQueued(dbId)) {
          console.log(`${db.name} - Deletion requested, aborting before DB write`);
          assertOrThrow(false, 409, 'Deletion requested');
        }

        // Escribir datos del tenant dentro de la transacción del tenant.
        await session.withTransaction(async () => {
          !table.initiallySynced
            ? await DynModel.insertMany(data, { ordered: false, session })
            : await DynModel.bulkWrite(buildBulkUpsertOperations(table, data), {
                ordered: false,
                session,
              });
        });

        // Actualizar metadata del ExternalDb fuera de la sesión del tenant:
        // ExternalDb vive en la BD central (distinta conexión de Mongoose) y
        // no puede participar en la misma transacción que los datos del tenant.
        table.lastSync = pageMaxTs ?? new Date();
        await db.save();

        pageToken = result.nextPageToken;
      } while (pageToken);

      // Marcar como sincronizada inicialmente cuando pageToken sea null
      try {
        if (deletionQueue.isQueued(dbId)) {
          console.log(`${db.name} - Deletion queued, stopping sync before final mark`);
          assertOrThrow(false, 409, 'Deletion requested');
        }

        table.initiallySynced = true;
        await db.save();
      } catch (err) {
        if ((err as Error).message === 'Deletion requested') {
          return;
        }
        throw err;
      }
    }

    async function processTable(
      handler: OriginHandler,
      db: IExternalDb,
      table: ITable,
      index: number,
      tenantConn: mongoose.Connection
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

      // getDynamicModel recibe la conexión del tenant — los datos se escriben
      // en tenant_<companyId>, nunca en la BD central. (Strategy no se toca)
      const DynModel = getDynamicModel(tenantConn, collectionName, table.params);

      const session = await startRequiredSession(tenantConn);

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
      limit(() => processTable(handler, db, table, index, tenantConn))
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

  const allDbs: IExternalDb[] = await ExternalDb.find();

  //esto permite actualizar los orígenes de múltiples empresas en paralelo
  const dbTasks = allDbs.map(db => limit(() => syncSingleDB(db)));
  await Promise.allSettled(dbTasks);

  console.log('DATABI MAIN - Sincronización global de BDs completa\n');
}

function buildBulkUpsertOperations(table: ITable, data: Record<string, unknown>[]) {
  const key = getUniqueKeyField(table);

  const ops = data.map(record => {
    const keyValue = record[key];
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

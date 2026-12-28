import pLimit from 'p-limit';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.js';
import VirtualParam from '../models/virtualParamModel.js';
import { Company } from '../models/companyModel.js';
import {
  SyncModeEnum,
  type IExternalDb,
  type ITable,
  type IParam,
  type IQueryResult,
} from '@ikxvxn/databi-sharedtypes';
import { getOriginHandler } from './originStrategyHandlers.js';
import type { OriginHandler } from './originStrategyHandlers.js';
import { reconcileQuickBooksCurrencyParams } from './quickBooksDesktopHandler.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getDynamicModel, computePageMaxTs, getUniqueKeyField } from '../utils/dbUtils.js';
import {
  buildBulkInsertOnlyOperations,
  buildBulkUpsertOperations as buildUpsertOperations,
} from '../utils/bulkInsertOnlyOperations.js';
import { prepareImportRecord } from '../utils/importDateMetadata.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import SyncLockManager from '../utils/syncLockManager.js';
import DeletionQueue from '../utils/deletionQueue.js';
import * as externalDbService from '../services/externalDbService.js';
import {
  createSyncRun,
  failSyncRun,
  finalizeSyncRun,
  markRunSyncing,
  prepareTableRetry,
  recordInsertedRows,
  startTableAttempt,
  updateTableProgress,
} from '../services/syncRunService.js';
import type { SyncProcessingPhase, SyncTableStatus, SyncTrigger } from '@ikxvxn/databi-sharedtypes';

export interface SyncExecutionContext {
  runId?: string;
  companyId?: string;
  requestedBy?: string;
  trigger?: SyncTrigger;
  retryTableName?: string;
  retryAttempt?: number;
  insertOnly?: boolean;
}

interface TableProgressReporter {
  runId?: string;
  companyId?: string;
  tableName: string;
  attempt?: number;
  setStatus(
    status: SyncTableStatus,
    phase?: SyncProcessingPhase,
    errorMessage?: string,
    errorCode?: string
  ): Promise<void>;
  addProcessedRows(rows: number): Promise<void>;
  addRowChanges(rows: Record<string, unknown>[], updatedRows: number): Promise<void>;
}

function getErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

function createTableProgressReporter(
  context: SyncExecutionContext | undefined,
  companyId: string,
  externalDbId: string,
  table: ITable,
  attempt: number | undefined
): TableProgressReporter {
  const tableName = table.name;
  return {
    runId: context?.runId,
    companyId,
    tableName,
    attempt,
    async setStatus(status, phase, errorMessage, errorCode) {
      if (!context?.runId || attempt === undefined) return;
      await updateTableProgress({
        runId: context.runId,
        companyId,
        tableName,
        attempt,
        status,
        ...(phase ? { phase } : {}),
        ...(errorMessage ? { errorMessage } : {}),
        ...(errorCode ? { errorCode } : {}),
      });
    },
    async addProcessedRows(rows) {
      if (!context?.runId || attempt === undefined || rows <= 0) return;
      await updateTableProgress({
        runId: context.runId,
        companyId,
        tableName,
        attempt,
        incrementRows: rows,
      });
    },
    async addRowChanges(rows, updatedRows) {
      if (!context?.runId || attempt === undefined) return;
      await recordInsertedRows({
        runId: context.runId,
        companyId,
        externalDbId,
        tableName,
        table,
        rows,
        updatedRows,
      });
    },
  };
}

//pLimit define el límite de promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

// Actualiza atómicamente los flags de sync de UNA tabla por nombre en vez de
// mutar el documento `db` compartido y llamar a db.save(). Varias tablas de
// la misma conexión se procesan en paralelo (pLimit); si todas comparten el
// mismo documento Mongoose y cada una llama a db.save(), la versión (__v) de
// las que pierden la carrera queda desactualizada y Mongoose lanza
// VersionError — error que Promise.allSettled traga en silencio, dejando esa
// tabla sin lastSync/initiallySynced aunque el sync se reporte como exitoso.
async function saveTableSyncState(
  dbId: string,
  tableName: string,
  fields: Partial<Pick<ITable, 'lastSync' | 'initiallySynced'>>
) {
  const set: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(fields)) {
    set[`tables.$.${key}`] = val;
  }
  await ExternalDb.updateOne({ _id: dbId, 'tables.name': tableName }, { $set: set });
}

export async function syncSingleDB(db: IExternalDb, context: SyncExecutionContext = {}) {
  const dbId = String(db._id);
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();
  let runId = context.runId;
  const companyId = context.companyId ?? String(db.companyId);

  assertOrThrow(lockManager.tryLock(dbId), 409, getServerTexts().ERR_SYNC_IN_PROGRESS(db.name));
  //Tengo que revisar todo esto del delete... porque siguen habiendo errores.
  // If deletion was requested while acquiring lock, perform deletion and stop
  if (deletionQueue.isQueued(dbId)) {
    console.log(`${db.name} - Deletion queued, aborting sync and deleting entry`);
    try {
      if (runId) {
        await failSyncRun(runId, companyId, 'Deletion requested');
      }
      await externalDbService.deleteExternalDb(dbId, deletionQueue.getActor(dbId));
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
    try {
      if (runId) {
        await failSyncRun(runId, companyId, getServerTexts().ERR_COMPANY_NO_TENANT_DB);
      }
    } finally {
      lockManager.unlock(dbId);
    }
    return;
  }
  const tenantConn = getTenantConnection(company.dataDbName);

  try {
    console.log(`${db.name} - Paso [1/3]: iniciando sincronización de tablas...`);

    const handler = getOriginHandler(db.typeOfOrigin || '');
    if (!Array.isArray(db.tables) || db.tables.length === 0) {
      console.warn(`${db.name} - Paso [1/3]: no hay tablas que sincronizar`);
      if (runId) await finalizeSyncRun(runId, companyId);
      return;
    }

    if (!runId) {
      const run = await createSyncRun({
        externalDbId: dbId,
        companyId,
        tableNames: db.tables.map(table => table.name),
        trigger: context.trigger ?? 'automatic',
        ...(context.requestedBy ? { requestedBy: context.requestedBy } : {}),
      });
      runId = run.id;
    }
    const execution: SyncExecutionContext = { ...context, runId, companyId };
    await markRunSyncing(runId, companyId);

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
      session: mongoose.ClientSession,
      reporter: TableProgressReporter
    ) {
      let pageToken: string | undefined = undefined;

      do {
        await reporter.setStatus('loading', 'loading');
        const result = (await handler.syncTable(db, table, pageToken)) as IQueryResult;
        const data: Record<string, unknown>[] = Array.isArray(result.data) ? result.data : [];

        const pageMaxTs = computePageMaxTs(data, table.progressiveSyncField);

        // If deletion was requested, abort before writing
        if (deletionQueue.isQueued(dbId)) {
          console.log(`${db.name} - Deletion requested, aborting before DB write`);
          assertOrThrow(false, 409, 'Deletion requested');
        }

        // Escribir datos del tenant dentro de la transacción del tenant.
        await reporter.setStatus('writing', 'writing');
        const importedAt = getQuickBooksImportTimestamp(db);
        const importedData = data.map(record => prepareImportRecord(record, importedAt));
        let insertedRows = data.map(record => prepareImportRecord(record));
        let updatedRows = 0;
        await session.withTransaction(async () => {
          !table.initiallySynced
            ? await DynModel.insertMany(importedData, { ordered: false, session })
            : await (async () => {
                const result = await DynModel.bulkWrite(
                  buildBulkUpsertOperations(table, data, undefined, importedAt),
                  { ordered: false, session }
                );
                const insertedIndexes = new Set(
                  Object.keys(result.upsertedIds ?? {}).map(index => Number(index))
                );
                insertedRows = data
                  .filter((_, index) => insertedIndexes.has(index))
                  .map(record => prepareImportRecord(record));
                updatedRows = result.matchedCount;
              })();
        });
        await reporter.addProcessedRows(data.length);
        await reporter.addRowChanges(insertedRows, updatedRows);

        // Actualizar metadata del ExternalDb fuera de la sesión del tenant:
        // ExternalDb vive en la BD central (distinta conexión de Mongoose) y
        // no puede participar en la misma transacción que los datos del tenant.
        // Update atómico por nombre de tabla (no db.save()) — varias tablas de
        // esta misma conexión se sincronizan en paralelo (ver saveTableSyncState).
        table.lastSync = pageMaxTs ?? new Date();
        await saveTableSyncState(dbId, table.name, { lastSync: table.lastSync });

        pageToken = result.nextPageToken;
      } while (pageToken);

      // Marcar como sincronizada inicialmente cuando pageToken sea null
      try {
        if (deletionQueue.isQueued(dbId)) {
          console.log(`${db.name} - Deletion queued, stopping sync before final mark`);
          assertOrThrow(false, 409, 'Deletion requested');
        }

        table.initiallySynced = true;
        await saveTableSyncState(dbId, table.name, { initiallySynced: true });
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

      if (String(db.typeOfOrigin) === 'quickbooks_desktop') {
        const { params: reconciledParams, added } = reconcileQuickBooksCurrencyParams(table);
        if (added.length > 0) {
          table.params = reconciledParams;
          await ExternalDb.updateOne(
            { _id: dbId, 'tables.name': table.name },
            { $push: { 'tables.$.params': { $each: added } } }
          );
          DynamicModelRegistry.getInstance().removeModel(tenantConn, collectionName);
          console.log(
            `[QuickBooks Desktop] Campos de moneda agregados a ${table.name}: ${added.map(p => p.name).join(', ')}`
          );
        }
      }

      // getDynamicModel recibe la conexión del tenant — los datos se escriben
      // en tenant_<companyId>, nunca en la BD central. (Strategy no se toca)
      const DynModel = getDynamicModel(tenantConn, collectionName, table.params);

      const session = await startRequiredSession(tenantConn);
      const attempt = execution.runId
        ? await startTableAttempt(execution.runId, companyId, table.name)
        : undefined;
      const reporter = createTableProgressReporter(execution, companyId, dbId, table, attempt);

      try {
        if (
          !(await performRoutedImports(
            handler,
            db,
            table,
            DynModel,
            session,
            deletionQueue,
            false,
            reporter
          ))
        ) {
          await performSync(handler, db, table, DynModel, session, reporter);
        }
        await reporter.setStatus('completed', 'finalizing');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await reporter.setStatus('failed', 'unknown', message, getErrorCode(error));
        throw error;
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

    const results = await Promise.allSettled(tasks);
    const failed: Record<string, string> = {};
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        const reason = result.reason as Error | undefined;
        failed[db.tables[index].name] = reason?.message ?? String(reason);
      }
    });

    if (Object.keys(failed).length > 0) {
      console.error(`${db.name} - Paso [3/3]: tablas con error:`, failed);
    }

    await finalizeSyncRun(
      runId,
      companyId,
      Object.keys(failed).length > 0 ? `${Object.keys(failed).length} tabla(s) fallaron` : undefined
    );

    console.log(
      `${db.name} - Paso [3/3]: sincronización completa (${
        db.tables.length - Object.keys(failed).length
      } ok, ${Object.keys(failed).length} con error).`
    );
  } catch (err) {
    console.error(`${db.name}: ERROR - sincronización fallida`, (err as Error).message);
    if (runId) {
      await failSyncRun(runId, companyId, (err as Error).message);
    }
  } finally {
    lockManager.unlock(dbId);
  }
}

export async function getStartupSyncDatabases(): Promise<IExternalDb[]> {
  // Las fuentes inactivas no deben consultar su origen durante el arranque.
  return ExternalDb.find({
    syncMode: { $ne: SyncModeEnum.inactive },
  }).exec();
}

export async function syncAllDatabases() {
  console.log('DATABI MAIN - sincronización global de BDs:', new Date().toISOString());

  const allDbs = await getStartupSyncDatabases();

  //esto permite actualizar los orígenes de múltiples empresas en paralelo
  const dbTasks = allDbs.map(db => limit(() => syncSingleDB(db)));
  await Promise.allSettled(dbTasks);

  console.log('DATABI MAIN - Sincronización global de BDs completa\n');
}

function getQuickBooksImportTimestamp(db: IExternalDb): Date | undefined {
  return String(db.typeOfOrigin) === 'quickbooks_desktop' ? new Date() : undefined;
}

function buildBulkUpsertOperations(
  table: ITable,
  data: Record<string, unknown>[],
  unset?: Record<string, 1>,
  importedAt?: Date
) {
  const key = getUniqueKeyField(table);
  return buildUpsertOperations(key, data, unset, importedAt);
}

// ---------------------------------------------------------------------
// El cron lee el dataset completo; la actualización manual usa checkpoints
// por importación cuando están disponibles.
// ---------------------------------------------------------------------

async function performRoutedImports(
  handler: OriginHandler,
  db: IExternalDb,
  table: ITable,
  model: mongoose.Model<Record<string, unknown>>,
  session: mongoose.ClientSession,
  deletionQueue: DeletionQueue,
  full: boolean,
  reporter?: TableProgressReporter,
  insertOnly = false
): Promise<boolean> {
  const imports = handler.imports?.filter(route => route.storageTable === table.name);
  if (!imports?.length) return false;

  const dbId = String(db._id);
  const checkpoints = (table as ITable & { importCheckpoints?: Map<string, Date> })
    .importCheckpoints;
  const parameterDocuments = await VirtualParam.find({
    externalDbId: dbId,
    tableName: table.name,
  })
    .select('name -_id')
    .lean()
    .exec();
  const parameterNames = parameterDocuments.map(parameter => parameter.name);
  const key = getUniqueKeyField(table);
  if (parameterNames.includes(key)) throw new Error(getServerTexts().ERR_ITEM_IMPORT_INVALID(key));
  await model.init();

  for (const route of imports) {
    const unset = Object.fromEntries(
      (route.inapplicableFields ?? [])
        .filter(field => !parameterNames.includes(field))
        .map(field => [field, 1 as const])
    );
    const source = {
      ...route.source,
      lastSync: full ? undefined : checkpoints?.get(route.source.name),
    };
    let pageToken: string | undefined;
    let checkpoint = checkpoints?.get(source.name);
    const seenTokens = new Set<string>();
      let pageNumber = 0;

    do {
        pageNumber += 1;
        console.log(
          `${db.name} - Items/${source.name} - página ${pageNumber}: solicitando datos`
        );
      await reporter?.setStatus('loading', `loading:${source.name}:${pageNumber}`);
        let result: IQueryResult;
        try {
          result = await handler.syncTable(db, source, pageToken);
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          const routeError = new Error(
            getServerTexts().ERR_ITEM_IMPORT_ROUTE_FAILED(source.name, pageNumber, detail)
          );
          const errorCode = getErrorCode(error);
          if (errorCode) Object.assign(routeError, { code: errorCode });
          throw routeError;
        }
      const records = result.data.map(record => {
        const normalized = route.normalize(record);
        for (const name of parameterNames) delete normalized[name];
        return normalized;
      });
        console.log(
          `${db.name} - Items/${source.name} - página ${pageNumber}: ${records.length} fila(s)${
            result.nextPageToken ? ', hay más páginas' : ', ruta completada'
          }`
        );
      if (deletionQueue.isQueued(dbId)) throw new Error('Deletion requested');
      if (records.length) {
        await reporter?.setStatus('writing', 'writing');
        const importedAt = getQuickBooksImportTimestamp(db);
        const operations = insertOnly
          ? buildBulkInsertOnlyOperations(key, records, unset, importedAt)
          : buildBulkUpsertOperations(table, records, unset, importedAt);
        const discriminator = route.discriminatorField;
        if (discriminator && !insertOnly) {
          for (const [index, operation] of operations.entries()) {
            const revisionField = source.progressiveSyncField;
            const revision = revisionField ? records[index][revisionField] : undefined;
            operation.updateOne.filter.$or = [
              { [discriminator]: records[index][discriminator] },
              { [discriminator]: { $exists: false } },
              ...(revisionField && revision != null
                ? [{ [revisionField]: { $lt: revision } }]
                : []),
            ];
          }
        }
        let rowsWritten = records.length;
        let insertedRecords = records;
        let updatedRows = 0;
        try {
          await session.withTransaction(async () => {
            const result = await model.bulkWrite(operations, { ordered: true, session });
            const insertedIndexes = new Set(
              Object.keys(result.upsertedIds ?? {}).map(index => Number(index))
            );
            insertedRecords = records
              .filter((_, index) => insertedIndexes.has(index))
              .map(record => prepareImportRecord(record));
            if (insertOnly) {
              rowsWritten = result.upsertedCount;
            } else {
              updatedRows = result.matchedCount;
            }
          });
        } catch (error) {
          if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            throw new Error(getServerTexts().ERR_TABLE_IMPORT_IDENTITY_CONFLICT);
          }
          throw error;
        }
        await reporter?.addProcessedRows(rowsWritten);
        await reporter?.addRowChanges(insertedRecords, updatedRows);
      }
      const pageMax = computePageMaxTs(result.data, source.progressiveSyncField);
      if (pageMax && (!checkpoint || pageMax > checkpoint)) checkpoint = pageMax;
      pageToken = result.nextPageToken;
      if (pageToken) {
        if (seenTokens.has(pageToken))
          throw new Error(getServerTexts().ERR_ITEM_IMPORT_INVALID('nextPageToken'));
        seenTokens.add(pageToken);
      }
    } while (pageToken);

    if (checkpoint) {
      await ExternalDb.updateOne(
        { _id: dbId, 'tables.name': table.name },
        {
          $max: { [`tables.$.importCheckpoints.${source.name}`]: checkpoint },
        }
      );
    }
  }

  await saveTableSyncState(dbId, table.name, { lastSync: new Date(), initiallySynced: true });
  return true;
}

async function performTableMerge(
  handler: OriginHandler,
  db: IExternalDb,
  table: ITable,
  DynModel: mongoose.Model<any>,
  session: mongoose.ClientSession,
  deletionQueue: DeletionQueue,
  reporter?: TableProgressReporter,
  insertOnly = false
): Promise<void> {
  const dbId = String(db._id);
  let pageToken: string | undefined = undefined;

  // Se conserva lastSync solo para consultas manuales incrementales que tengan
  // un campo progresivo configurado y un checkpoint previo.
  const tableForQuery = {
    ...(typeof (table as any).toObject === 'function' ? (table as any).toObject() : table),
    lastSync: insertOnly && table.progressiveSyncField ? table.lastSync : undefined,
  } as ITable;

  do {
    await reporter?.setStatus('loading', 'loading');
    const result = (await handler.syncTable(db, tableForQuery, pageToken)) as IQueryResult;
    const data: Record<string, unknown>[] = Array.isArray(result.data) ? result.data : [];

    if (deletionQueue.isQueued(dbId)) {
      console.log(`${db.name} - Deletion requested, aborting before manual update write`);
      assertOrThrow(false, 409, 'Deletion requested');
    }

    if (data.length > 0) {
      await reporter?.setStatus('writing', 'writing');
      let rowsWritten = data.length;
      const importedAt = getQuickBooksImportTimestamp(db);
      let insertedRecords = data.map(record => prepareImportRecord(record));
      let updatedRows = 0;
      await session.withTransaction(async () => {
        const operations = insertOnly
          ? buildBulkInsertOnlyOperations(getUniqueKeyField(table), data, undefined, importedAt)
          : buildBulkUpsertOperations(table, data, undefined, importedAt);
        const result = await DynModel.bulkWrite(operations, {
          ordered: false,
          session,
        });
        const insertedIndexes = new Set(
          Object.keys(result.upsertedIds ?? {}).map(index => Number(index))
        );
        insertedRecords = data
          .filter((_, index) => insertedIndexes.has(index))
          .map(record => prepareImportRecord(record));
        if (insertOnly) {
          rowsWritten = result.upsertedCount;
        } else {
          updatedRows = result.matchedCount;
        }
      });
      await reporter?.addProcessedRows(rowsWritten);
      await reporter?.addRowChanges(insertedRecords, updatedRows);
    }

    const pageMaxTs = computePageMaxTs(data, table.progressiveSyncField);
    table.lastSync = pageMaxTs ?? new Date();
    await saveTableSyncState(dbId, table.name, { lastSync: table.lastSync });

    pageToken = result.nextPageToken;
  } while (pageToken);

  try {
    if (deletionQueue.isQueued(dbId)) {
      console.log(`${db.name} - Deletion queued, stopping manual update before final mark`);
      assertOrThrow(false, 409, 'Deletion requested');
    }

    table.initiallySynced = true;
    await saveTableSyncState(dbId, table.name, { initiallySynced: true });
  } catch (err) {
    if ((err as Error).message === 'Deletion requested') {
      return;
    }
    throw err;
  }
}

// Procesa (en paralelo, respetando `limit`) la actualización de un
// subconjunto de tablas de una misma conexión. Compartido entre el cron
// automático (todas las tablas) y la actualización manual (tablas
// específicas). Nunca borra filas existentes (ver performTableMerge).
// Cada tabla se procesa de forma aislada: si una falla (ej. origen externo
// devuelve error), se loggea y se reporta en `failed` en vez de tragarse el
// error silenciosamente y reportar éxito falso.
async function overwriteTables(
  db: IExternalDb,
  tenantConn: mongoose.Connection,
  tablesToProcess: ITable[],
  deletionQueue: DeletionQueue,
  context: SyncExecutionContext
): Promise<{
  succeeded: string[];
  failed: Record<string, string>;
}> {
  const dbId = String(db._id);
  const handler = getOriginHandler(db.typeOfOrigin || '');

  const succeeded: string[] = [];
  const failed: Record<string, string> = {};

  async function processTable(table: ITable, index: number) {
    console.log(
      `${db.name} - Overwrite [2/3]: actualizando ${table.name} (${index + 1} de ${
        tablesToProcess.length
      })`
    );
    const attempt =
      context.retryTableName === table.name && context.retryAttempt !== undefined
        ? context.retryAttempt
        : context.runId
        ? await startTableAttempt(context.runId, context.companyId as string, table.name)
        : undefined;
    const reporter = createTableProgressReporter(
      context,
      context.companyId as string,
      dbId,
      table,
      attempt
    );

    const collectionName = DynamicModelRegistry.getInstance().getCollectionName(table.name, dbId);
    const DynModel = getDynamicModel(tenantConn, collectionName, table.params);

    const session = await tenantConn.startSession();
    assertOrThrow(session, 503, getServerTexts().ERR_SESSION_FAILED);

    try {
      if (
        !(await performRoutedImports(
          handler,
          db,
          table,
          DynModel,
          session,
          deletionQueue,
          !context.insertOnly,
          reporter,
          context.insertOnly
        ))
      ) {
        await performTableMerge(
          handler,
          db,
          table,
          DynModel,
          session,
          deletionQueue,
          reporter,
          context.insertOnly
        );
      }
      succeeded.push(table.name);
      await reporter.setStatus('completed', 'finalizing');
    } catch (err) {
      const message = (err as any)?.response?.data?.message || (err as Error).message;
      console.error(`${db.name} - Overwrite [2/3]: ERROR en ${table.name}:`, message);
      failed[table.name] = message;
      await reporter.setStatus('failed', 'unknown', message, getErrorCode(err));
      return;
    } finally {
      session.endSession();
    }

    console.log(`${db.name} - Overwrite [2/3]: completado ${table.name}`);
  }

  const tasks = tablesToProcess.map((table, index) => limit(() => processTable(table, index)));
  await Promise.allSettled(tasks);

  return { succeeded, failed };
}

export async function fullOverwriteSingleDB(db: IExternalDb, context: SyncExecutionContext = {}) {
  const dbId = String(db._id);
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();

  assertOrThrow(lockManager.tryLock(dbId), 409, getServerTexts().ERR_SYNC_IN_PROGRESS(db.name));

  if (deletionQueue.isQueued(dbId)) {
    console.log(`${db.name} - Deletion queued, aborting overwrite and deleting entry`);
    try {
      await externalDbService.deleteExternalDb(dbId, deletionQueue.getActor(dbId));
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

  const company = await Company.findById(db.companyId).select('dataDbName').lean();
  if (!company?.dataDbName) {
    console.error(`${db.name}: ExternalDb sin companyId/dataDbName — se omite el overwrite`);
    lockManager.unlock(dbId);
    return;
  }
  const tenantConn = getTenantConnection(company.dataDbName);
  const execution: SyncExecutionContext = {
    ...context,
    companyId: context.companyId ?? String(db.companyId),
  };

  try {
    console.log(`${db.name} - Overwrite [1/3]: iniciando actualización completa de tablas...`);

    if (!Array.isArray(db.tables) || db.tables.length === 0) {
      console.warn(`${db.name} - Overwrite [1/3]: no hay tablas configuradas`);
      return;
    }

    if (!execution.runId) {
      const run = await createSyncRun({
        externalDbId: dbId,
        companyId: execution.companyId as string,
        tableNames: db.tables.map((table: ITable) => table.name),
        trigger: execution.trigger ?? 'automatic',
        ...(execution.requestedBy ? { requestedBy: execution.requestedBy } : {}),
      });
      execution.runId = run.id;
    }
    await markRunSyncing(execution.runId, execution.companyId as string);

    const { succeeded, failed } = await overwriteTables(
      db,
      tenantConn,
      db.tables,
      deletionQueue,
      execution
    );
    if (Object.keys(failed).length > 0) {
      console.error(`${db.name} - Overwrite [3/3]: tablas con error:`, failed);
    }

    console.log(
      `${db.name} - Overwrite [3/3]: actualización completa (${succeeded.length} ok, ${
        Object.keys(failed).length
      } con error).`
    );
    await finalizeSyncRun(
      execution.runId,
      execution.companyId as string,
      Object.keys(failed).length > 0 ? `${Object.keys(failed).length} tabla(s) fallaron` : undefined
    );
  } catch (err) {
    console.error(`${db.name}: ERROR - actualización completa fallida`, (err as Error).message);
    if (execution.runId && execution.companyId) {
      await failSyncRun(execution.runId, execution.companyId, (err as Error).message);
    }
  } finally {
    lockManager.unlock(dbId);
  }
}

/**
 * Punto de entrada del cron: solo procesa conexiones con syncMode === automatic.
 * Pensado para ser llamado desde el endpoint que dispara el Vercel Cron Job.
 */
export async function runAutomaticFullOverwriteSync() {
  console.log('DATABI CRON - overwrite completo de BDs automáticas:', new Date().toISOString());

  const dbs: IExternalDb[] = await ExternalDb.find({ syncMode: SyncModeEnum.automatic });

  const tasks = dbs.map(db => limit(() => fullOverwriteSingleDB(db, { trigger: 'automatic' })));
  await Promise.allSettled(tasks);

  console.log(`DATABI CRON - overwrite completo terminado (${dbs.length} conexiones procesadas)\n`);

  return { processed: dbs.length };
}

/**
 * Actualización manual de tablas específicas de UNA conexión (botón
 * "Actualizar tablas"). Recibe companyId + externalDbId (validando que la
 * conexión pertenezca a esa compañía) y una lista de nombres de tabla a
 * actualizar. Las tablas pedidas que no estén configuradas en la conexión se
 * ignoran (best-effort, se reportan en `skipped`).
 *
 * Se consulta el dataset actual de las tablas elegidas y se insertan solo las
 * filas con una clave nueva. Las filas existentes no se modifican y las que
 * ya no vienen del origen tampoco se borran.
 */
export async function overwriteSpecificTables(
  externalDbId: string,
  companyId: string,
  tableNames: string[],
  requestedBy?: string
): Promise<{
  runId: string;
  processed: string[];
  skipped: string[];
  failed: Record<string, string>;
}> {
  const t = getServerTexts();

  const db = await ExternalDb.findById(externalDbId);
  assertOrThrow(db, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);

  assertOrThrow(
    String(db.companyId) === String(companyId),
    403,
    t.ERR_EXTERNAL_DB_COMPANY_MISMATCH
  );

  const dbId = String(db._id);
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();

  assertOrThrow(lockManager.tryLock(dbId), 409, t.ERR_SYNC_IN_PROGRESS(db.name));

  if (deletionQueue.isQueued(dbId)) {
    lockManager.unlock(dbId);
    assertOrThrow(false, 409, t.ERR_DELETION_QUEUED);
  }

  const company = await Company.findById(db.companyId).select('dataDbName').lean();
  if (!company?.dataDbName) {
    lockManager.unlock(dbId);
    assertOrThrow(false, 409, t.ERR_COMPANY_NO_TENANT_DB);
  }
  const tenantConn = getTenantConnection(company.dataDbName);

  const requestedNames = new Set(tableNames);
  const tablesToProcess = db.tables.filter((table: ITable) => requestedNames.has(table.name));
  const foundNames = new Set(tablesToProcess.map((table: ITable) => table.name));
  const skipped = tableNames.filter(name => !foundNames.has(name));

  if (tablesToProcess.length === 0) {
    lockManager.unlock(dbId);
    return { runId: '', processed: [], skipped, failed: {} };
  }

  let runId: string | undefined;
  let succeeded: string[] = [];
  let failed: Record<string, string> = {};
  try {
    const run = await createSyncRun({
      externalDbId,
      companyId,
      tableNames: tablesToProcess.map((table: ITable) => table.name),
      trigger: 'manual',
      ...(requestedBy ? { requestedBy } : {}),
    });
    runId = run.id;
    const execution: SyncExecutionContext = {
      runId,
      companyId,
      trigger: 'manual',
      insertOnly: true,
    };
    await markRunSyncing(runId, companyId);

    console.log(
      `${db.name} - Actualización manual [1/3]: actualizando ${tablesToProcess.length} tabla(s) seleccionadas...`
    );

    ({ succeeded, failed } = await overwriteTables(
      db,
      tenantConn,
      tablesToProcess,
      deletionQueue,
      execution
    ));

    console.log(
      `${db.name} - Actualización manual [3/3]: completado (${succeeded.length} ok, ${
        Object.keys(failed).length
      } con error).`
    );
    await finalizeSyncRun(
      runId,
      companyId,
      Object.keys(failed).length > 0 ? `${Object.keys(failed).length} tabla(s) fallaron` : undefined
    );
  } catch (error) {
    if (runId) {
      await failSyncRun(runId, companyId, error instanceof Error ? error.message : String(error));
    }
    throw error;
  } finally {
    lockManager.unlock(dbId);
  }

  assertOrThrow(runId, 500, t.ERR_SYNC_RUN_NOT_FOUND);
  return {
    runId,
    processed: succeeded,
    skipped,
    failed,
  };
}

export async function retryFailedTable(
  externalDbId: string,
  companyId: string,
  runId: string,
  tableName: string,
  actorId?: string
): Promise<{ runId: string; externalDbId: string; tableName: string; status: 'retrying' }> {
  const t = getServerTexts();
  const db = await ExternalDb.findById(externalDbId);
  assertOrThrow(db, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
  assertOrThrow(
    String(db.companyId) === String(companyId),
    403,
    t.ERR_EXTERNAL_DB_COMPANY_MISMATCH
  );

  const table = db.tables.find((candidate: ITable) => candidate.name === tableName);
  assertOrThrow(table, 404, t.ERR_TABLE_NOT_FOUND(tableName));

  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();
  assertOrThrow(lockManager.tryLock(externalDbId), 409, t.ERR_SYNC_IN_PROGRESS(db.name));

  try {
    assertOrThrow(!deletionQueue.isQueued(externalDbId), 409, t.ERR_DELETION_QUEUED);
    const company = await Company.findById(db.companyId).select('dataDbName').lean();
    assertOrThrow(company?.dataDbName, 409, t.ERR_COMPANY_NO_TENANT_DB);
    const tenantConn = getTenantConnection(company.dataDbName);
    const retry = await prepareTableRetry(runId, companyId, tableName, externalDbId, actorId);
    const execution: SyncExecutionContext = {
      runId,
      companyId,
      trigger: 'retry',
      retryTableName: tableName,
      retryAttempt: retry.attempt,
      insertOnly: retry.originalTrigger === 'manual',
    };
    console.log(`${db.name} - Reintento explícito de ${tableName} en el run ${runId}`);

    void (async () => {
      try {
        const { failed } = await overwriteTables(db, tenantConn, [table], deletionQueue, execution);
        await finalizeSyncRun(runId, companyId);
        if (failed[tableName]) {
          console.warn(
            `${db.name} - Reintento de ${tableName} terminado con error: ${failed[tableName]}`
          );
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        try {
          await failSyncRun(runId, companyId, message);
        } catch (syncError) {
          console.error(
            `${db.name} - No se pudo registrar el fallo del reintento de ${tableName}:`,
            syncError instanceof Error ? syncError.message : String(syncError)
          );
        }
        console.error(`${db.name} - Reintento de ${tableName} fallido:`, message);
      } finally {
        lockManager.unlock(externalDbId);
      }
    })();

    return {
      runId,
      externalDbId,
      tableName,
      status: 'retrying',
    };
  } catch (error) {
    lockManager.unlock(externalDbId);
    throw error;
  }
}

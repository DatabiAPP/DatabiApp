import { isDeepStrictEqual } from 'node:util';
import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import mongoose from 'mongoose';
import type { z } from 'zod';
import ExternalDb from '../models/externalDbModel.js';
import { Company } from '../models/companyModel.js';
import CompanyAdvancedSettingsModel from '../models/companyAdvancedSettingsModel.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import {
  type DataSourceDetailResponse,
  type SyncRunSummary,
  type IExternalDb,
  type ITable,
  type LogChange,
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
import { dataSourceConfigurationLog } from './dataSourceActivityService.js';
import { bumpCompanyReportDataRevision } from '../reports/reportExecutionCache.js';
import { serializeExternalDb } from '../utils/externalDbResponse.js';
import { decrypt } from '../utils/encryptationUtils.js';
import type { externalDbSchemas, tableSchema } from '../schemas/externalDb.js';
import { runWithCompanyLogs, withCompanyLogAfterCommit, type AddCompanyLog } from './logService.js';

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
  actorId?: string,
  transaction?: { session: mongoose.ClientSession; addEvent: AddCompanyLog }
) => {
  const create = async (activeSession: mongoose.ClientSession, emit: AddCompanyLog) => {
    const company = await Company.collection.updateOne(
      { _id: oid(String(configuration.companyId)) },
      { $inc: { advancedSettingsRevision: 1 } },
      { session: activeSession }
    );
    assertOrThrow(company.matchedCount, 404, getServerTexts().ERR_COMPANY_NOT_FOUND);
    const [created] = await ExternalDb.create([configuration], { session: activeSession });
    await Company.collection.updateOne(
      { _id: oid(String(configuration.companyId)) },
      { $addToSet: { externalDbs: created._id } },
      { session: activeSession }
    );
    await bumpCompanyReportDataRevision(String(configuration.companyId), activeSession);
    emit({
      companyId: String(configuration.companyId),
      category: 'data_sources',
      actionCode: 'data_source.created',
      result: 'success',
      actor: actorId ? { type: 'user', id: actorId } : { type: 'system' },
      entity: { type: 'data_source', id: String(created._id), label: created.name },
      changes: [{ id: 'name', field: 'name', after: created.name }],
    });
    return created;
  };
  return transaction
    ? create(transaction.session, transaction.addEvent)
    : runWithCompanyLogs(create);
};

export const updateExternalDb = async (
  id: string,
  updates: ExternalDbUpdate,
  updatedBy?: string
) => {
  let updated: IExternalDb | null = null;
  await runWithCompanyLogs(async (session, addEvent) => {
    const existing = await ExternalDb.findById(oid(id)).session(session).exec();
    assertOrThrow(existing, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
    const previous = existing.toObject() as Record<string, unknown>;

    updated = await ExternalDb.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
      session,
    }).exec();
    assertOrThrow(updated, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
    const updatedValues = updated.toObject() as Record<string, unknown>;
    const changedFields = Object.keys(updates)
      .filter(key => !isDeepStrictEqual(previous[key], updatedValues[key]));
    const identityChanged = changedFields.some(field => {
      if (field === 'endpointUrl') {
        return decrypt(previous.endpointUrl as string) !== decrypt(updatedValues.endpointUrl as string);
      }
      if (field === 'typeOfOrigin') {
        return normalizeTypeOfOrigin(previous.typeOfOrigin) !== normalizeTypeOfOrigin(updatedValues.typeOfOrigin);
      }
      return field === 'auth';
    });
    if (identityChanged && updated.companyId) {
      await ExternalDb.collection.updateOne({ _id: oid(id) }, { $unset: { homeCurrency: '' } }, { session });
      await Company.collection.updateOne(
        { _id: updated.companyId },
        { $inc: { advancedSettingsRevision: 1 } },
        { session }
      );
      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: updated.companyId },
        { $pull: { 'settings.sourceHomeCurrencies': { sourceId: { $regex: `^${String(updated._id)}$`, $options: 'i' } } } },
        { session }
      ).exec();
    }
    if (changedFields.length > 0) {
      if (updated.companyId) {
        await bumpCompanyReportDataRevision(String(updated.companyId), session);
      }
      const event = dataSourceConfigurationLog({
        externalDbId: String(updated._id),
        externalDbName: updated.name,
        companyId: String(updated.companyId),
        changedFields,
        changes: changedFields.map(field => ({
          field,
          before: previous[field],
          after: updatedValues[field],
        })),
        ...(updatedBy ? { executedBy: updatedBy } : {}),
      });
      if (event) addEvent(event);
    }
  });

  assertOrThrow(updated, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
  return serializeExternalDb(updated);
};

export const deleteExternalDb = async (id: string, actorId?: string) => {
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

  await runWithCompanyLogs(async (session, addEvent) => {
    const current = await ExternalDb.findById(id).session(session).exec();
    assertOrThrow(current, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
    if (current.companyId) {
      await Company.collection.updateOne(
        { _id: current.companyId },
        { $inc: { advancedSettingsRevision: 1 } },
        { session }
      );
      await CompanyAdvancedSettingsModel.updateOne(
        { companyId: current.companyId },
        { $pull: { 'settings.sourceHomeCurrencies': { sourceId: { $regex: `^${String(current._id)}$`, $options: 'i' } } } },
        { session }
      ).exec();
    }
    await ExternalDb.deleteOne({ _id: current._id }, { session }).exec();
    if (current.companyId) {
      await bumpCompanyReportDataRevision(String(current.companyId), session);
    }
    addEvent({
      companyId: String(current.companyId),
      category: 'data_sources',
      actionCode: 'data_source.deleted',
      result: 'success',
      actor: actorId ? { type: 'user', id: actorId } : { type: 'system' },
      entity: { type: 'data_source', id: String(current._id), label: current.name },
      changes: [{ id: 'name', field: 'name', before: current.name }],
    });
  });
  return db;
};

type DeleteResult =
  | { queued: true }
  | { queued: false; deleted: DataSourceDetailResponse };

export const requestDeleteExternalDb = async (id: string, actorId?: string): Promise<DeleteResult> => {
  const lockManager = SyncLockManager.getInstance();
  const deletionQueue = DeletionQueue.getInstance();

  if (lockManager.isLocked(id)) {
    deletionQueue.enqueue(id, actorId);
    return { queued: true };
  }

  const deleted = serializeExternalDb(await deleteExternalDb(id, actorId));
  return { queued: false, deleted };
};

// Operaciones sobre tablas --------------------------------------

function tableAuditFields(table: ITable) {
  return {
    name: table.name,
    alias: table.alias,
    progressiveSyncField: table.progressiveSyncField,
    params: table.params?.map(({ name, type, isKey, visible, configurationParam, populationMethod }) => ({
      name, type, isKey, visible, configurationParam, populationMethod,
    })),
  };
}

async function withTableAudit(
  externalDbId: string,
  action: 'created' | 'updated' | 'deleted' | 'upserted',
  tableNames: readonly string[],
  actorId: string | undefined,
  mutate: (session: mongoose.ClientSession, previous: IExternalDb) => Promise<IExternalDb>,
) {
  const { updated } = await withCompanyLogAfterCommit<{ updated: IExternalDb; changes: LogChange[] }>(
    ({ updated, changes }) => changes.length ? {
      companyId: String(updated.companyId),
      category: 'data_sources',
      actionCode: `data_source.tables.${action}`,
      result: 'success',
      actor: actorId ? { type: 'user', id: actorId } : { type: 'system' },
      entity: { type: 'data_source', id: externalDbId, label: updated.name },
      context: {
        dataSource: { type: 'data_source', id: externalDbId, label: updated.name },
        ...(changes.length === 1 && changes[0].entity?.id ? {
          table: changes[0].entity.label ?? changes[0].entity.id,
        } : {}),
      },
      bulk: action === 'upserted' && changes.length > 1,
      changes,
    } : null,
    async session => {
      const previous: IExternalDb | null = await ExternalDb.findById(oid(externalDbId)).session(session).exec();
      assertOrThrow(previous, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
      const oldTables = new Map(previous.tables.map(table => [table.name, tableAuditFields(table)]));
      const updated = await mutate(session, previous);
      const newTables = new Map(updated.tables.map(table => [table.name, tableAuditFields(table)]));
      const changes: LogChange[] = [];
      for (const name of new Set(tableNames)) {
        const before = oldTables.get(name);
        const after = newTables.get(name);
        if (isDeepStrictEqual(before, after)) continue;
        changes.push({
          id: name,
          entity: { type: 'data_source_table', id: name, label: newTables.get(name)?.alias ?? oldTables.get(name)?.alias ?? name },
          field: 'configuration',
          ...(before ? { before } : {}), ...(after ? { after } : {}),
        });
      }
      if (changes.length > 0 && updated.companyId) {
        await bumpCompanyReportDataRevision(String(updated.companyId), session);
      }
      return { updated, changes };
    }
  );
  return updated;
}

// Crear tabla
export const addTableToExternalDb = async (
  externalDbId: string,
  table: TableCreate,
  session?: mongoose.ClientSession,
  actorId?: string
): Promise<IExternalDb> => {
  if (!session) return withTableAudit(externalDbId, 'created', [table.name], actorId,
    active => addTableToExternalDb(externalDbId, table, active));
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
  updates: TableUpdate,
  actorId?: string,
  session?: mongoose.ClientSession
): Promise<IExternalDb> => {
  if (!session) return withTableAudit(externalDbId, 'updated', [tableName], actorId,
    active => updateTableToExternalDb(externalDbId, tableName, updates, actorId, active));
  // Si el payload incluye cambios en params, validar uniqueKey
  if (updates.params) {
    const db = await ExternalDb.findById(oid(externalDbId)).session(session).exec();
    assertOrThrow(db, 404, getServerTexts().ERR_EXTERNAL_DB_NOT_FOUND);
    const origin = normalizeTypeOfOrigin(db.typeOfOrigin) as TypeOfOrigin | undefined;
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

  return atomicTableUpdate(externalDbId, { 'tables.name': tableName }, { $set: set }, session);
};

// Eliminar tabla
export const removeTableFromExternalDb = (externalDbId: string, tableName: string, actorId?: string) =>
  withTableAudit(externalDbId, 'deleted', [tableName], actorId, session => atomicTableUpdate(
    externalDbId,
    { 'tables.name': tableName },
    { $pull: { tables: { name: tableName } } },
    session
  ));

// Cambiar solo las tablas del lote y registrar la operacion en la misma transaccion.
export const upsertTablesBatch = (externalDbId: string, tables: TableCreate[], actorId?: string) => {
  if (!tables.length) return Promise.resolve(null);
  return withTableAudit(externalDbId, 'upserted', tables.map(table => table.name), actorId, async (session, previous) => {
    let updated = previous;
    for (const table of tables) {
      updated = updated.tables.some(current => current.name === table.name)
        ? await updateTableToExternalDb(externalDbId, table.name, table, actorId, session)
        : await addTableToExternalDb(externalDbId, table, session);
    }
    return updated;
  });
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

  const t = getServerTexts();
  const persistedDb = await runWithCompanyLogs(async (session, addEvent) => {
    // Paso 1: Crear la base externa sin tablas (con companyId)
    const newDb = await createExternalDb(payloadWithOwner, requestedBy, { session, addEvent });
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
  autoCreateDefaultVirtualParams(persistedDb, requestedBy).catch(err => {
    console.warn('[createExternalDbWithTables] Error creando VirtualParams por defecto:', err);
  });

  return {
    ...serializeExternalDb(persistedDb),
    status: 'syncing',
    sync: syncRun,
    syncRunId: syncRun.id,
  };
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
async function autoCreateDefaultVirtualParams(
  externalDb: IExternalDb,
  actorId?: string
): Promise<void> {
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
        await createVirtualParam(
          {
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
          },
          undefined,
          actorId ? { actorId } : undefined
        );
      } catch (err) {
        console.warn(
          `[autoCreateDefaultVirtualParams] No se pudo crear "${dp.name}" en ${suggestion.table}:`,
          (err as Error)?.message
        );
      }
    }
  }
}

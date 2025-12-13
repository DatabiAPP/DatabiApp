import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import ExternalDb from '../models/externalDbModel.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { type IExternalDb, type ITable, type TypeOfOrigin } from '@ikxvxn/databi-sharedtypes';
import { validateAndGetUniqueKey } from '../utils/dbUtils.ts';
import { getOriginHandler } from '../externalDbHelpers/originStrategyHandlers.ts';

type ExternalDbPayload = Partial<IExternalDb>;
type TablePayload = Partial<ITable>;

// Convertir id a ObjectId
const oid = (id: string) => new Types.ObjectId(id);

// Verificar existencia de DB
async function ensureDbExists(externalDbId: string) {
  const exists = await ExternalDb.exists({ _id: oid(externalDbId) });
  assertOrThrow(exists, 404, 'Base externa no encontrada');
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
  update: UpdateQuery<IExternalDb>
) {
  const updated = await ExternalDb.findOneAndUpdate({ _id: oid(externalDbId), ...filter }, update, {
    new: true,
  }).exec();

  if (updated) return updated;

  await ensureDbExists(externalDbId);
  assertOrThrow(false, 404, 'Tabla no encontrada');
}

// CRUD ExternalDb ---------------------------------------------

export const getExternalDbById = async (id: string) => {
  const found = await ExternalDb.findById(id).exec();
  assertOrThrow(found, 404, 'Base externa no encontrada');
  return found;
};

export const createExternalDb = async (payload: ExternalDbPayload) => {
  const { tables, ...clean } = payload;

  // No crear tablas aquí — eso se hace explícitamente con addTable.
  return await new ExternalDb(clean).save();
};

export const updateExternalDb = async (id: string, updates: ExternalDbPayload) => {
  const updated = await ExternalDb.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).exec();

  assertOrThrow(updated, 404, 'Base externa no encontrada');
  return updated;
};

export const deleteExternalDb = async (id: string) => {
  const deleted = await ExternalDb.findByIdAndDelete(id).exec();
  assertOrThrow(deleted, 404, 'Base externa no encontrada');
  return deleted;
};

// Operaciones sobre tablas --------------------------------------

// Crear tabla
export const addTableToExternalDb = async (externalDbId: string, table: ITable) => {
  validateAndGetUniqueKey(table);

  return atomicTableUpdate(
    externalDbId,
    { 'tables.name': { $ne: table.name } },
    { $push: { tables: table } }
  );
};

// Editar tabla existente
export const updateTableToExternalDb = async (
  externalDbId: string,
  tableName: string,
  updates: TablePayload
) => {
  // Si el payload incluye cambios en params, validar uniqueKey de forma correcta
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

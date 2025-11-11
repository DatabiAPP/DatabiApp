import { Types, type FilterQuery, type UpdateQuery } from 'mongoose';
import ExternalDb from '../models/externalDbModel.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { type IExternalDB, type ITable } from '../interfaces/externalDbInterfaces.ts';

type ExternalDbPayload = Partial<IExternalDB>;
type TablePayload = Partial<ITable>;

// Helpers para construir operaciones atómicas reutilizables
function buildAddTableQuery(externalDbId: string, table: ITable) {
  type TableNameFilter = FilterQuery<IExternalDB> & { 'tables.name'?: { $ne: string } };
  const filter: TableNameFilter = { _id: new Types.ObjectId(externalDbId), 'tables.name': { $ne: table.name } };
  const update: UpdateQuery<IExternalDB> = { $push: { tables: table } };
  const options = { new: true };
  return { filter, update, options } as const;
}

function buildRemoveTableQuery(externalDbId: string, tableName: string) {
  const filter: FilterQuery<IExternalDB> = { _id: new Types.ObjectId(externalDbId), 'tables.name': tableName };
  const update: UpdateQuery<IExternalDB> = { $pull: { tables: { name: tableName } } };
  const options = { new: true };
  return { filter, update, options } as const;
}

// Obtener ExternalDb por id
export const getExternalDbById = async (id: string) => {
  const found = await ExternalDb.findById(id).exec();
  assertOrThrow(found, 404, 'Base externa no encontrada');
  return found;
};

// Crear nueva ExternalDb (ignora `tables` en el payload para centralizar operaciones)
export const createExternalDb = async (data: ExternalDbPayload) => {
  const { tables, ...payload } = data as ExternalDbPayload & { tables?: ITable[] };
  const newDoc = new ExternalDb(payload as ExternalDbPayload);
  return await newDoc.save();
};

// Actualizar ExternalDb
export const updateExternalDb = async (id: string, updates: ExternalDbPayload) => {
  const updated = await ExternalDb.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true }
  ).exec();
  assertOrThrow(updated, 404, 'Base externa no encontrada');
  return updated;
};

// Borrar ExternalDb
export const deleteExternalDb = async (id: string) => {
  const deleted = await ExternalDb.findByIdAndDelete(id).exec();
  assertOrThrow(deleted, 404, 'Base externa no encontrada');
  return deleted;
};

// Añadir tabla a ExternalDb (operación atómica que evita duplicados por `name`)
export const addTableToExternalDb = async (externalDbId: string, table: TablePayload) => {
  assertOrThrow(table && table.name, 400, 'El nombre de la tabla es requerido');
  
  const { filter, update, options } = buildAddTableQuery(externalDbId, table as ITable);
  const updated = await ExternalDb.findOneAndUpdate(filter, update, options).exec();
  if (updated) return updated;

  // Determinar si ya existía la tabla o si la base externa no existe
  const tableExists = await ExternalDb.exists({ _id: new Types.ObjectId(externalDbId), 'tables.name': table.name });
  if (tableExists) assertOrThrow(false, 409, 'La tabla ya existe');
  assertOrThrow(false, 404, 'Base externa no encontrada');
};

// Eliminar tabla de ExternalDb por nombre
export const removeTableFromExternalDb = async (externalDbId: string, tableName: string) => {
  assertOrThrow(tableName, 400, 'El nombre de la tabla es requerido');
  const { filter, update, options } = buildRemoveTableQuery(externalDbId, tableName);
  const updated = await ExternalDb.findOneAndUpdate(filter, update, options).exec();
  if (updated) return updated;

  // Si no se actualizó: comprobar existencia
  const exists = await ExternalDb.exists({ _id: new Types.ObjectId(externalDbId) });
  assertOrThrow(exists, 404, 'Base externa no encontrada');

  const tableExists = await ExternalDb.exists({ _id: new Types.ObjectId(externalDbId), 'tables.name': tableName });
  assertOrThrow(tableExists, 404, 'Base externa o tabla no encontrada');

  // Fallback
  assertOrThrow(false, 400, 'No se pudo eliminar la tabla');
};

import pLimit from 'p-limit';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.ts';
import type { IExternalDB } from '../interfaces/externalDbInterfaces.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';
import { getOriginHandler } from './originStrategyHandlers.ts';

const activeUpdates = new Set();

//pLimit define el límite de promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

// Cache para modelos dinámicos por colección
const dynamicModels = new Map<string, mongoose.Model<any>>();

function sanitizeName(name: string) {
  return String(name)
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .toLowerCase();
}

function buildCollectionName(tableName: string, dbId: string) {
  const sanitized = sanitizeName(tableName);
  return `${sanitized}_${dbId}`;
}

function getDynamicModel(collectionName: string) {
  const modelKey = `Dyn_${collectionName}`;
  if (dynamicModels.has(modelKey)) return dynamicModels.get(modelKey)!;
  const schema = new mongoose.Schema({}, { strict: false });
  const model =
    (mongoose.models as any)[modelKey] || mongoose.model(modelKey, schema, collectionName);
  dynamicModels.set(modelKey, model);
  return model;
}

async function syncSingleDB(db: IExternalDB) {
  try {
    console.log(`${db.name} - Paso [1/3]: iniciando sincronización de tablas...`);

    const handler = getOriginHandler(db.typeOfOrigin || '');
    if (!Array.isArray(db.tables) || db.tables.length === 0) {
      console.warn(`${db.name} - Paso [1/3]: no hay tablas que sincronizar`);
      return;
    }

    const tasks = db.tables.map((table, index) =>
      limit(async () => {
        try {
          console.log(
            `${db.name} - Paso [2/3]: sincronizando ${table.name} → tabla (${index + 1} de ${
              db.tables.length
            })`
          );

          activeUpdates.add((db._id as any).toString() + table.name);

          let result = (await handler.syncTable(db, table)) as IQueryResult;

          const data = result.data;
          result = (await handler.syncTable(db, table)) as IQueryResult;
          data.push(...result.data);

          // Persiste los resultados en colección dinámica por tabla
          const collectionName = buildCollectionName(table.name, (db._id as any).toString());
          const DynModel = getDynamicModel(collectionName);

          // Intentamos persistir de forma atómica: colección dinámica + documento
          // de control (ExternalDb) dentro de una transacción. Si el servidor
          // Mongo no soporta transacciones (no es replica set), hacemos el
          // fallback no-transactional pero registramos la advertencia.
          let session: mongoose.ClientSession | undefined;
          try {
            session = await mongoose.startSession();
          } catch (startErr) {
            console.warn(
              `${
                db.name
              } - No fue posible iniciar session de MongoDB para transacción, se usará fallback: ${
                (startErr as Error).message
              }`
            );
            session = undefined;
          }

          if (session) {
            try {
              await session.withTransaction(async () => {
                if (!table.lastSync) {
                  await DynModel.deleteMany({}, { session });
                  if (Array.isArray(data) && data.length) {
                    await DynModel.insertMany(data, { ordered: false, session });
                  }
                } else {
                  if (Array.isArray(data) && data.length) {
                    await DynModel.insertMany(data, { ordered: false, session });
                  }
                }

                db.tables[index]!.lastSync = new Date();
                await db.save({ session });
              });
            } catch (txErr) {
              console.error(
                `${db.name} - Transacción abortada para ${table.name}: ${(txErr as Error).message}`
              );
              throw txErr;
            } finally {
              session.endSession();
            }
          } else {
            // Fallback no-transactional
            if (!table.lastSync) {
              await DynModel.deleteMany({});
              if (Array.isArray(data) && data.length) {
                await DynModel.insertMany(data, { ordered: false });
              }
            } else {
              if (Array.isArray(data) && data.length) {
                await DynModel.insertMany(data, { ordered: false });
              }
            }

            db.tables[index]!.lastSync = new Date();
            await db.save();
          }

          console.log(
            `${db.name} - Paso [2/3]: sincronizado ${table.name} → tabla (${index + 1} de ${
              db.tables.length
            })`
          );
        } catch (err) {
          console.log(
            `${db.name} - Paso [2/3]: ERROR durante sicronizado de ${table.name} → tabla (${
              index + 1
            } de ${db.tables.length})`
          );
        } finally {
          activeUpdates.delete((db._id as any).toString() + table.name);
        }
      })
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

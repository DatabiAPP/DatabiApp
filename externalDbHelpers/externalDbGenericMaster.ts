import pLimit from 'p-limit';
import ExternalDb from '../models/externalDbModel.ts';
import type {IExternalDB} from '../interfaces/externalDbInterfaces.ts';
import { getOriginHandler } from './originStrategyHandlers.ts';

const activeUpdates = new Set();

//pLimit define el límite de promesas concurrentes
const limit = pLimit(process.env.P_LIMIT ? parseInt(process.env.P_LIMIT) : 10);

async function syncSingleDB(db : IExternalDB) {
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
          console.log(`${db.name} - Paso [2/3]: sincronizando ${table.name} → tabla (${index + 1} de ${db.tables.length})`);

          activeUpdates.add((db._id as any).toString()+table.name);

          const data = await handler.syncTable(db, table);

          db.tables[index]!.data = !table.lastSync
            ? data
            : [...(db.tables[index]!.data || []), ...data];

          db.tables[index]!.lastSync = new Date();
          
          await db.save();

          console.log(`${db.name} - Paso [2/3]: sincronizado ${table.name} → tabla (${index + 1} de ${db.tables.length})`);

        } catch (err) {
          console.log(`${db.name} - Paso [2/3]: ERROR durante sicronizado de ${table.name} → tabla (${index + 1} de ${db.tables.length})`);
        } finally {
          activeUpdates.delete((db._id as any).toString()+table.name);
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

  const allDbs : IExternalDB[] = await ExternalDb.find();

  //esto permite actualizar los orígenes de múltiples empresas en paralelo
  const dbTasks = allDbs.map(db  => limit(() => syncSingleDB(db)));
  await Promise.allSettled(dbTasks);

  console.log('DATABI MAIN - Sincronización global de BDs completa\n');
}

import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { Company } from '../models/companyModel.js';
import { MultiDbManager } from '../utils/multiDbManager.js';
import { defaultTenantDbName, getTenantConnection } from '../utils/tenantConnection.js';

const globalCollections = ['logs', 'internal_log_events', 'company_log_outbox'];
const tenantCollections = ['log_events', 'log_changes', 'log_retention_settings', 'log_restore_previews'];

async function findLegacyCollections(connection: mongoose.Connection, names: string[]) {
  const { db } = await connection.asPromise();
  if (!db) throw new Error('MongoDB no conectado');
  const collections = await db.listCollections({ name: { $in: names } }, { nameOnly: true, authorizedCollections: true }).toArray();
  return collections.map(({ name }) => ({ db, name }));
}

let stage = 'configuration';
try {
  const uri = process.env.MONGO_URI;
  if (!uri || !process.env.TENANT_CLUSTER_URI) throw new Error('Falta configurar la conexion de MongoDB');
  const args = process.argv.slice(2);
  const [mode, database] = args;
  if (args.length && (mode !== '--apply' || !database || args.length !== 2)) {
    throw new Error('Uso: tsx scripts/remove-legacy-logger-collections.ts [--apply <base-central>]');
  }
  dns.setServers(['1.1.1.1', '1.0.0.1']);
  stage = 'central connection';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
  const central = mongoose.connection;
  if (mode && central.name !== database) throw new Error('La base central no coincide con la indicada');
  console.log(`Base central: ${central.name}`);
  stage = 'company registry';
  const companies = await Company.find().select('_id dataDbName').lean().exec();
  const tenantNames = new Set(companies.map(company => company.dataDbName || defaultTenantDbName(String(company._id))));
  stage = 'central collections';
  const targets = await findLegacyCollections(central, globalCollections);
  for (const name of tenantNames) {
    if (!name || name === central.name || ['admin', 'config', 'local'].includes(name)) {
      throw new Error('Nombre de base de empresa no valido');
    }
    stage = 'tenant collections';
    targets.push(...await findLegacyCollections(getTenantConnection(name), tenantCollections));
  }
  for (const { db, name } of targets) {
    stage = 'drop collection';
    if (mode) await db.dropCollection(name);
    console.log(`${mode ? 'Eliminada' : 'Detectada'}: ${db.databaseName}.${name}`);
  }
  console.log(`Colecciones antiguas ${mode ? 'eliminadas' : 'detectadas'}: ${targets.length}`);
} catch (error) {
  console.error('No se pudo completar la revision de colecciones:', stage, (error as { code?: string })?.code ?? (error as Error).name, (error as { codeName?: string })?.codeName ?? '');
  process.exitCode = 1;
} finally {
  await MultiDbManager.getInstance().closeAll();
  await mongoose.disconnect();
}

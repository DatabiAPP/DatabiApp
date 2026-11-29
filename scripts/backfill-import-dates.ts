import 'dotenv/config';
import dns from 'node:dns';
import mongoose from 'mongoose';
import type { AnyBulkWriteOperation, Document } from 'mongodb';
import { sanitizeName } from '../utils/sanitizeUtils.js';
import { getImportDateBackfillValue, IMPORTED_AT_FIELD } from '../utils/importDateMetadata.js';

const dnsServers = process.env.MONGODB_DNS_SERVERS?.split(',')
  .map(server => server.trim())
  .filter(Boolean);
if (dnsServers?.length) dns.setServers(dnsServers);

interface SourceTable {
  name: string;
}

interface ExternalDbRecord extends Document {
  _id: mongoose.Types.ObjectId;
  companyId?: mongoose.Types.ObjectId;
  typeOfOrigin?: string;
  tables?: SourceTable[];
}

interface CompanyRecord extends Document {
  _id: mongoose.Types.ObjectId;
  dataDbName?: string;
}

interface BackfillCollection {
  dbName: string;
  collectionName: string;
  missingCount: number;
  collection: mongoose.mongo.Collection<Document>;
}

function buildTenantUri(baseUri: string, dbName: string): string {
  const [base, query] = baseUri.split('?');
  return `${base!.replace(/\/+$/, '')}/${dbName}${query ? `?${query}` : ''}`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const unknownArgs = args.filter(arg => arg !== '--apply' && arg !== '--dry-run');
  if (unknownArgs.length > 0) {
    throw new Error(`Argumentos no reconocidos: ${unknownArgs.join(', ')}`);
  }

  const apply = args.includes('--apply');
  const mongoUri = process.env.MONGO_URI;
  const tenantClusterUri = process.env.TENANT_CLUSTER_URI;
  if (!mongoUri || !tenantClusterUri) {
    throw new Error('MONGO_URI y TENANT_CLUSTER_URI son obligatorias');
  }

  const central = await mongoose.createConnection(mongoUri).asPromise();
  const tenantConnections = new Map<string, mongoose.Connection>();

  try {
    const centralDb = central.db;
    if (!centralDb) throw new Error('No se pudo abrir la base de datos central');

    const sources = await centralDb
      .collection<ExternalDbRecord>('externaldbs')
      .find({
        $or: [{ typeOfOrigin: 'quickbooks_desktop' }, { typeOfOrigin: { $exists: false } }],
      })
      .toArray();
    const companyIds = sources
      .map(source => source.companyId)
      .filter((id): id is mongoose.Types.ObjectId => id instanceof mongoose.Types.ObjectId);
    if (companyIds.length !== sources.length) {
      throw new Error('Hay conexiones QuickBooks sin companyId; no se puede resolver su base tenant');
    }

    const companies = await centralDb
      .collection<CompanyRecord>('companies')
      .find({ _id: { $in: companyIds } }, { projection: { dataDbName: 1 } })
      .toArray();
    const companyDbNames = new Map(
      companies.map(company => [String(company._id), company.dataDbName])
    );
    const candidates = new Map<string, BackfillCollection>();

    for (const source of sources) {
      const dbName = companyDbNames.get(String(source.companyId));
      if (!dbName) {
        throw new Error(`La empresa ${String(source.companyId)} no tiene dataDbName`);
      }

      let tenant = tenantConnections.get(dbName);
      if (!tenant) {
        tenant = await mongoose.createConnection(buildTenantUri(tenantClusterUri, dbName)).asPromise();
        tenantConnections.set(dbName, tenant);
      }
      const tenantDb = tenant.db;
      if (!tenantDb) throw new Error(`No se pudo abrir la base tenant ${dbName}`);

      for (const table of source.tables ?? []) {
        if (!table.name?.trim()) {
          throw new Error(`La conexión ${String(source._id)} contiene una tabla sin nombre`);
        }
        const collectionName = `${sanitizeName(table.name)}_${String(source._id)}`;
        const key = `${dbName}.${collectionName}`;
        if (candidates.has(key)) continue;
        const collection = tenantDb.collection<Document>(collectionName);
        const missingCount = await collection.countDocuments({
          [IMPORTED_AT_FIELD]: { $exists: false },
        });
        candidates.set(key, { dbName, collectionName, missingCount, collection });
      }
    }

    const collections = [...candidates.values()].sort(
      (left, right) =>
        left.dbName.localeCompare(right.dbName) ||
        left.collectionName.localeCompare(right.collectionName)
    );
    const totalMissing = collections.reduce((total, item) => total + item.missingCount, 0);
    const yesterdayCount = Math.floor(totalMissing / 2);

    console.log(`Modo: ${apply ? 'APPLY' : 'DRY RUN'}`);
    console.log('Fechas: 2026-11-27 y 2026-11-28, a las 12:00 en America/Costa_Rica');
    console.log(`Filas QuickBooks sin importedAt: ${totalMissing}`);
    console.log(`Asignación objetivo: ${yesterdayCount} ayer, ${totalMissing - yesterdayCount} hoy`);
    for (const item of collections) {
      if (item.missingCount > 0) {
        console.log(`${item.dbName}.${item.collectionName}: ${item.missingCount}`);
      }
    }

    if (!apply) {
      console.log('Sin escrituras. Usa --apply para ejecutar después de revisar este resumen.');
      return;
    }

    console.warn('Confirma que las sincronizaciones QuickBooks estén pausadas antes de aplicar.');
    let globalIndex = 0;
    for (const item of collections) {
      const cursor = item.collection
        .find(
          { [IMPORTED_AT_FIELD]: { $exists: false } },
          { projection: { _id: 1 }, sort: { _id: 1 }, batchSize: 500 }
        );
      let operations: AnyBulkWriteOperation<Document>[] = [];

      for await (const row of cursor) {
        const importedAt = getImportDateBackfillValue(globalIndex, totalMissing);
        operations.push({
          updateOne: {
            filter: {
              _id: row._id,
              [IMPORTED_AT_FIELD]: { $exists: false },
            },
            update: { $set: { [IMPORTED_AT_FIELD]: importedAt } },
          },
        });
        globalIndex += 1;

        if (operations.length >= 500) {
          await item.collection.bulkWrite(operations, { ordered: false });
          operations = [];
        }
      }
      if (operations.length > 0) {
        await item.collection.bulkWrite(operations, { ordered: false });
      }
      await item.collection.createIndex({ [IMPORTED_AT_FIELD]: 1 }, { sparse: true });
    }

    if (globalIndex !== totalMissing) {
      throw new Error(
        `El conjunto de filas cambió durante el backfill: previstas ${totalMissing}, procesadas ${globalIndex}`
      );
    }
    console.log(`Backfill completado: ${globalIndex} filas procesadas.`);
  } finally {
    await Promise.all([...tenantConnections.values()].map(connection => connection.close()));
    await central.close();
  }
}

main().catch(error => {
  console.error('Falló el backfill de fechas de importación:', error);
  process.exitCode = 1;
});

/**
 * scripts/migrate-copy-to-tenants.ts
 *
 * PASO 1/3 de la migración (Etapa 9 del plan per-tenant-database-plan.md).
 *
 * Qué hace:
 *   Lee cada colección dinámica de QuickBooks que todavía vive en la BD central
 *   y la COPIA a la BD del tenant correspondiente. NO borra nada del origen.
 *
 * Requisitos previos:
 *   - Haber corrido scripts/backfill-tenant-fields.ts (Etapa 8) exitosamente.
 *   - TENANT_CLUSTER_URI y MONGO_URI definidos en .env.
 *
 * Cómo correrlo (primero en staging):
 *   npx tsx scripts/migrate-copy-to-tenants.ts
 *
 * Después de correrlo:
 *   Corre scripts/verify-migration.ts para comparar conteos antes de continuar.
 *   NO corras el script de borrado hasta verificar.
 */

import 'dotenv/config';
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']); // igual que app.ts — necesario para SRV records de Atlas
import mongoose from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import { sanitizeName } from '../utils/sanitizeUtils.js';

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI no está definida');

  await mongoose.connect(uri);
  const sourceDb = mongoose.connection.db!;
  console.log('[migrate-copy] Conectado a BD central (origen).\n');

  const companies = await Company.find().select('_id name dataDbName').lean();
  console.log(`[migrate-copy] Empresas a procesar: ${companies.length}\n`);

  let totalCollections = 0;
  let totalDocs = 0;
  let skipped = 0;

  for (const company of companies) {
    if (!company.dataDbName) {
      console.warn(
        `  [SKIP] Empresa ${company._id} (${company.name}) sin dataDbName — corre backfill primero`
      );
      skipped++;
      continue;
    }

    const tenantConn = getTenantConnection(company.dataDbName);
    await tenantConn.asPromise();
    const tenantDb = tenantConn.db!;

    const externalDbs = await ExternalDb.find({ companyId: company._id }).lean();

    for (const ext of externalDbs) {
      for (const table of ext.tables) {
        const collName = `${sanitizeName(table.name)}_${ext._id}`;

        const existsInSource = await sourceDb.listCollections({ name: collName }).hasNext();
        if (!existsInSource) continue;

        const docs = await sourceDb.collection(collName).find({}).toArray();
        if (docs.length === 0) continue;

        // Insertar en el tenant. ignoreUndefined evita conflictos de _id duplicado
        // si el script se corre dos veces (ordered:false continúa ante duplicados).
        await tenantDb.collection(collName).insertMany(docs, { ordered: false });

        console.log(`  ✓ ${collName}: ${docs.length} docs → ${company.dataDbName}`);
        totalCollections++;
        totalDocs += docs.length;
      }
    }
  }

  await mongoose.disconnect();

  console.log('\n─────────────────────────────────────────');
  console.log('[migrate-copy] COPIA COMPLETADA');
  console.log(`  Colecciones copiadas : ${totalCollections}`);
  console.log(`  Documentos copiados  : ${totalDocs}`);
  console.log(`  Empresas sin backfill: ${skipped}`);
  console.log('\nSiguiente paso: corre scripts/verify-migration.ts');
  console.log('NO borres el origen hasta verificar los conteos.');
}

main().catch(err => {
  console.error('[migrate-copy] Error fatal:', err);
  process.exit(1);
});

/**
 * scripts/verify-migration.ts
 *
 * PASO 2/3 de la migración (Etapa 9 del plan per-tenant-database-plan.md).
 *
 * Qué hace:
 *   Compara el conteo de documentos de cada colección entre la BD central
 *   (origen) y la BD del tenant (destino). Imprime OK o MISMATCH por colección
 *   y un resumen final.
 *
 * Cómo correrlo:
 *   npx tsx scripts/verify-migration.ts
 *
 * Solo cuando TODAS las colecciones muestren OK, puedes proceder al borrado
 * del origen con scripts/drop-migrated-collections.ts.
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
  console.log('[verify] Conectado a BD central.\n');

  const companies = await Company.find().select('_id name dataDbName').lean();

  let okCount = 0;
  let mismatchCount = 0;
  let missingInTenant = 0;

  for (const company of companies) {
    if (!company.dataDbName) continue;

    const tenantConn = getTenantConnection(company.dataDbName);
    await tenantConn.asPromise();
    const tenantDb = tenantConn.db!;

    const externalDbs = await ExternalDb.find({ companyId: company._id }).lean();

    for (const ext of externalDbs) {
      for (const table of ext.tables) {
        const collName = `${sanitizeName(table.name)}_${ext._id}`;

        const existsInSource = await sourceDb.listCollections({ name: collName }).hasNext();
        if (!existsInSource) continue; // ya no está en el origen, nada que verificar

        const sourceCount = await sourceDb.collection(collName).countDocuments();
        const tenantCount = await tenantDb.collection(collName).countDocuments();

        if (sourceCount === 0 && tenantCount === 0) {
          // Colección vacía en ambos lados — OK
          okCount++;
          continue;
        }

        if (tenantCount === 0) {
          console.error(
            `  ✗ MISSING  ${collName}: ${sourceCount} en origen, 0 en tenant (${company.dataDbName})`
          );
          missingInTenant++;
        } else if (sourceCount === tenantCount) {
          console.log(`  ✓ OK       ${collName}: ${sourceCount} docs`);
          okCount++;
        } else {
          console.warn(
            `  ⚠ MISMATCH ${collName}: origen=${sourceCount} | tenant=${tenantCount} (${company.dataDbName})`
          );
          mismatchCount++;
        }
      }
    }
  }

  await mongoose.disconnect();

  console.log('\n─────────────────────────────────────────');
  console.log('[verify] RESULTADO');
  console.log(`  ✓ OK           : ${okCount}`);
  console.log(`  ⚠ MISMATCH     : ${mismatchCount}`);
  console.log(`  ✗ FALTA tenant : ${missingInTenant}`);

  if (mismatchCount > 0 || missingInTenant > 0) {
    console.error('\n[verify] ❌ NO proceder al borrado — hay colecciones con problemas.');
    process.exit(1);
  } else {
    console.log('\n[verify] ✅ Todos los conteos coinciden. Puedes ejecutar');
    console.log('         scripts/drop-migrated-collections.ts cuando estés listo.');
  }
}

main().catch(err => {
  console.error('[verify] Error fatal:', err);
  process.exit(1);
});

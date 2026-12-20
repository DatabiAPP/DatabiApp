/**
 * scripts/drop-migrated-collections.ts
 *
 * PASO 3/3 de la migración (Etapa 9 del plan per-tenant-database-plan.md).
 *
 * ⚠️  ADVERTENCIA — OPERACIÓN DESTRUCTIVA E IRREVERSIBLE ⚠️
 *
 * Este script BORRA colecciones de la BD central (origen). Una vez ejecutado
 * no se puede deshacer sin restaurar el backup.
 *
 * Requisitos OBLIGATORIOS antes de correr:
 *   1. scripts/verify-migration.ts muestra 0 MISMATCH y 0 FALTA.
 *   2. La app ha estado corriendo en producción leyendo de las BDs de tenant
 *      durante al menos varios días sin incidentes.
 *   3. Tienes un backup reciente de Atlas listo para restaurar si algo falla.
 *   4. El propietario del proyecto aprobó explícitamente este paso.
 *
 * Cómo correrlo (SOLO cuando se cumplan los 4 requisitos):
 *   npx tsx scripts/drop-migrated-collections.ts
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
  console.log('[drop-origin] Conectado a BD central.\n');

  // Verificación preventiva: comprueba que todos los tenants tienen los datos
  // antes de borrar cualquier cosa.
  console.log('[drop-origin] Verificando conteos antes de borrar...\n');

  const companies = await Company.find().select('_id name dataDbName').lean();
  const toDelete: string[] = [];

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
        if (!existsInSource) continue;

        const sourceCount = await sourceDb.collection(collName).countDocuments();
        const tenantCount = await tenantDb.collection(collName).countDocuments();

        if (sourceCount !== tenantCount) {
          console.error(`  ✗ MISMATCH ${collName}: origen=${sourceCount} | tenant=${tenantCount}`);
          console.error('\n[drop-origin] ❌ Abortando — hay conteos que no coinciden.');
          console.error('Corre primero scripts/verify-migration.ts y resuelve los problemas.');
          await mongoose.disconnect();
          process.exit(1);
        }

        toDelete.push(collName);
      }
    }
  }

  if (toDelete.length === 0) {
    console.log('[drop-origin] No hay colecciones para borrar en el origen. Nada que hacer.');
    await mongoose.disconnect();
    return;
  }

  console.log(`\n[drop-origin] Colecciones verificadas OK: ${toDelete.length}`);
  console.log('[drop-origin] Iniciando borrado del origen...\n');

  let dropped = 0;
  for (const collName of toDelete) {
    await sourceDb.dropCollection(collName);
    console.log(`  ✓ Borrada del origen: ${collName}`);
    dropped++;
  }

  await mongoose.disconnect();

  console.log('\n─────────────────────────────────────────');
  console.log('[drop-origin] BORRADO COMPLETADO');
  console.log(`  Colecciones eliminadas del origen: ${dropped}`);
}

main().catch(err => {
  console.error('[drop-origin] Error fatal:', err);
  process.exit(1);
});

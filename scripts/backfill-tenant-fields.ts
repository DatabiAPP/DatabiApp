/**
 * scripts/backfill-tenant-fields.ts
 *
 * Script de ejecución única (Etapa 8 del plan per-tenant-database-plan.md).
 *
 * Qué hace:
 *   1. Rellena Company.dataDbName en todas las empresas que no lo tienen.
 *   2. Rellena ExternalDb.companyId en todas las conexiones que no lo tienen,
 *      usando la relación inversa Company.externalDbs[].
 *
 * Cómo correrlo (una sola vez, en staging primero):
 *   npx tsx scripts/backfill-tenant-fields.ts
 *
 * Es seguro correrlo varias veces: solo toca documentos sin el campo.
 */

import 'dotenv/config';
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']); // igual que app.ts — necesario para SRV records de Atlas
import mongoose from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { defaultTenantDbName } from '../utils/tenantConnection.js';

async function backfillCompanyDataDbName() {
  const companies = await Company.find({
    $or: [{ dataDbName: { $exists: false } }, { dataDbName: null }, { dataDbName: '' }],
  }).lean();

  console.log(`[backfill] Empresas sin dataDbName: ${companies.length}`);

  for (const c of companies) {
    const dbName = defaultTenantDbName(String(c._id));
    await Company.findByIdAndUpdate(c._id, { dataDbName: dbName });
    console.log(`  Company ${c._id} (${c.name}) → ${dbName}`);
  }

  console.log('[backfill] dataDbName completado.');
}

async function backfillExternalDbCompanyId() {
  const companies = await Company.find().select('_id name externalDbs').lean();

  let total = 0;
  for (const c of companies) {
    if (!c.externalDbs?.length) continue;

    for (const extId of c.externalDbs) {
      const session = await mongoose.startSession();
      let updated = false;
      try {
        updated = await session.withTransaction(async () => {
          const result = await ExternalDb.updateOne(
            { _id: extId, $or: [{ companyId: { $exists: false } }, { companyId: null }] },
            { companyId: c._id },
            { session }
          );
          if (!result.modifiedCount) return false;
          const company = await Company.collection.updateOne(
            { _id: c._id }, { $inc: { advancedSettingsRevision: 1 } }, { session }
          );
          if (!company.matchedCount) throw new Error('La empresa ya no existe');
          return true;
        });
      } finally {
        await session.endSession();
      }
      if (updated) {
        console.log(`  ExternalDb ${extId} → companyId ${c._id} (${c.name})`);
        total++;
      }
    }
  }

  console.log(`[backfill] companyId completado — ${total} conexiones actualizadas.`);
}

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI no está definida');

  await mongoose.connect(uri);
  console.log('[backfill] Conectado a MongoDB.\n');

  await backfillCompanyDataDbName();
  console.log('');
  await backfillExternalDbCompanyId();

  await mongoose.disconnect();
  console.log('\n[backfill] Desconectado. Proceso completado.');
}

main().catch(err => {
  console.error('[backfill] Error fatal:', err);
  process.exit(1);
});

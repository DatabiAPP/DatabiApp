/**
 * scripts/cleanup-user-connections.ts
 *
 * Script de ejecución única: elimina todas las conexiones (ExternalDb) de las
 * empresas del usuario indicado, EXCEPTO la(s) que coincidan exactamente con
 * KEEP_CONNECTION_NAME. Libera espacio en Mongo: borra el documento ExternalDb,
 * sus colecciones dinámicas en la BD del tenant, sus VirtualParam asociados,
 * y limpia las referencias en Company.externalDbs / businesses.accessibleTables.
 *
 * Por defecto corre en modo DRY RUN (solo muestra qué se borraría).
 * Para ejecutar de verdad: npx tsx scripts/cleanup-user-connections.ts --confirm
 */

import 'dotenv/config';
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']); // igual que app.ts — necesario para SRV records de Atlas
import mongoose from 'mongoose';
import { User } from '../models/userModel.js';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import VirtualParam from '../models/virtualParamModel.js';
import { deleteExternalDb } from '../services/externalDbService.js';

const TARGET_EMAIL = 'dylanrodbar99@gmail.com';
const KEEP_CONNECTION_NAME = 'Gonzalo Conexion Todas Las Tablas';

const DRY_RUN = !process.argv.includes('--confirm');

async function main() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI no está definida');

  await mongoose.connect(uri);
  console.log(`[cleanup] Conectado a MongoDB. Modo: ${DRY_RUN ? 'DRY RUN' : 'EJECUCIÓN REAL'}\n`);

  const user = await User.findOne({ email: TARGET_EMAIL.toLowerCase() }).lean();
  if (!user) {
    console.error(`[cleanup] Usuario no encontrado: ${TARGET_EMAIL}`);
    return;
  }
  console.log(
    `[cleanup] Usuario: ${user.name} (${user.email}), companyIds: ${user.companyIds?.length ?? 0}`
  );

  if (!user.companyIds?.length) {
    console.log('[cleanup] El usuario no tiene empresas asociadas. Nada que hacer.');
    return;
  }

  const companies = await Company.find({ _id: { $in: user.companyIds } });

  for (const company of companies) {
    console.log(`\n[cleanup] Empresa: ${company.name} (${company._id})`);

    const externalDbs = await ExternalDb.find({ companyId: company._id });
    if (!externalDbs.length) {
      console.log('  Sin conexiones (ExternalDb) para esta empresa.');
      continue;
    }

    const toKeep = externalDbs.filter(db => db.name === KEEP_CONNECTION_NAME);
    const toDelete = externalDbs.filter(db => db.name !== KEEP_CONNECTION_NAME);

    console.log(`  Conexiones encontradas: ${externalDbs.length}`);
    console.log(
      `  A conservar (${toKeep.length}): ${
        toKeep.map(d => `${d.name} [${d._id}]`).join(', ') || '(ninguna con ese nombre)'
      }`
    );
    console.log(`  A eliminar (${toDelete.length}):`);
    for (const db of toDelete) {
      console.log(`    - ${db.name} [${db._id}] (${db.tables.length} tablas)`);
    }

    if (DRY_RUN) continue;

    for (const db of toDelete) {
      const dbId = String(db._id);

      const vpResult = await VirtualParam.deleteMany({ externalDbId: dbId });
      console.log(`    [${db.name}] VirtualParam eliminados: ${vpResult.deletedCount}`);

      await deleteExternalDb(dbId);
      console.log(`    [${db.name}] ExternalDb y colecciones dinámicas eliminadas.`);

      await Company.updateOne({ _id: company._id }, { $pull: { externalDbs: db._id } });
      await Company.updateOne(
        { _id: company._id },
        { $pull: { 'businesses.$[].accessibleTables': db._id } }
      );
      console.log(`    [${db.name}] Referencias limpiadas en Company.`);
    }
  }

  console.log(
    `\n[cleanup] ${DRY_RUN ? 'DRY RUN completado (nada fue borrado).' : 'Limpieza completada.'}`
  );

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('[cleanup] Error fatal:', err);
  process.exit(1);
});

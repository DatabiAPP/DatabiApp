/**
 * Reinicia los valores de parámetros de las conexiones del usuario objetivo.
 *
 * Por defecto solo muestra el inventario. Para ejecutar:
 *   npx tsx scripts/reset-user-parameter-values.ts --confirm
 *
 * La operación conserva las definiciones, limpia categorías/defaults y elimina
 * las columnas virtuales de las filas del tenant. Los parámetros clasificadores
 * se dejan como `category` y en estado `configuring` para que se configuren
 * desde Settings.
 */

import 'dotenv/config';
import dns from 'node:dns';
dns.setServers(['1.1.1.1', '1.0.0.1']);
import mongoose from 'mongoose';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { User } from '../models/userModel.js';
import VirtualParam from '../models/virtualParamModel.js';
import { resolveOriginKey } from '../utils/modelUtils.js';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import { getTenantConnection } from '../utils/tenantConnection.js';

const TARGET_EMAIL = 'dylanrodbar99@gmail.com';
const DRY_RUN = !process.argv.includes('--confirm');

type ParameterResetPlan = {
  id: string;
  tableName: string;
  name: string;
  currentType: string;
  nextType: string;
  classifier: boolean;
};

function getDefaultParamType(
  externalDb: { typeOfOrigin?: string; tables?: Array<{ name: string }> },
  tableName: string,
  name: string,
  currentType: string
): string {
  const origin = resolveOriginKey(externalDb.typeOfOrigin);
  if (origin === undefined) return currentType;

  const tableConfig = defaultTablesByExternalDb[origin]?.find(
    table => table.table === tableName
  );
  return tableConfig?.defaultParams?.find(param => param.name === name)?.parameterType ?? currentType;
}

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error('MONGO_URI no está definida');

  await mongoose.connect(mongoUri);
  console.log(`[reset-params] Conectado a MongoDB. Modo: ${DRY_RUN ? 'DRY RUN' : 'EJECUCIÓN REAL'}`);

  const user = await User.findOne({ email: TARGET_EMAIL }).lean();
  if (!user) throw new Error(`Usuario no encontrado: ${TARGET_EMAIL}`);
  if (!user.companyIds?.length) throw new Error('El usuario no tiene empresas asociadas');

  const companies = await Company.find({ _id: { $in: user.companyIds } })
    .select('_id name dataDbName externalDbs')
    .lean();
  const companyIds = companies.map(company => company._id);
  const externalDbs = await ExternalDb.find({ companyId: { $in: companyIds } }).lean();

  if (externalDbs.length !== 1) {
    throw new Error(
      `Se esperaba exactamente una conexión para ${TARGET_EMAIL}, pero se encontraron ${externalDbs.length}`
    );
  }

  const externalDb = externalDbs[0];
  const company = companies.find(item => String(item._id) === String(externalDb.companyId));
  if (!company?.dataDbName) {
    throw new Error(`La empresa de la conexión ${externalDb._id} no tiene dataDbName`);
  }

  const persistedParams = await VirtualParam.find({ externalDbId: externalDb._id })
    .select('_id tableName name parameterType populationMethod')
    .lean();
  const plans: ParameterResetPlan[] = persistedParams.map(param => {
    const nextType = getDefaultParamType(externalDb, param.tableName, param.name, param.parameterType);
    return {
      id: String(param._id),
      tableName: param.tableName,
      name: param.name,
      currentType: param.parameterType,
      nextType,
      classifier: nextType === 'category',
    };
  });

  console.log(`[reset-params] Usuario: ${user.email}`);
  console.log(`[reset-params] Conexión: ${externalDb.name} (${externalDb._id})`);
  console.log(`[reset-params] Parámetros: ${plans.length}`);
  for (const plan of plans) {
    console.log(
      `  - ${plan.tableName}.${plan.name}: ${plan.currentType} -> ${plan.nextType}${
        plan.classifier ? ' [configurable]' : ''
      }`
    );
  }

  if (DRY_RUN) {
    console.log('[reset-params] DRY RUN completado. No se modificó ningún dato.');
    return;
  }

  const classifierIds = plans.filter(plan => plan.classifier).map(plan => plan.id);
  if (classifierIds.length > 0) {
    await VirtualParam.updateMany(
      { _id: { $in: classifierIds } },
      {
        $set: { parameterType: 'category', status: 'configuring' },
        $unset: { categories: 1, defaultValue: 1, discreteCount: 1 },
      }
    ).exec();
  }

  const nonClassifierIds = plans.filter(plan => !plan.classifier).map(plan => plan.id);
  if (nonClassifierIds.length > 0) {
    await VirtualParam.updateMany(
      { _id: { $in: nonClassifierIds } },
      { $unset: { categories: 1, defaultValue: 1, discreteCount: 1 } }
    ).exec();
  }

  const tenantConnection = getTenantConnection(company.dataDbName);
  await tenantConnection.asPromise();
  const registry = DynamicModelRegistry.getInstance();

  for (const table of externalDb.tables ?? []) {
    const tablePlans = plans.filter(plan => plan.tableName === table.name);
    if (tablePlans.length === 0) continue;

    const collectionName = registry.getCollectionName(table.name, String(externalDb._id));
    const exists = await tenantConnection.db!.listCollections({ name: collectionName }).hasNext();
    if (!exists) {
      console.log(`[reset-params] Colección inexistente: ${collectionName}`);
      continue;
    }

    const unset: Record<string, ''> = {};
    for (const plan of tablePlans) unset[plan.name] = '';
    const result = await tenantConnection.db!.collection(collectionName).updateMany(
      {},
      { $unset: unset }
    );
    console.log(
      `[reset-params] ${collectionName}: ${result.modifiedCount} filas limpiadas, ${tablePlans.length} parámetros`
    );
  }

  await tenantConnection.close();
  console.log('[reset-params] Reinicio completado.');
}

main()
  .catch(error => {
    console.error('[reset-params] Error fatal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

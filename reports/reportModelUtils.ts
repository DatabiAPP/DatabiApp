import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import type mongoose from 'mongoose';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';

/**
 * Resuelve el modelo dinámico (colección `{tabla}_{externalDbId}`) de una tabla
 * de reporte sobre la conexión del tenant. Compartido por todas las estrategias
 * de `reports/strategies/*` para evitar reimplementar el mismo lookup.
 */
export function getReportDynamicModel(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  table: NonNullable<IExternalDb['tables']>[number]
) {
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
    table.name,
    String(externalDb._id)
  );
  return DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConnection,
    collectionName,
    table.params
  );
}

import type mongoose from 'mongoose';
import { MultiDbManager } from './multiDbManager.js';

/**
 * Construye la URI completa de una BD de tenant insertando el nombre de la BD
 * en la URI base del cluster.
 *
 * TENANT_CLUSTER_URI = mongodb+srv://user:pass@host/?authSource=admin&params
 * resultado          = mongodb+srv://user:pass@host/<dbName>?authSource=admin&params
 *
 * `authSource` debe apuntar a la base donde fue creado el usuario; de lo
 * contrario MongoDB intentará autenticarlo contra cada base `tenant_*`.
 */
function buildTenantUri(dbName: string): string {
  const base = process.env.TENANT_CLUSTER_URI;
  if (!base) {
    throw new Error('[tenantConnection] TENANT_CLUSTER_URI no está definida');
  }

  const [beforeQuery, query] = base.split('?');
  const host = (beforeQuery as string).replace(/\/+$/, ''); // quita "/" finales
  const qs = query ? `?${query}` : '';
  return `${host}/${dbName}${qs}`;
}

/**
 * Devuelve (o crea/reutiliza) la conexión de Mongoose para la BD de un tenant.
 * `dbName` normalmente es el valor de `Company.dataDbName`.
 *
 * Pool pequeño (maxPoolSize=5) por conexión para no agotar el límite de
 * conexiones de Atlas cuando hay muchos tenants activos (Etapa 10).
 */
export function getTenantConnection(dbName: string): mongoose.Connection {
  if (!dbName) {
    throw new Error('[tenantConnection] dbName vacío — la empresa no tiene dataDbName');
  }
  const manager = MultiDbManager.getInstance();
  const uri = buildTenantUri(dbName);
  return manager.getConnection(uri, dbName, { maxPoolSize: 5 });
}

/**
 * Nombre por defecto de la BD de datos de una empresa.
 * Formato: tenant_<companyId>
 */
export function defaultTenantDbName(companyId: string): string {
  return `tenant_${companyId}`;
}

import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import {
  GEO_PROVINCIAS_PATH,
  GEO_CANTONES_PATH,
  GEO_DISTRITOS_PATH,
  GEO_DISTRITO_ANCESTRY_PATH,
  GEO_CODIGO_POSTAL_ANCESTRY_PATH,
} from '@/config/api';

export interface IGeoAncestry {
  provincia: IProvincia;
  canton: ICanton;
  distrito: IDistrito;
}

/**
 * Obtiene la lista de todas las provincias de Costa Rica
 */
export async function getProvinciasList(): Promise<IProvincia[]> {
  const { data } = await apiFetch<{ data: IProvincia[] }>(GEO_PROVINCIAS_PATH);
  return data || [];
}

/**
 * Obtiene la lista de cantones para una provincia específica
 */
export async function getCantonsByProvincia(idProvincia: number): Promise<ICanton[]> {
  const { data } = await apiFetch<{ data: ICanton[] }>(GEO_CANTONES_PATH(idProvincia));
  return data || [];
}

/**
 * Obtiene la lista de distritos para un cantón específico
 */
export async function getDistritosByCanton(idCanton: number): Promise<IDistrito[]> {
  const { data } = await apiFetch<{ data: IDistrito[] }>(GEO_DISTRITOS_PATH(idCanton));
  return data || [];
}

/**
 * Resuelve la provincia y el cantón a los que pertenece un distrito (lookup inverso).
 * Devuelve null si el distrito no existe. A diferencia de los demás endpoints de /geo,
 * este responde el objeto directamente, sin envolver en `{ data }`.
 */
export async function getDistritoAncestry(idDistrito: number): Promise<IGeoAncestry | null> {
  try {
    const ancestry = await apiFetch<IGeoAncestry>(GEO_DISTRITO_ANCESTRY_PATH(idDistrito));
    return ancestry ?? null;
  } catch {
    return null;
  }
}

/**
 * Resuelve provincia/cantón/distrito a partir de un código postal.
 * Devuelve null si no hay ningún distrito con ese código cargado.
 */
export async function getAncestryByCodigoPostal(
  codigoPostal: number
): Promise<IGeoAncestry | null> {
  try {
    const ancestry = await apiFetch<IGeoAncestry>(GEO_CODIGO_POSTAL_ANCESTRY_PATH(codigoPostal));
    return ancestry ?? null;
  } catch {
    return null;
  }
}

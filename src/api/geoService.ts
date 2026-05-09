import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import {
  GEO_PROVINCIAS_PATH,
  GEO_CANTONES_PATH,
  GEO_DISTRITOS_PATH,
} from '@/config/api';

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

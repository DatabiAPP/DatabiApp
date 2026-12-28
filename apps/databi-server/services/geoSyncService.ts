import axios from 'axios';
import { getProvinciaModel, getCantonModel, getDistritoModel } from '../models/Geographic.js';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

const GEO_API = 'https://api-geo-cr.vercel.app';

// ── Tipos de la respuesta del API externo ──────────────────────────────────────

interface GeoApiResponse<T> {
  status: string;
  statusCode: number;
  data: T[];
}

// ── Sync ───────────────────────────────────────────────────────────────────────

export async function syncGeoData(): Promise<{
  synced: { provincias: number; cantones: number; distritos: number };
}> {
  const Provincia = getProvinciaModel();
  const Canton = getCantonModel();
  const Distrito = getDistritoModel();

  console.log('[GeoSync] Iniciando carga de datos geográficos...');

  // Descargar y validar todo antes de modificar las colecciones locales.
  const [provinciasRes, cantonesRes, distritosRes] = await Promise.all([
    axios.get<GeoApiResponse<{ idProvincia: number; descripcion: string }>>(`${GEO_API}/provincias`),
    axios.get<GeoApiResponse<{ idCanton: number; idProvincia: number; descripcion: string }>>(
      `${GEO_API}/cantones?limit=81&page=1`
    ),
    axios.get<GeoApiResponse<{ idDistrito: number; idCanton: number; descripcion: string }>>(
      `${GEO_API}/distritos?limit=474&page=1`
    ),
  ]);

  const provincias = provinciasRes.data?.data ?? [];
  const allCantones = cantonesRes.data?.data ?? [];
  const allDistritos = distritosRes.data?.data ?? [];
  if (!provincias.length || !allCantones.length || !allDistritos.length) {
    throw new Error('Geo API returned incomplete dataset');
  }

  const provinciaOps = provincias.map(p => ({
    replaceOne: {
      filter: { _id: p.idProvincia },
      replacement: { _id: p.idProvincia, nombre: p.descripcion },
      upsert: true,
    },
  }));
  const cantonOps = allCantones.map(c => ({
    updateOne: {
      filter: { _id: c.idCanton },
      update: { $set: { idProvincia: c.idProvincia, nombre: c.descripcion } },
      upsert: true,
    },
  }));
  const distritoOps = allDistritos.map(d => ({
    updateOne: {
      filter: { _id: d.idDistrito },
      update: { $set: { idCanton: d.idCanton, nombre: d.descripcion } },
      upsert: true,
    },
  }));

  await Provincia.bulkWrite(provinciaOps as never, { ordered: false });
  await Canton.bulkWrite(cantonOps as never, { ordered: false });
  await Distrito.bulkWrite(distritoOps as never, { ordered: false });

  await Promise.all([
    Provincia.deleteMany({ _id: { $nin: provincias.map(p => p.idProvincia) } }),
    Canton.deleteMany({ _id: { $nin: allCantones.map(c => c.idCanton) } }),
    Distrito.deleteMany({ _id: { $nin: allDistritos.map(d => d.idDistrito) } }),
  ]);

  console.log(`[GeoSync] ${provincias.length} provincias, ${allCantones.length} cantones, ${allDistritos.length} distritos cargados`);

  return {
    synced: {
      provincias: provincias.length,
      cantones: allCantones.length,
      distritos: allDistritos.length,
    },
  };
}

/**
 * Verifica si la BD ya fue cargada (existe al menos una provincia).
 */
export async function isGeoDataLoaded(): Promise<boolean> {
  const Provincia = getProvinciaModel();
  const count = await Provincia.countDocuments();
  return count > 0;
}

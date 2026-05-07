import axios from 'axios';
import { getProvinciaModel, getCantonModel, getDistritoModel } from '../models/Geographic.ts';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

const GEO_API = 'https://api-geo-cr.vercel.app';

// ── Tipos de la respuesta del API externo ──────────────────────────────────────

interface GeoApiResponse<T> {
  status: string;
  statusCode: number;
  data: T[];
}

interface ApiProvincia {
  idProvincia: number;
  descripcion: string;
}

interface ApiCanton {
  idCanton: number;
  idProvincia: number;
  descripcion: string;
}

interface ApiDistrito {
  idDistrito: number;
  idCanton: number;
  descripcion: string;
}

// ── Sync ───────────────────────────────────────────────────────────────────────

export async function syncGeoData(): Promise<{
  synced: { provincias: number; cantones: number; distritos: number };
}> {
  const Provincia = getProvinciaModel();
  const Canton = getCantonModel();
  const Distrito = getDistritoModel();

  console.log('[GeoSync] Iniciando carga de datos geográficos...');

  // Limpia las colecciones antes de insertar para evitar duplicados
  await Distrito.deleteMany({});
  await Canton.deleteMany({});
  await Provincia.deleteMany({});

  // 1. Provincias
  const provinciasRes = await axios.get<GeoApiResponse<ApiProvincia>>(`${GEO_API}/provincias`);
  const provincias = provinciasRes.data.data;

  await Provincia.insertMany(
    provincias.map(p => ({ _id: p.idProvincia, nombre: p.descripcion })),
    { ordered: false }
  );
  console.log(`[GeoSync] ${provincias.length} provincias cargadas`);

  // 2. Cantones (todos de una sola llamada)
  const cantonesRes = await axios.get<GeoApiResponse<ApiCanton>>(
    `${GEO_API}/cantones?limit=81&page=1`
  );
  const allCantones = cantonesRes.data.data.map(
    c =>
      ({
        _id: c.idCanton,
        idProvincia: c.idProvincia,
        nombre: c.descripcion,
      } as ICanton)
  );

  await Canton.insertMany(allCantones, { ordered: false });
  console.log(`[GeoSync] ${allCantones.length} cantones cargados`);

  // 3. Distritos (todos de una sola llamada)
  const distritosRes = await axios.get<GeoApiResponse<ApiDistrito>>(
    `${GEO_API}/distritos?limit=474&page=1`
  );
  const allDistritos = distritosRes.data.data.map(
    d =>
      ({
        _id: d.idDistrito,
        idCanton: d.idCanton,
        nombre: d.descripcion,
      } as IDistrito)
  );

  await Distrito.insertMany(allDistritos, { ordered: false });
  console.log(`[GeoSync] ${allDistritos.length} distritos cargados`);

  console.log('[GeoSync] ✅ Carga completada');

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

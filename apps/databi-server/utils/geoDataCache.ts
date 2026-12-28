import { getProvinciaModel, getCantonModel, getDistritoModel } from '../models/Geographic.js';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

export interface IGeoAncestry {
  provincia: IProvincia;
  canton: ICanton;
  distrito: IDistrito;
}

/**
 * Cache en memoria de datos geográficos de Costa Rica.
 * Se carga desde MongoDB la primera vez que se necesita y persiste durante
 * la vida del proceso (no expira). Usar reset() en tests si hace falta.
 */
export class GeoDataCache {
  private static instance: GeoDataCache | null = null;

  private provincias: IProvincia[] = [];
  private cantones: ICanton[] = [];
  private distritos: IDistrito[] = [];

  /** Map: nombre lowercase → id */
  private provinciaByName = new Map<string, number>();
  /** Map: idProvincia → IProvincia */
  private provinciaById = new Map<number, IProvincia>();
  /** Map: `${idProvincia}:${nombre lowercase}` → id */
  private cantonByName = new Map<string, number>();
  /** Map: `${idCanton}:${nombre lowercase}` → id */
  private distritoByName = new Map<string, number>();
  /** Map: idCanton → ICanton (para reconstuir jerarquía desde idDistrito) */
  private cantonById = new Map<number, ICanton>();
  /** Map: idDistrito → IDistrito (para lookup rápido por código) */
  private distritoById = new Map<number, IDistrito>();

  private loaded = false;

  private constructor() {}

  static getInstance(): GeoDataCache {
    if (!GeoDataCache.instance) GeoDataCache.instance = new GeoDataCache();
    return GeoDataCache.instance;
  }

  /** Carga los datos desde MongoDB si aún no se han cargado. */
  async ensureLoaded(): Promise<void> {
    if (this.loaded) return;

    const [rawProvincias, rawCantones, rawDistritos] = await Promise.all([
      getProvinciaModel().find().lean<{ _id: number; nombre: string }[]>(),
      getCantonModel().find().lean<{ _id: number; idProvincia: number; nombre: string }[]>(),
      getDistritoModel().find().lean<{ _id: number; idCanton: number; nombre: string }[]>(),
    ]);

    const provincias: IProvincia[] = rawProvincias.map(d => ({
      idProvincia: d._id,
      nombre: d.nombre,
    }));
    const cantones: ICanton[] = rawCantones.map(d => ({
      idCanton: d._id,
      idProvincia: d.idProvincia,
      nombre: d.nombre,
    }));
    const distritos: IDistrito[] = rawDistritos.map(d => ({
      idDistrito: d._id,
      idCanton: d.idCanton,
      nombre: d.nombre,
    }));

    this.provincias = provincias;
    this.cantones = cantones;
    this.distritos = distritos;

    for (const p of provincias) {
      this.provinciaByName.set(p.nombre.toLowerCase(), p.idProvincia);
      this.provinciaById.set(p.idProvincia, p);
    }
    for (const c of cantones) {
      this.cantonByName.set(`${c.idProvincia}:${c.nombre.toLowerCase()}`, c.idCanton);
      this.cantonById.set(c.idCanton, c);
    }
    for (const d of distritos) {
      this.distritoByName.set(`${d.idCanton}:${d.nombre.toLowerCase()}`, d.idDistrito);
      this.distritoById.set(d.idDistrito, d);
    }

    this.loaded = true;
  }

  getProvincias(): IProvincia[] {
    return this.provincias;
  }

  getCantones(idProvincia?: number): ICanton[] {
    if (idProvincia === undefined) return this.cantones;
    return this.cantones.filter(c => c.idProvincia === idProvincia);
  }

  getDistritos(idCanton?: number): IDistrito[] {
    if (idCanton === undefined) return this.distritos;
    return this.distritos.filter(d => d.idCanton === idCanton);
  }

  resolveProvinciaId(nombre: string): number | undefined {
    return this.provinciaByName.get(nombre.toLowerCase().trim());
  }

  resolveCantonId(idProvincia: number, nombre: string): number | undefined {
    return this.cantonByName.get(`${idProvincia}:${nombre.toLowerCase().trim()}`);
  }

  resolveDistritoId(idCanton: number, nombre: string): number | undefined {
    return this.distritoByName.get(`${idCanton}:${nombre.toLowerCase().trim()}`);
  }

  /** Convierte tres nombres en el objeto { provinceId, cantonId, districtId } o null si no resuelve. */
  resolveGeoRef(
    provinciaNombre: string,
    cantonNombre: string,
    distritoNombre: string
  ): { provinceId: number; cantonId: number; districtId: number } | null {
    const provinceId = this.resolveProvinciaId(provinciaNombre);
    if (provinceId === undefined) return null;

    const cantonId = this.resolveCantonId(provinceId, cantonNombre);
    if (cantonId === undefined) return null;

    const districtId = this.resolveDistritoId(cantonId, distritoNombre);
    if (districtId === undefined) return null;

    return { provinceId, cantonId, districtId };
  }

  /** Convierte { provinceId, cantonId, districtId } al texto "Provincia - Cantón - Distrito". */
  resolveGeoRefToText(ref: {
    provinceId?: number;
    cantonId?: number;
    districtId?: number;
  }): string | null {
    if (ref.provinceId == null || ref.cantonId == null || ref.districtId == null) return null;
    const provincia = this.provinciaById.get(ref.provinceId);
    const canton = this.cantonById.get(ref.cantonId);
    const distrito = this.distritoById.get(ref.districtId);
    if (!provincia || !canton || !distrito) return null;
    return `${provincia.nombre} - ${canton.nombre} - ${distrito.nombre}`;
  }

  /**
   * Convierte { provinceId, cantonId, districtId } al mismo shape que
   * GET /geo/distritos/:idDistrito/ancestry, para que el cliente pre-seleccione
   * el editor en cascada sin resolver IDs por su cuenta.
   */
  resolveGeoRefToAncestry(ref: {
    provinceId?: number;
    cantonId?: number;
    districtId?: number;
  }): IGeoAncestry | null {
    if (ref.provinceId == null || ref.cantonId == null || ref.districtId == null) return null;
    const provincia = this.provinciaById.get(ref.provinceId);
    const canton = this.cantonById.get(ref.cantonId);
    const distrito = this.distritoById.get(ref.districtId);
    if (!provincia || !canton || !distrito) return null;
    return { provincia, canton, distrito };
  }

  /** Resuelve { provinceId, cantonId, districtId } a partir solo del código de distrito. */
  resolveGeoRefByDistrictId(
    districtId: number
  ): { provinceId: number; cantonId: number; districtId: number } | null {
    const distrito = this.distritoById.get(districtId);
    if (!distrito) return null;
    const canton = this.cantonById.get(distrito.idCanton);
    if (!canton) return null;
    return { provinceId: canton.idProvincia, cantonId: canton.idCanton, districtId };
  }

  /** Solo para tests. */
  reset(): void {
    this.loaded = false;
    this.provincias = [];
    this.cantones = [];
    this.distritos = [];
    this.provinciaByName.clear();
    this.cantonByName.clear();
    this.distritoByName.clear();
    this.provinciaById.clear();
    this.cantonById.clear();
    this.distritoById.clear();
  }
}

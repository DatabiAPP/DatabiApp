import { getProvinciaModel, getCantonModel, getDistritoModel } from '../models/Geographic.js';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

export interface IDistritoAncestry {
  provincia: IProvincia;
  canton: ICanton;
  distrito: IDistrito;
}

export async function getProvincias(): Promise<IProvincia[]> {
  const Provincia = getProvinciaModel();
  const docs = await Provincia.find()
    .select('nombre')
    .sort({ _id: 1 })
    .lean<{ _id: number; nombre: string }[]>();
  return docs.map(d => ({ idProvincia: d._id, nombre: d.nombre }));
}

export async function getCantonesDeProvncia(idProvincia: number): Promise<ICanton[]> {
  const Canton = getCantonModel();
  const docs = await Canton.find({ idProvincia })
    .select('idProvincia nombre')
    .sort({ _id: 1 })
    .lean<{ _id: number; idProvincia: number; nombre: string }[]>();
  return docs.map(d => ({ idCanton: d._id, idProvincia: d.idProvincia, nombre: d.nombre }));
}

export async function getDistritosDelCanton(idCanton: number): Promise<IDistrito[]> {
  const Distrito = getDistritoModel();
  const docs = await Distrito.find({ idCanton })
    .select('idCanton nombre')
    .sort({ _id: 1 })
    .lean<{ _id: number; idCanton: number; nombre: string }[]>();
  return docs.map(d => ({ idDistrito: d._id, idCanton: d.idCanton, nombre: d.nombre }));
}

/**
 * Resuelve la jerarquía completa (provincia + cantón + distrito) a partir del
 * código de distrito. Devuelve null si el distrito no existe o si su cantón/
 * provincia de referencia no se encuentran (dato geo inconsistente).
 */
export async function getDistritoAncestry(idDistrito: number): Promise<IDistritoAncestry | null> {
  const Distrito = getDistritoModel();
  const distritoDoc = await Distrito.findById(idDistrito)
    .select('idCanton nombre')
    .lean<{ _id: number; idCanton: number; nombre: string } | null>();
  if (!distritoDoc) return null;

  const Canton = getCantonModel();
  const cantonDoc = await Canton.findById(distritoDoc.idCanton)
    .select('idProvincia nombre')
    .lean<{ _id: number; idProvincia: number; nombre: string } | null>();
  if (!cantonDoc) return null;

  const Provincia = getProvinciaModel();
  const provinciaDoc = await Provincia.findById(cantonDoc.idProvincia)
    .select('nombre')
    .lean<{ _id: number; nombre: string } | null>();
  if (!provinciaDoc) return null;

  return {
    provincia: { idProvincia: provinciaDoc._id, nombre: provinciaDoc.nombre },
    canton: {
      idCanton: cantonDoc._id,
      idProvincia: cantonDoc.idProvincia,
      nombre: cantonDoc.nombre,
    },
    distrito: {
      idDistrito: distritoDoc._id,
      idCanton: distritoDoc.idCanton,
      nombre: distritoDoc.nombre,
    },
  };
}

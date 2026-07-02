import { getProvinciaModel, getCantonModel, getDistritoModel } from '../models/Geographic.ts';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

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

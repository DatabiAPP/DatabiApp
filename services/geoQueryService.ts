import { getProvinciaModel, getCantonModel, getDistritoModel } from '../models/Geographic.ts';
import type { IProvincia, ICanton, IDistrito } from '@ikxvxn/databi-sharedtypes';

export async function getProvincias(): Promise<IProvincia[]> {
  const Provincia = getProvinciaModel();
  return Provincia.find().select('idProvincia nombre -_id').sort({ idProvincia: 1 }).lean();
}

export async function getCantonesDeProvncia(idProvincia: number): Promise<ICanton[]> {
  const Canton = getCantonModel();
  return Canton.find({ idProvincia })
    .select('idCanton idProvincia nombre -_id')
    .sort({ idCanton: 1 })
    .lean();
}

export async function getDistritosDelCanton(idCanton: number): Promise<IDistrito[]> {
  const Distrito = getDistritoModel();
  return Distrito.find({ idCanton })
    .select('idDistrito idCanton nombre -_id')
    .sort({ idDistrito: 1 })
    .lean();
}

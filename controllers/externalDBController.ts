import  ExternalDB  from '../models/externalDBModel.ts';
import  {type IExternalDB}  from '../interfaces/externalDBInterfaces.ts';


export const createExternalDB = async (data: IExternalDB) => {
  const externalDB = new ExternalDB(data);
  await externalDB.save();
  return externalDB;
};

export const getExternalDBsByCompanyId = async (id: string) => {
  const externalDB = await ExternalDB.findById(id);
  if (!externalDB) throw new Error('External database not found');
  return externalDB;
};

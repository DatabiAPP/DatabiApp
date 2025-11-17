import { Document } from 'mongoose';

export interface IParam {
  name: string;
  alias?: string;
  type: string;
  sourceRef?: string; //Provisional. permite mapear a un campo diferente en la fuente de datos
  isKey?: boolean; //A largo plazo puedo usarse para generar índices dinámicos en DATABI
}

export interface ITable {
  name: string;
  alias?: string;
  params?: IParam[];
  lastSync?: Date;
  initiallySynced: boolean;
  initialSyncField?: string;
  progressiveSyncField?: string;
}

export interface IExternalDB extends Document {
  name: string;
  typeOfOrigin?: string;
  endpointUrl: string;
  auth?: any;
  tables: ITable[];
  createdAt?: Date;
}

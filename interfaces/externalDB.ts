import { Document, Types } from 'mongoose';

export interface IParam {
  name: string;
  alias?: string;
  type: string;
  sourceRef?: string;
}

export interface ITable {
  name: string;
  alias?: string;
  params: IParam[];
  lastSync?: Date;
  syncField?: String;
  data: any[]; 
}

export interface IExternalDB extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  name: string;
  typeOfOrigin: string; // falta verificar posibles valores
  endpointUrl: string;
  auth?: any;
  tables: ITable[];
  createdAt: Date;
}
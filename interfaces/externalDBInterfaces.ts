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
}

export interface IExternalDB extends Document {
  _id: Types.ObjectId;
  name: string;
  typeOfOrigin: string; 
  endpointUrl: string;
  auth?: any;
  tables: ITable[];
  createdAt: Date;
}
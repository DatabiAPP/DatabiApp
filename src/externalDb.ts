import { Document } from 'mongoose';

export enum DataSourceStatusEnum {
  inactive = 0,
  active = 1,
  syncing = 2,
  error = 3,
  incomplete = 4,
  unknown = 5,
}

export type DataSourceStatus = keyof typeof DataSourceStatusEnum;

export enum SyncModeEnum {
  inactive = 0,
  manual = 1,
  automatic = 2,
}

export type SyncMode = keyof typeof SyncModeEnum; 

export enum AutomaticSyncModeEnum {
  daily = 0,
  weekly = 1,
  monthly = 2,
}

export type AutomaticSyncMode = keyof typeof AutomaticSyncModeEnum; 

// Enum para origen de datos
export enum TypeOfOriginEnum {
  quickbooks_desktop = 0,
}

export type TypeOfOrigin = keyof typeof TypeOfOriginEnum; 

// Tipo compartido para server y cliente
export interface ExternalDbShared {
  name: string;
  typeOfOrigin: TypeOfOrigin;
  endpointUrl: string;
  auth: any;
  tables: ITable[];
  status?: DataSourceStatus;
  syncMode?: SyncMode;
  automaticSyncMode?: AutomaticSyncMode;
  createdAt?: Date | string;
}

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
  lastSync?: Date | string;
  initiallySynced: boolean;
  progressiveSyncField?: string;
}

export interface IExternalDb extends ExternalDbShared, Document {
}

export interface IExternalDbClient extends ExternalDbShared{
  id: string;
}



import { Document, Types } from "mongoose";
import type { VirtualPopulationMethod } from "./virtualparam";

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
  companyId?: Types.ObjectId;
  createdAt?: Date | string;
}

export interface IParam {
  name: string;
  alias?: string;
  type: string; // Tipo de almacenamiento Mongoose (string, number, date, etc.)
  isKey?: boolean;
  visible?: boolean; // visibilidad del parámetro en columnas de tablas y en filtros de consultas
  configurationParam?: boolean; // si true, cliente no lo muestra ni en columna ni en vista avanzada
  populationMethod?: VirtualPopulationMethod;
}

export interface ITable {
  name: string;
  alias?: string;
  params?: IParam[];
  virtualParamIds?: string[]; // Referencias a parámetros enriquecidos
  lastSync?: Date | string;
  initiallySynced: boolean;
  progressiveSyncField?: string;
}

export interface IExternalDb extends ExternalDbShared, Document {}

export interface IExternalDbClient extends ExternalDbShared {
  id: string;
}

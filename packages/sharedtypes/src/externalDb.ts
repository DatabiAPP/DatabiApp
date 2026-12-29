import { Document, Types } from "mongoose";
import type { VirtualPopulationMethod } from "./virtualparam";
import type { SyncRunSummary } from "./sync";
import type { AutomaticSyncMode, DataSourceStatus, SyncMode, TypeOfOrigin } from "./dataSourceEnums";

export * from "./dataSourceEnums";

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
  logicalExpression?: string;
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
  sync?: SyncRunSummary | null;
}

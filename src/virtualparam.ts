//HK: este archivo contiene los tipos relacioandos a virtualparam. 
//HK: IParam es el parámetro físico que viene de la base de datos externa, y VirtualParam es el parámetro enriquecido

export enum VirtualParameterTypeEnum {
  numeric_continuous = 0,
  numeric_discrete = 1,
  category = 2,
  geolocation = 3,
  text = 4,
}
export type VirtualParameterType = keyof typeof VirtualParameterTypeEnum;

export enum VirtualPopulationMethodEnum {
  manual = 0,
  excel = 1,
  logical_rule = 2,
}
export type VirtualPopulationMethod = keyof typeof VirtualPopulationMethodEnum;

export enum VirtualSyncMethodEnum {
  default_value = 0,
  empty = 1,
  automatic_rule = 2,
}
export type VirtualSyncMethod = keyof typeof VirtualSyncMethodEnum;

// Estados del ciclo de vida del parámetro
export enum VirtualParameterStatusEnum {
  configuring = 0,
  initializing = 1,
  running = 2,
  error = 3,
  deleting = 4,
}
export type VirtualParameterStatus = keyof typeof VirtualParameterStatusEnum;

// Payloads para API de VirtualParams
export interface CreateVirtualParameterPayload {
  externalDbId: string;
  tableName: string;
  name: string;
  parameterType: VirtualParameterType;
  populationMethod: VirtualPopulationMethod;
  status?: VirtualParameterStatus;
  categories?: string[];
  discreteCount?: number;
  syncMethod?: VirtualSyncMethod;
  defaultValue?: unknown;
}

export interface UpdateVirtualParameterPayload {
  name?: string;
  parameterType?: VirtualParameterType;
  populationMethod?: VirtualPopulationMethod;
  status?: VirtualParameterStatus;
  categories?: string[];
  discreteCount?: number;
  syncMethod?: VirtualSyncMethod;
  errorMessage?: string;
  defaultValue?: unknown;
}

// Entidad de parámetro virtual (único modelo compartido)
export interface VirtualParam {
  id: string;
  externalDbId: string;
  tableName: string;
  name: string;
  parameterType: VirtualParameterType;
  populationMethod: VirtualPopulationMethod;
  syncMethod?: VirtualSyncMethod;
  discreteCount?: number;
  categories?: string[];
  defaultValue?: unknown;
  status: VirtualParameterStatus;
  errorMessage?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

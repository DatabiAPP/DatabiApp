export enum ParameterTypeEnum {
  numeric_continuous = 0,
  numeric_discrete = 1,
  category = 2,
  geolocation = 3,
  text = 4,
}
export type ParameterType = keyof typeof ParameterTypeEnum;

export enum PopulationMethodEnum {
  manual = 0,
  excel = 1,
  logical_rule = 2,
}
export type PopulationMethod = keyof typeof PopulationMethodEnum;

export enum SyncMethodEnum {
  default_value = 0,
  empty = 1,
  automatic_rule = 2,
}
export type SyncMethod = keyof typeof SyncMethodEnum;

// Estados del ciclo de vida del parámetro
export enum ParameterStatusEnum {
  configuring = 0,
  initializing = 1,
  running = 2,
  error = 3,
  deleting = 4,
}
export type ParameterStatus = keyof typeof ParameterStatusEnum;

// Payloads para API de VirtualParams
export interface CreateVirtualParamPayload {
  externalDbId: string;
  tableName: string;
  name: string;
  parameterType: ParameterType;
  populationMethod: PopulationMethod;
  status?: ParameterStatus;
  categories?: string[];
  discreteCount?: number;
  syncMethod?: SyncMethod;
  defaultValue?: unknown;
}

export interface UpdateVirtualParamPayload {
  name?: string;
  parameterType?: ParameterType;
  populationMethod?: PopulationMethod;
  status?: ParameterStatus;
  categories?: string[];
  discreteCount?: number;
  syncMethod?: SyncMethod;
  errorMessage?: string;
  defaultValue?: unknown;
}

// Entidad de parámetro virtual (único modelo compartido)
export interface VirtualParam {
  id: string;
  externalDbId: string;
  tableName: string;
  name: string;
  parameterType: ParameterType;
  populationMethod: PopulationMethod;
  syncMethod?: SyncMethod;
  discreteCount?: number;
  categories?: string[];
  defaultValue?: unknown;
  status: ParameterStatus;
  errorMessage?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

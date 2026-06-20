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

import {
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';

const VALID_POPULATION_METHODS: readonly VirtualPopulationMethodEnum[] = [
  VirtualPopulationMethodEnum.manual,
  VirtualPopulationMethodEnum.excel,
] as const;

const DEFAULT_SYNC_METHODS: readonly VirtualSyncMethodEnum[] = [
  VirtualSyncMethodEnum.default_value,
  VirtualSyncMethodEnum.empty,
] as const;
const EMPTY_ONLY_SYNC_METHODS: readonly VirtualSyncMethodEnum[] = [VirtualSyncMethodEnum.empty];

export function getValidPopulationMethods() {
  return VALID_POPULATION_METHODS;
}

export function getValidSyncMethods(parameterType: VirtualParameterTypeEnum | undefined) {
  if (parameterType === VirtualParameterTypeEnum.geolocation) {
    return EMPTY_ONLY_SYNC_METHODS;
  }

  return DEFAULT_SYNC_METHODS;
}

export function supportsDefaultValue(parameterType: VirtualParameterTypeEnum | undefined) {
  return parameterType !== undefined && parameterType !== VirtualParameterTypeEnum.geolocation;
}

export function normalizeDefaultValue(
  parameterType: VirtualParameterTypeEnum | undefined,
  value: unknown
): unknown {
  if (
    parameterType === VirtualParameterTypeEnum.numeric_continuous ||
    parameterType === VirtualParameterTypeEnum.numeric_discrete
  ) {
    return value === '' || value === undefined ? value : Number(value);
  }

  return value;
}

import { useMemo } from 'react';
import { VirtualParameterTypeEnum, VirtualPopulationMethodEnum } from '@ikxvxn/databi-sharedtypes';
import type { VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';

interface StepState {
  isActive: boolean[];
  readOnly: boolean[];
}
export function useParameterStepActivation(
  dataSourceId: string | undefined,
  tableName: string | undefined,
  parameterType: VirtualParameterTypeEnum | undefined,
  parameterName: string,
  categories: string[],
  discreteCount: number | undefined,
  populationMethod: VirtualPopulationMethodEnum | undefined,
  isEditMode: boolean = false,
  effectiveStatus?: VirtualParameterStatus
): StepState {
  return useMemo(() => {
    const typeExtraValid =
      parameterType === VirtualParameterTypeEnum.category
        ? categories.length > 0
        : parameterType === VirtualParameterTypeEnum.numeric_discrete
          ? discreteCount !== undefined
          : true;

    const step0Active = true;

    const step1Active = Boolean(dataSourceId && tableName);

    const step2Active =
      step1Active &&
      parameterType !== undefined &&
      parameterName.trim().length > 0 &&
      typeExtraValid;

    const step3Active = step2Active;

    return {
      isActive: [step0Active, step1Active, step2Active, step3Active],
      readOnly: [true, false, true, false], // Step 0 and Step 2 are always read-only, Step 1 and Step 3 can be editable
    };
  }, [
    dataSourceId,
    tableName,
    parameterType,
    parameterName,
    categories,
    discreteCount,
    populationMethod,
    effectiveStatus,
    isEditMode,
  ]);
}

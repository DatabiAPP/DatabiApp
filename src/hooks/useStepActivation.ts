import { useMemo } from 'react';
import { DataSourceStatusEnum } from '@ikxvxn/databi-sharedtypes';

export function useStepActivation(
  connectionStatus: DataSourceStatusEnum,
  selectedTables: string[]
) {
  return useMemo(() => {
    const INVALID: DataSourceStatusEnum[] = [
      DataSourceStatusEnum.error,
      DataSourceStatusEnum.inactive,
    ];
    if (INVALID.includes(connectionStatus)) {
      return [true, false, false, false, false];
    }

    const hasTables = selectedTables.length > 0;
    return [true, true, hasTables, hasTables, true];
  }, [connectionStatus, selectedTables]);
}

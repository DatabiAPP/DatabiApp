// TODO: Volver este hook más genérico para usarlo en otros flujos (edición, otros procesos con steps similares)
import { useMemo } from 'react';
import { DataSourceStatusEnum } from '@ikxvxn/databi-sharedtypes';

export function useStepActivation(
  connectionStatus: DataSourceStatusEnum,
  selectedTables: string[],
  isEditMode: boolean = false
) {
  return useMemo(() => {
    // En modo edición, todos los steps están activos
    if (isEditMode) {
      return [true, true, true, true, true];
    }

    const INVALID: DataSourceStatusEnum[] = [
      DataSourceStatusEnum.error,
      DataSourceStatusEnum.inactive,
    ];
    if (INVALID.includes(connectionStatus)) {
      return [true, false, false, false, false];
    }

    const hasTables = selectedTables.length > 0;
    return [true, true, hasTables, hasTables, true];
  }, [connectionStatus, selectedTables, isEditMode]);
}

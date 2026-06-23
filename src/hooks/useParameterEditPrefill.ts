'use client';

import { useEffect, useRef } from 'react';
import {
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { toEnumValue } from '@/lib/utils';
import { ParameterModalMode } from '@/types/parameterModal';

interface PrefillSetters {
  setDataSourceId: (value: string) => void;
  setTableName: (value: string) => void;
  setParameterName: (value: string) => void;
  setParameterType: (value: VirtualParameterTypeEnum | undefined) => void;
  setPopulationMethod: (value: VirtualPopulationMethodEnum | undefined) => void;
  setSyncMethod: (value: VirtualSyncMethodEnum | undefined) => void;
  setDiscreteCount: (value: number | undefined) => void;
  setCategories: (value: string[]) => void;
  setDefaultValue: (value: unknown) => void;
}

/**
 * Hook para pre-llenar el formulario de parámetro cuando el modal abre en modo Edit.
 * Devuelve un ref que indica si los datos ya fueron pre-llenados.
 */
export function useParameterEditPrefill(
  mode: ParameterModalMode,
  param: VirtualParam | undefined,
  open: boolean,
  setters: PrefillSetters
) {
  const prefilledRef = useRef(false);

  // Reset cuando el modal se cierra para que al reabrirse se vuelva a pre-llenar
  useEffect(() => {
    if (!open) {
      prefilledRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (mode !== ParameterModalMode.Edit || !param || !open) return;
    // Solo ejecutar una vez por apertura del modal
    if (prefilledRef.current) return;

    const {
      setDataSourceId,
      setTableName,
      setParameterName,
      setParameterType,
      setPopulationMethod,
      setSyncMethod,
      setDiscreteCount,
      setCategories,
      setDefaultValue,
    } = setters;

    setDataSourceId(param.externalDbId);
    setTableName(param.tableName);
    setParameterName(param.name);

    setParameterType(
      toEnumValue(VirtualParameterTypeEnum, param.parameterType, VirtualParameterTypeEnum.text)
    );
    setPopulationMethod(
      toEnumValue(
        VirtualPopulationMethodEnum,
        param.populationMethod,
        VirtualPopulationMethodEnum.manual
      )
    );

    if (param.syncMethod !== undefined) {
      setSyncMethod(
        toEnumValue(VirtualSyncMethodEnum, param.syncMethod, VirtualSyncMethodEnum.empty)
      );
    }

    setDiscreteCount(param.discreteCount);
    setCategories(param.categories ?? []);
    setDefaultValue(param.defaultValue);

    prefilledRef.current = true;
  }, [mode, param, open, setters]);

  return prefilledRef;
}

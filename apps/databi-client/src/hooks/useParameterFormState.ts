'use client';

import { useState, useCallback, type Dispatch, type SetStateAction } from 'react';
import {
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';

export interface ParameterFormState {
  dataSourceId: string;
  tableName: string;
  parameterName: string;
  parameterType: VirtualParameterTypeEnum | undefined;
  populationMethod: VirtualPopulationMethodEnum | undefined;
  syncMethod: VirtualSyncMethodEnum | undefined;
  discreteCount: number | undefined;
  categories: string[];
}

const INITIAL_STATE: ParameterFormState = {
  dataSourceId: '',
  tableName: '',
  parameterName: '',
  parameterType: undefined,
  populationMethod: undefined,
  syncMethod: VirtualSyncMethodEnum.empty,
  discreteCount: undefined,
  categories: [],
};

export interface UseParameterFormStateResult {
  dataSourceId: string;
  tableName: string;
  parameterName: string;
  parameterType: VirtualParameterTypeEnum | undefined;
  populationMethod: VirtualPopulationMethodEnum | undefined;
  syncMethod: VirtualSyncMethodEnum | undefined;
  discreteCount: number | undefined;
  categories: string[];

  setDataSourceId: Dispatch<SetStateAction<string>>;
  setTableName: Dispatch<SetStateAction<string>>;
  setParameterName: Dispatch<SetStateAction<string>>;
  setParameterType: Dispatch<SetStateAction<VirtualParameterTypeEnum | undefined>>;
  setPopulationMethod: Dispatch<SetStateAction<VirtualPopulationMethodEnum | undefined>>;
  setSyncMethod: Dispatch<SetStateAction<VirtualSyncMethodEnum | undefined>>;
  setDiscreteCount: Dispatch<SetStateAction<number | undefined>>;
  setCategories: Dispatch<SetStateAction<string[]>>;

  resetFormState: () => void;
}

export function useParameterFormState(): UseParameterFormStateResult {
  const [dataSourceId, setDataSourceId] = useState(INITIAL_STATE.dataSourceId);
  const [tableName, setTableName] = useState(INITIAL_STATE.tableName);
  const [parameterName, setParameterName] = useState(INITIAL_STATE.parameterName);
  const [parameterType, setParameterType] = useState<VirtualParameterTypeEnum | undefined>(
    INITIAL_STATE.parameterType
  );
  const [populationMethod, setPopulationMethod] = useState<VirtualPopulationMethodEnum | undefined>(
    INITIAL_STATE.populationMethod
  );
  const [syncMethod, setSyncMethod] = useState<VirtualSyncMethodEnum | undefined>(
    INITIAL_STATE.syncMethod
  );
  const [discreteCount, setDiscreteCount] = useState<number | undefined>(
    INITIAL_STATE.discreteCount
  );
  const [categories, setCategories] = useState<string[]>(INITIAL_STATE.categories);

  const resetFormState = useCallback(() => {
    setDataSourceId(INITIAL_STATE.dataSourceId);
    setTableName(INITIAL_STATE.tableName);
    setParameterName(INITIAL_STATE.parameterName);
    setParameterType(INITIAL_STATE.parameterType);
    setPopulationMethod(INITIAL_STATE.populationMethod);
    setSyncMethod(INITIAL_STATE.syncMethod);
    setDiscreteCount(INITIAL_STATE.discreteCount);
    setCategories(INITIAL_STATE.categories);
  }, []);

  // Envolver setters en useCallback para mantenerlos estables entre renders
  const memoSetDataSourceId = useCallback(
    (value: SetStateAction<string>) => setDataSourceId(value),
    []
  );
  const memoSetTableName = useCallback((value: SetStateAction<string>) => setTableName(value), []);
  const memoSetParameterName = useCallback(
    (value: SetStateAction<string>) => setParameterName(value),
    []
  );
  const memoSetParameterType = useCallback(
    (value: SetStateAction<VirtualParameterTypeEnum | undefined>) => setParameterType(value),
    []
  );
  const memoSetPopulationMethod = useCallback(
    (value: SetStateAction<VirtualPopulationMethodEnum | undefined>) => setPopulationMethod(value),
    []
  );
  const memoSetSyncMethod = useCallback(
    (value: SetStateAction<VirtualSyncMethodEnum | undefined>) => setSyncMethod(value),
    []
  );
  const memoSetDiscreteCount = useCallback(
    (value: SetStateAction<number | undefined>) => setDiscreteCount(value),
    []
  );
  const memoSetCategories = useCallback(
    (value: SetStateAction<string[]>) => setCategories(value),
    []
  );

  return {
    dataSourceId,
    tableName,
    parameterName,
    parameterType,
    populationMethod,
    syncMethod,
    discreteCount,
    categories,
    setDataSourceId: memoSetDataSourceId,
    setTableName: memoSetTableName,
    setParameterName: memoSetParameterName,
    setParameterType: memoSetParameterType,
    setPopulationMethod: memoSetPopulationMethod,
    setSyncMethod: memoSetSyncMethod,
    setDiscreteCount: memoSetDiscreteCount,
    setCategories: memoSetCategories,
    resetFormState,
  };
}

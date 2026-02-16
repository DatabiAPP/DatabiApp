'use client';

import { useState, useCallback, type Dispatch, type SetStateAction } from 'react';
import { DataSourceStatusEnum } from '@ikxvxn/databi-sharedtypes';

export interface ModalFormState {
  connectionStatus: DataSourceStatusEnum;
  selectedProvider: number | undefined;
  selectedTableForMapping: string;
  syncType: number | undefined;
  syncFrequency: number | undefined;
  connectionUrl: string;
  dataSourceName: string;
  selectedTables: string[];
}

const INITIAL_STATE: ModalFormState = {
  connectionStatus: DataSourceStatusEnum.inactive,
  selectedProvider: undefined,
  selectedTableForMapping: '',
  syncType: undefined,
  syncFrequency: undefined,
  connectionUrl: '',
  dataSourceName: '',
  selectedTables: [],
};

export interface UseModalFormStateResult {
  // State values
  connectionStatus: DataSourceStatusEnum;
  selectedProvider: number | undefined;
  selectedTableForMapping: string;
  syncType: number | undefined;
  syncFrequency: number | undefined;
  connectionUrl: string;
  dataSourceName: string;
  selectedTables: string[];

  // Setters
  setConnectionStatus: Dispatch<SetStateAction<DataSourceStatusEnum>>;
  setSelectedProvider: Dispatch<SetStateAction<number | undefined>>;
  setSelectedTableForMapping: Dispatch<SetStateAction<string>>;
  setSyncType: Dispatch<SetStateAction<number | undefined>>;
  setSyncFrequency: Dispatch<SetStateAction<number | undefined>>;
  setConnectionUrl: Dispatch<SetStateAction<string>>;
  setDataSourceName: Dispatch<SetStateAction<string>>;
  setSelectedTables: Dispatch<SetStateAction<string[]>>;

  // Reset function
  resetFormState: () => void;
}

export function useModalFormState(): UseModalFormStateResult {
  const [connectionStatus, setConnectionStatus] = useState<DataSourceStatusEnum>(
    INITIAL_STATE.connectionStatus
  );
  const [selectedProvider, setSelectedProvider] = useState<number | undefined>(
    INITIAL_STATE.selectedProvider
  );
  const [selectedTableForMapping, setSelectedTableForMapping] = useState<string>(
    INITIAL_STATE.selectedTableForMapping
  );
  const [syncType, setSyncType] = useState<number | undefined>(INITIAL_STATE.syncType);
  const [syncFrequency, setSyncFrequency] = useState<number | undefined>(
    INITIAL_STATE.syncFrequency
  );
  const [connectionUrl, setConnectionUrl] = useState<string>(INITIAL_STATE.connectionUrl);
  const [dataSourceName, setDataSourceName] = useState<string>(INITIAL_STATE.dataSourceName);
  const [selectedTables, setSelectedTables] = useState<string[]>(INITIAL_STATE.selectedTables);

  const resetFormState = useCallback(() => {
    setConnectionStatus(INITIAL_STATE.connectionStatus);
    setSelectedProvider(INITIAL_STATE.selectedProvider);
    setSelectedTableForMapping(INITIAL_STATE.selectedTableForMapping);
    setSyncType(INITIAL_STATE.syncType);
    setSyncFrequency(INITIAL_STATE.syncFrequency);
    setConnectionUrl(INITIAL_STATE.connectionUrl);
    setDataSourceName(INITIAL_STATE.dataSourceName);
    setSelectedTables(INITIAL_STATE.selectedTables);
  }, []);

  return {
    connectionStatus,
    selectedProvider,
    selectedTableForMapping,
    syncType,
    syncFrequency,
    connectionUrl,
    dataSourceName,
    selectedTables,
    setConnectionStatus,
    setSelectedProvider,
    setSelectedTableForMapping,
    setSyncType,
    setSyncFrequency,
    setConnectionUrl,
    setDataSourceName,
    setSelectedTables,
    resetFormState,
  };
}

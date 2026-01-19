'use client';

import { useEffect, useRef } from 'react';
import {
  DataSourceStatusEnum,
  SyncModeEnum,
  TypeOfOriginEnum,
  AutomaticSyncModeEnum,
} from '@ikxvxn/databi-sharedtypes';
import type { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { toEnumValue } from '@/lib/utils';
import { DataSourceModalMode } from '@/types/dataSourceModal';

interface FieldMapping {
  originalField: string;
  alias: string;
  enabled: boolean;
}

interface PrefillSetters {
  setDataSourceName: (value: string) => void;
  setConnectionUrl: (value: string) => void;
  setSyncType: (value: number | undefined) => void;
  setSyncFrequency: (value: number | undefined) => void;
  setConnectionStatus: (value: DataSourceStatusEnum) => void;
  setSelectedProvider: (value: number | undefined) => void;
  setSelectedTables: (tables: string[]) => void;
  setMappingsFromData?: (tableName: string, mappings: FieldMapping[]) => void;
}

/**
 * Hook para pre-llenar datos del formulario cuando se abre el modal en modo Edit.
 * Devuelve un ref que indica si los datos ya fueron pre-llenados.
 */
export function useEditDataPrefill(
  mode: DataSourceModalMode,
  existingDataSource: IExternalDbClient | undefined,
  open: boolean,
  setters: PrefillSetters
) {
  const prefilledRef = useRef(false);

  useEffect(() => {
    if (mode !== DataSourceModalMode.Edit || !existingDataSource || !open) return;

    const {
      setDataSourceName,
      setConnectionUrl,
      setSyncType,
      setSyncFrequency,
      setConnectionStatus,
      setSelectedProvider,
      setSelectedTables,
      setMappingsFromData,
    } = setters;

    // Pre-llenar campos básicos
    setDataSourceName(existingDataSource.name || '');
    setConnectionUrl(existingDataSource.endpointUrl || '');

    // Convertir enums de forma segura
    setSyncType(toEnumValue(SyncModeEnum, existingDataSource.syncMode, SyncModeEnum.manual));

    if (existingDataSource.automaticSyncMode !== undefined) {
      setSyncFrequency(
        toEnumValue(
          AutomaticSyncModeEnum,
          existingDataSource.automaticSyncMode,
          AutomaticSyncModeEnum.daily
        )
      );
    }

    setConnectionStatus(
      toEnumValue(DataSourceStatusEnum, existingDataSource.status, DataSourceStatusEnum.active)
    );

    const providerValue = toEnumValue(TypeOfOriginEnum, existingDataSource.typeOfOrigin, -1);
    if (providerValue !== -1) {
      setSelectedProvider(providerValue);
    }

    // Pre-llenar tablas y mappings
    if (existingDataSource.tables && existingDataSource.tables.length > 0) {
      const tableNames = existingDataSource.tables.map((t) => t.name);
      setSelectedTables(tableNames);

      if (setMappingsFromData) {
        existingDataSource.tables.forEach((table) => {
          if (table.params) {
            const mappings = table.params.map((p) => ({
              originalField: p.name,
              alias: p.alias || p.name,
              enabled: true, // Por defecto habilitado si existe en la BD
            }));
            setMappingsFromData(table.name, mappings);
          }
        });
      }

      prefilledRef.current = true;
    }
  }, [mode, existingDataSource, open, setters]);

  return prefilledRef;
}

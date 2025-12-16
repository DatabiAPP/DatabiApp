'use client';

import { useState, useEffect, useRef, useMemo, useCallback, useReducer } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import StepConnection from '@/components/appModals/addDataSourceModal/StepConnection';
import StepTables from '@/components/appModals/addDataSourceModal/StepTables';
import StepMapping from '@/components/appModals/addDataSourceModal/StepMapping';
import StepSync from '@/components/appModals/addDataSourceModal/StepSync';
import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { DataSourceStatus } from '@ikxvxn/databi-sharedtypes';
const INVALID_CONNECTION_STATES: DataSourceStatus[] = ['error', 'inactive'];

const CONNECTION_STATUS_MESSAGES: Partial<Record<DataSourceStatus, string>> = {
  active: 'Conexión verificada y activa',
  error: 'Error en la conexión',
  inactive: 'Conexión inactiva',
};
import { useTablesFromShared } from '@/components/appModals/addDataSourceModal/useTablesFromShared';
import { useAppSelector } from '@/store/hooks';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';

import {
  INIT_TABLE,
  REMOVE_TABLE,
  TOGGLE_FIELD,
  UPDATE_FIELD,
  SET_MAPPINGS,
  RESET,
} from '@/store/mappingActions';

interface AddDataSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function AddDataSourceModal({ open, onOpenChange }: AddDataSourceModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const pageDataSources = locale.pages.dataSources;
  const statusConfig = getStatusConfig(pageDataSources.status);

  const [stepActive, setStepActive] = useState<boolean[]>([true, false, false, false, false]);

  const [connectionStatus, setConnectionStatus] = useState<DataSourceStatus>('inactive');
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [selectedTableForMapping, setSelectedTableForMapping] = useState<string>('');
  type TableMapping = { originalField: string; alias: string; enabled?: boolean };
  type MappingsState = Record<string, TableMapping[]>;

  type Action =
    | { type: typeof INIT_TABLE; table: string; fields: string[] }
    | { type: typeof REMOVE_TABLE; table: string }
    | { type: typeof TOGGLE_FIELD; table: string; fieldKey: string }
    | {
        type: typeof UPDATE_FIELD;
        table: string;
        fieldKey: string;
        field: 'alias';
        value: string;
      }
    | { type: typeof SET_MAPPINGS; mappings: MappingsState }
    | { type: typeof RESET };

  const mappingsReducer = (state: MappingsState, action: Action): MappingsState => {
    switch (action.type) {
      case INIT_TABLE: {
        const defaultMappings = (action.fields || []).map((name) => ({
          originalField: name,
          alias: name,
          enabled: true,
        }));
        return { ...state, [action.table]: defaultMappings };
      }
      case REMOVE_TABLE: {
        if (!Object.prototype.hasOwnProperty.call(state, action.table)) return state;
        const copy = { ...state };
        delete copy[action.table];
        return copy;
      }

      case TOGGLE_FIELD: {
        const arr = state[action.table] || [];
        return {
          ...state,
          [action.table]: arr.map((m) =>
            m.originalField === action.fieldKey ? { ...m, enabled: !m.enabled } : m
          ),
        };
      }
      case UPDATE_FIELD: {
        const arr = state[action.table] || [];
        return {
          ...state,
          [action.table]: arr.map((m) =>
            m.originalField === action.fieldKey
              ? ({ ...m, [action.field]: action.value } as TableMapping)
              : m
          ),
        };
      }
      case SET_MAPPINGS:
        return { ...action.mappings };
      case RESET:
        return {};
      default:
        return state;
    }
  };

  const [tableMappings, dispatchMappings] = useReducer(mappingsReducer, {} as MappingsState);
  const [syncType, setSyncType] = useState<string>('manual');
  const [syncFrequency, setSyncFrequency] = useState<string>('daily');

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStepActive([true, false, false, false, false]);
      setConnectionStatus('inactive');
      setSelectedTables([]);
      setSelectedProvider('');
      setSelectedTableForMapping('');
      dispatchMappings({ type: RESET });
      setSyncType('manual');
      setSyncFrequency('daily');
    }
    onOpenChange(nextOpen);
  };

  const fieldMappings = useMemo(
    () => (selectedTableForMapping ? tableMappings[selectedTableForMapping] || [] : []),
    [selectedTableForMapping, tableMappings]
  );

  const originTypeMap = useAppSelector(selectOriginTypeMap);

  const { tables, sampleFields } = useTablesFromShared(selectedProvider, connectionStatus);

  const autoSelectedRef = useRef(false);

  useEffect(() => {
    if (tables.length > 0 && selectedTables.length === 0 && !autoSelectedRef.current) {
      const allKeys = tables.map((t) => t.key);
      setSelectedTables(allKeys);
      autoSelectedRef.current = true;
    }
  }, [tables, selectedTables.length]);

  useEffect(() => {
    if (!selectedProvider || connectionStatus === 'inactive') {
      autoSelectedRef.current = false;
    }
  }, [selectedProvider, connectionStatus]);

  useEffect(() => {
    if (INVALID_CONNECTION_STATES.includes(connectionStatus)) {
      setStepActive([true, false, false, false, false]);
      return;
    }

    const hasTables = selectedTables.length > 0;
    setStepActive([true, true, hasTables, hasTables, true]);
  }, [selectedTables, connectionStatus]);

  useEffect(() => {
    if (!selectedTableForMapping) return;
    if (Object.prototype.hasOwnProperty.call(tableMappings, selectedTableForMapping)) return;

    const fields = sampleFields[selectedTableForMapping] || [];
    dispatchMappings({ type: INIT_TABLE, table: selectedTableForMapping, fields });
  }, [selectedTableForMapping, tableMappings, sampleFields]);

  const handleTableToggle = useCallback(
    (tableKey: string) => {
      setSelectedTables((prev) => {
        const isRemoving = prev.includes(tableKey);
        const newTables = isRemoving ? prev.filter((t) => t !== tableKey) : [...prev, tableKey];

        if (isRemoving) {
          dispatchMappings({ type: REMOVE_TABLE, table: tableKey });
          if (selectedTableForMapping === tableKey) {
            setSelectedTableForMapping('');
          }
        }

        return newTables;
      });
    },
    [selectedTableForMapping]
  );

  const handleDeselectFieldMapping = useCallback(
    (fieldKey: string) => {
      if (!selectedTableForMapping) return;
      dispatchMappings({ type: TOGGLE_FIELD, table: selectedTableForMapping, fieldKey });
    },
    [selectedTableForMapping]
  );

  const handleFieldMappingChange = useCallback(
    (fieldKey: string, field: 'alias', value: string) => {
      if (!selectedTableForMapping) return;
      dispatchMappings({
        type: UPDATE_FIELD,
        table: selectedTableForMapping,
        fieldKey,
        field,
        value,
      });
    },
    [selectedTableForMapping]
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle id="add-ds-title" className="sr-only">
              Integración de Bases de Datos Externas
            </DialogTitle>
            <SeccionTitleGroup
              title="Integración de Bases de Datos Externas"
              description="Vincula una conexión a una base de datos externa para sincronizar información automáticamente"
            />
            <span aria-live="polite" className="sr-only">
              {CONNECTION_STATUS_MESSAGES[connectionStatus] ?? 'Estado de conexión desconocido'}
            </span>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <StepConnection
              isActive={stepActive[0]}
              selectedProvider={selectedProvider}
              setSelectedProvider={setSelectedProvider}
              originTypeMap={originTypeMap}
              onConnectionStatusChange={setConnectionStatus}
              connectionStatus={connectionStatus}
              statusConfig={statusConfig}
            />

            <StepTables
              isActive={stepActive[1]}
              tables={tables}
              selectedTables={selectedTables}
              handleTableToggle={handleTableToggle}
            />

            <StepMapping
              isActive={stepActive[2]}
              selectedTableForMapping={selectedTableForMapping}
              setSelectedTableForMapping={setSelectedTableForMapping}
              selectedTables={selectedTables}
              tables={tables}
              fieldMappings={fieldMappings}
              handleDeselectFieldMapping={handleDeselectFieldMapping}
              handleFieldMappingChange={handleFieldMappingChange}
            />

            <StepSync
              isActive={stepActive[3]}
              syncType={syncType}
              syncFrequency={syncFrequency}
              onSyncTypeChange={setSyncType}
              onSyncFrequencyChange={setSyncFrequency}
            />
          </div>

          <DialogFooter className="gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              type="button"
              className={`whitespace-nowrap cursor-pointer bg-white gap-2 text-[var(--color-error)] hover:bg-[var(--color-error)]/5 hover:border-[var(--color-error)]/50`}
            >
              <span className="text-[var(--color-error)]">{common.cancel}</span>
            </Button>
            <Button onClick={() => {}} className="btn-primary">
              {common.save}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export default AddDataSourceModal;

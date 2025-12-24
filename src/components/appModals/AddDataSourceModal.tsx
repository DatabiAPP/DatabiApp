'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import StepConnection from '@/components/appModals/addDataSourceModalComponents/StepConnection';
import StepTables from '@/components/appModals/addDataSourceModalComponents/StepTables';
import StepMapping from '@/components/appModals/addDataSourceModalComponents/StepMapping';
import StepSync from '@/components/appModals/addDataSourceModalComponents/StepSync';
import ModalFooter from '@/components/appModals/ModalFooter';

import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { useTablesFromShared } from '@/hooks/useTablesFromShared';
import { useAppSelector } from '@/hooks/useStore';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';

import {
  DataSourceStatusEnum,
  SyncModeEnum,
  AutomaticSyncModeEnum,
} from '@ikxvxn/databi-sharedtypes';
import { useMappings } from '@/hooks/useMappings';
import { useAutoSelectTables } from '@/hooks/useAutoSelectTables';
import { useStepActivation } from '@/hooks/useStepActivation';
import { anyTableHasErrors } from '@/app/validators/mappingValidation';

const INVALID_CONNECTION_STATES: DataSourceStatusEnum[] = [
  DataSourceStatusEnum.error,
  DataSourceStatusEnum.inactive,
];

interface AddDataSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function AddDataSourceModal({ open, onOpenChange }: AddDataSourceModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const pageDataSources = locale.pages.dataSources;
  const statusConfig = getStatusConfig(pageDataSources.status);

  const [connectionStatus, setConnectionStatus] = useState<DataSourceStatusEnum>(
    DataSourceStatusEnum.inactive
  );
  const [selectedProvider, setSelectedProvider] = useState<number | undefined>(undefined);
  const [selectedTableForMapping, setSelectedTableForMapping] = useState<string>('');
  const {
    initializeTableMappings,
    removeTableMappings,
    toggleFieldEnabled,
    updateFieldAlias,
    resetMappings,
    selectFieldMappings,
  } = useMappings();
  const { tables: derivedTables, sampleFields: derivedSampleFields } =
    useTablesFromShared(selectedProvider);

  const tables = derivedTables;
  const sampleFields = derivedSampleFields;

  const { selectedTables, setSelectedTables, toggleTable } = useAutoSelectTables(
    tables,
    selectedProvider,
    connectionStatus
  );
  const [syncType, setSyncType] = useState<number>(SyncModeEnum.manual);
  const [syncFrequency, setSyncFrequency] = useState<number>(AutomaticSyncModeEnum.daily);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setConnectionStatus(DataSourceStatusEnum.inactive);
      setSelectedTables([]);
      setSelectedProvider(undefined);
      setSelectedTableForMapping('');
      resetMappings();
      setSyncType(SyncModeEnum.manual);
      setSyncFrequency(AutomaticSyncModeEnum.daily);
    }
    onOpenChange(nextOpen);
  };

  const fieldMappings = useMemo(
    () => (selectedTableForMapping ? selectFieldMappings(selectedTableForMapping) || [] : []),
    [selectedTableForMapping, selectFieldMappings]
  );

  const originTypeMap = useAppSelector(selectOriginTypeMap);

  const stepActive = useStepActivation(connectionStatus, selectedTables);

  useEffect(() => {
    if (!selectedTableForMapping) return;
    const existing = selectFieldMappings(selectedTableForMapping);
    if (existing && existing.length > 0) return;

    const fields = sampleFields[selectedTableForMapping] || [];
    initializeTableMappings(selectedTableForMapping, fields);
  }, [selectedTableForMapping, sampleFields, selectFieldMappings, initializeTableMappings]);

  useEffect(() => {
    if (!selectedTables || selectedTables.length === 0) return;
    for (const tableKey of selectedTables) {
      const existing = selectFieldMappings(tableKey);
      if (!existing || existing.length === 0) {
        const fields = sampleFields[tableKey] || [];
        if (fields.length > 0) {
          initializeTableMappings(tableKey, fields);
        }
      }
    }
  }, [selectedTables, selectFieldMappings, initializeTableMappings, sampleFields]);

  const handleTableToggle = useCallback(
    (tableKey: string) => {
      const isRemoving = selectedTables.includes(tableKey);
      setSelectedTables((prev) =>
        isRemoving ? prev.filter((t) => t !== tableKey) : [...prev, tableKey]
      );
      if (isRemoving) {
        removeTableMappings(tableKey);
        if (selectedTableForMapping === tableKey) setSelectedTableForMapping('');
      }
    },
    [selectedTables, removeTableMappings, selectedTableForMapping, setSelectedTables]
  );

  const handleDeselectFieldMapping = useCallback(
    (fieldKey: string) => {
      if (!selectedTableForMapping) return;
      toggleFieldEnabled(selectedTableForMapping, fieldKey);
    },
    [selectedTableForMapping, toggleFieldEnabled]
  );

  const handleFieldMappingChange = useCallback(
    (fieldKey: string, field: 'alias', value: string) => {
      if (!selectedTableForMapping) return;
      updateFieldAlias(selectedTableForMapping, fieldKey, value);
    },
    [selectedTableForMapping, updateFieldAlias]
  );

  const hasMappingErrors = useMemo(() => {
    return anyTableHasErrors(selectedTables, selectFieldMappings);
  }, [selectedTables, selectFieldMappings, connectionStatus]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle id="add-ds-title" className="sr-only">
              {pageDataSources.modal?.title}
            </DialogTitle>
            <SeccionTitleGroup
              title={pageDataSources.modal?.title}
              description={pageDataSources.modal?.description}
            />
            <span aria-live="polite" className="sr-only">
              {
                pageDataSources.modal?.statusLabels?.[
                  DataSourceStatusEnum[connectionStatus] as keyof typeof DataSourceStatusEnum
                ]
              }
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

          <ModalFooter
            secondaryText={common.cancel}
            primaryText={common.save}
            onSecondary={() => handleOpenChange(false)}
            onPrimary={() => {}}
            primaryDisabled={
              hasMappingErrors || INVALID_CONNECTION_STATES.includes(connectionStatus)
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
export default AddDataSourceModal;

'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Database } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import StepConnection from '@/components/appModals/dataSourceModalComponents/StepConnection';
import StepTables from '@/components/appModals/dataSourceModalComponents/StepTables';
import StepMapping from '@/components/appModals/dataSourceModalComponents/StepMapping';
import StepSync from '@/components/appModals/dataSourceModalComponents/StepSync';
import StepLog from '@/components/appModals/dataSourceModalComponents/StepLog';
import { ManualSyncProgressList } from '@/components/appModals/dataSourceModalComponents/ManualSyncProgressList';
import ModalFooter from '@/components/appModals/ModalFooter';

import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { useTablesFromShared } from '@/hooks/useTablesFromShared';
import { originTypeMap } from '@/config/origins';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { useModalFormState } from '@/hooks/useModalFormState';

import { DataSourceStatusEnum, SyncModeEnum, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import type { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { toEnumValue, toEnumKey, getStoredCurrentCompanyId } from '@/lib/utils';
import { useMappings } from '@/hooks/useMappings';
import { useStepActivation } from '@/hooks/useStepActivation';
import { useEditDataPrefill } from '@/hooks/useEditDataPrefill';
import { anyTableHasErrors } from '@/app/validators/mappingValidation';
import { useSaveDataSource } from '@/hooks/useSaveDataSource';
import { useUpdateDataSource } from '@/hooks/useUpdateDataSource';
import { useHasChanges } from '@/hooks/useHasChanges';
import { useManualSyncTables, ManualSyncStatusEnum } from '@/hooks/useManualSyncTables';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';

import { DataSourceModalMode } from '@/types/dataSourceModal';
import type { DataSourceModalProps } from '@/types/dataSourceModal';

const INVALID_CONNECTION_STATES: DataSourceStatusEnum[] = [
  DataSourceStatusEnum.error,
  DataSourceStatusEnum.inactive,
];

function DataSourceModal({
  mode: initialMode,
  dataSourceId: initialDataSourceId,
  open,
  onOpenChange,
}: DataSourceModalProps) {
  const locale = getLocaleTexts();
  const common = locale.common;
  const pageDataSources = locale.pages.dataSources;
  const modal = pageDataSources.modal;
  const statusConfig = getStatusConfig(pageDataSources.status);

  // Estado interno para permitir transición Create → Edit después de guardar
  const [mode, setMode] = useState<DataSourceModalMode>(initialMode);
  const [dataSourceId, setDataSourceId] = useState<string | undefined>(initialDataSourceId);

  // Sincronizar con props cuando cambian externamente
  useEffect(() => {
    setMode(initialMode);
    setDataSourceId(initialDataSourceId);
  }, [initialMode, initialDataSourceId]);

  const isEditMode = mode === DataSourceModalMode.Edit;

  // Empresa seleccionada en la sesión actual (no un id hardcodeado).
  // Si Redux aún no se ha rehidratado (p. ej. recarga de página sin cookie
  // de sesión visible en localhost), se recurre a la empresa persistida.
  const selectedCompanyIdFromStore = useAppSelector(selectCurrentCompanyId);
  const selectedCompanyId = selectedCompanyIdFromStore ?? getStoredCurrentCompanyId();

  // Obtener datos existentes si estamos en modo Edit
  const existingDataSource = useAppSelector((state) =>
    isEditMode && dataSourceId
      ? state.dataSources.items.find((ds: IExternalDbClient) => ds.id === dataSourceId)
      : undefined
  );

  // Estado solo lectura: solo syncing bloquea la edición
  const isReadOnly = useMemo(() => {
    if (!isEditMode || !existingDataSource) return false;
    const statusEnum = toEnumValue(
      DataSourceStatusEnum,
      existingDataSource.status,
      DataSourceStatusEnum.active
    );
    return statusEnum === DataSourceStatusEnum.syncing;
  }, [isEditMode, existingDataSource]);

  // Estado centralizado del formulario
  const formState = useModalFormState();
  const {
    connectionStatus,
    setConnectionStatus,
    selectedProvider,
    setSelectedProvider,
    selectedTableForMapping,
    setSelectedTableForMapping,
    syncType,
    setSyncType,
    syncFrequency,
    setSyncFrequency,
    connectionUrl,
    setConnectionUrl,
    dataSourceName,
    setDataSourceName,
    selectedTables,
    setSelectedTables,
    resetFormState,
  } = formState;

  // Mappings
  const {
    initializeTableMappings,
    removeTableMappings,
    toggleFieldEnabled,
    updateFieldAlias,
    resetMappings,
    selectFieldMappings,
    setMappingsFromData,
  } = useMappings();

  // Tablas disponibles según el proveedor seleccionado
  const { tables, sampleFields } = useTablesFromShared(selectedProvider);

  // Guardar (Create)
  const { status: saveStatus, save, reset: resetSave } = useSaveDataSource();

  // Actualizar (Edit)
  const { status: updateStatus, update, reset: resetUpdate } = useUpdateDataSource();

  // Actualización manual de tablas (ej: refrescar tablas de QuickBooks)
  const {
    status: manualSyncStatus,
    progress: manualSyncProgress,
    sync: manualSyncTables,
    reset: resetManualSync,
  } = useManualSyncTables();

  // Estado editable para detectar cambios
  const editableState = useMemo(
    () => ({
      name: dataSourceName,
      syncMode: syncType,
      automaticSyncMode: syncFrequency,
      mappings: selectedTables.map((t) => ({
        table: t,
        fields: selectFieldMappings(t) || [],
      })),
    }),
    [dataSourceName, syncType, syncFrequency, selectedTables, selectFieldMappings]
  );

  // Detectar cambios en modo Edit
  const { hasChanges, setOriginal: setOriginalState, resetOriginal } = useHasChanges(editableState);

  // Pre-llenar datos en modo Edit
  const editDataPrefilledRef = useEditDataPrefill(
    mode,
    existingDataSource,
    open,
    useMemo(
      () => ({
        setDataSourceName,
        setConnectionUrl,
        setSyncType,
        setSyncFrequency,
        setConnectionStatus,
        setSelectedProvider,
        setSelectedTables,
        setMappingsFromData,
      }),
      [
        setDataSourceName,
        setConnectionUrl,
        setSyncType,
        setSyncFrequency,
        setConnectionStatus,
        setSelectedProvider,
        setSelectedTables,
        setMappingsFromData,
      ]
    )
  );

  // Reset completo al cerrar el modal
  const handleClose = useCallback(() => {
    resetFormState();
    resetMappings();
    resetSave();
    resetUpdate();
    resetManualSync();
    resetOriginal();
    onOpenChange(false);
  }, [
    resetFormState,
    resetMappings,
    resetSave,
    resetUpdate,
    resetManualSync,
    resetOriginal,
    onOpenChange,
  ]);

  // Reset al abrir en modo Create (no Edit)
  useEffect(() => {
    if (open && !isEditMode) {
      resetFormState();
      resetMappings();
      resetSave();
      resetUpdate();
      resetManualSync();
      resetOriginal();
    }
  }, [
    open,
    isEditMode,
    resetFormState,
    resetMappings,
    resetSave,
    resetUpdate,
    resetManualSync,
    resetOriginal,
  ]);

  // Establecer estado original después del prefill en modo Edit
  useEffect(() => {
    if (isEditMode && editDataPrefilledRef.current && open) {
      // Dar tiempo para que los estados se actualicen
      const timeoutId = setTimeout(() => {
        setOriginalState(editableState);
      }, 100);
      return () => clearTimeout(timeoutId);
    }
  }, [isEditMode, editDataPrefilledRef.current, open, setOriginalState, editableState]);

  // Mappings para la tabla seleccionada
  const fieldMappings = useMemo(
    () => (selectedTableForMapping ? selectFieldMappings(selectedTableForMapping) || [] : []),
    [selectedTableForMapping, selectFieldMappings]
  );

  // Activación de pasos
  const stepActive = useStepActivation(connectionStatus, selectedTables, isEditMode);

  // Auto-seleccionar tablas cuando se conecta exitosamente (solo en Create)
  // La conexión exitosa pone el status en 'incomplete' (porque faltan tablas y mappings)
  const prevConnectionStatusRef = useRef<DataSourceStatusEnum | null>(null);

  useEffect(() => {
    // No auto-seleccionar en modo Edit
    if (isEditMode) return;

    // Solo cuando la conexión es exitosa (incomplete = verificado pero faltan pasos)
    if (connectionStatus !== DataSourceStatusEnum.incomplete) {
      prevConnectionStatusRef.current = connectionStatus;
      return;
    }

    // Solo si hay tablas disponibles
    if (tables.length === 0) return;

    // No auto-seleccionar si ya hay tablas seleccionadas
    if (selectedTables.length > 0) return;

    // Evitar re-autoseleccionar si ya está en incomplete previamente (evita override tras acciones del usuario)
    if (prevConnectionStatusRef.current === DataSourceStatusEnum.incomplete) return;

    const allTableKeys = tables.map((t) => t.key);
    setSelectedTables(allTableKeys);
    prevConnectionStatusRef.current = connectionStatus;
  }, [
    connectionStatus,
    tables,
    setSelectedTables,
    isEditMode,
    selectedTables.length,
    selectedProvider,
  ]);

  // Inicializar mappings para tablas seleccionadas
  useEffect(() => {
    if (isEditMode && editDataPrefilledRef.current) return;

    const tablesToInit = selectedTableForMapping
      ? [...new Set([...selectedTables, selectedTableForMapping])]
      : selectedTables;

    for (const tableKey of tablesToInit) {
      const existing = selectFieldMappings(tableKey);
      if (!existing || existing.length === 0) {
        const fields = sampleFields[tableKey] || [];
        if (fields.length > 0) {
          initializeTableMappings(tableKey, fields);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedTables,
    selectedTableForMapping,
    sampleFields,
    selectFieldMappings,
    initializeTableMappings,
    isEditMode,
  ]);

  // Handlers
  const handleTableToggle = useCallback(
    (tableKey: string) => {
      if (isReadOnly || isEditMode) return; // En edit no se pueden cambiar tablas

      const isRemoving = selectedTables.includes(tableKey);
      setSelectedTables((prev) =>
        isRemoving ? prev.filter((t) => t !== tableKey) : [...prev, tableKey]
      );

      if (isRemoving) {
        removeTableMappings(tableKey);
        if (selectedTableForMapping === tableKey) setSelectedTableForMapping('');
      }
    },
    [
      selectedTables,
      removeTableMappings,
      selectedTableForMapping,
      setSelectedTables,
      setSelectedTableForMapping,
      isReadOnly,
      isEditMode,
    ]
  );

  const handleDeselectFieldMapping = useCallback(
    (fieldKey: string) => {
      if (isReadOnly || !selectedTableForMapping) return;
      toggleFieldEnabled(selectedTableForMapping, fieldKey);
    },
    [selectedTableForMapping, toggleFieldEnabled, isReadOnly]
  );

  const handleFieldMappingChange = useCallback(
    (fieldKey: string, _field: 'alias', value: string) => {
      if (!selectedTableForMapping) return;
      updateFieldAlias(selectedTableForMapping, fieldKey, value);
    },
    [selectedTableForMapping, updateFieldAlias]
  );

  // Validaciones
  const hasMappingErrors = useMemo(
    () => anyTableHasErrors(selectedTables, selectFieldMappings),
    [selectedTables, selectFieldMappings]
  );
  const hasSyncErrors = useMemo(
    () =>
      syncType === undefined ||
      (syncType === SyncModeEnum.automatic && syncFrequency === undefined),
    [syncType, syncFrequency]
  );
  const hasNameError = useMemo(
    () => !dataSourceName || dataSourceName.trim().length === 0,
    [dataSourceName]
  );

  const nameErrorMessage = useMemo(() => {
    if (!isEditMode || !hasNameError) return null;
    return modal.ui?.dataSourceNameRequired || 'El nombre es obligatorio';
  }, [isEditMode, hasNameError, modal.ui]);

  const canSave = useMemo(() => {
    if (isReadOnly) return false;
    if (isEditMode) return !(hasMappingErrors || hasSyncErrors || hasNameError);
    return !(
      hasMappingErrors ||
      hasSyncErrors ||
      hasNameError ||
      INVALID_CONNECTION_STATES.includes(connectionStatus)
    );
  }, [hasMappingErrors, hasSyncErrors, hasNameError, connectionStatus, isReadOnly, isEditMode]);

  // Auto-actualizar status según validaciones (solo Create)
  useEffect(() => {
    if (connectionStatus === DataSourceStatusEnum.inactive) return;
    if (connectionStatus === DataSourceStatusEnum.error) return;
    if (isEditMode) return;

    if (canSave) {
      setConnectionStatus(DataSourceStatusEnum.active);
    } else if (hasSyncErrors || hasMappingErrors) {
      setConnectionStatus(DataSourceStatusEnum.incomplete);
    }
  }, [canSave, hasSyncErrors, hasMappingErrors, connectionStatus, isEditMode, setConnectionStatus]);

  // Guardar o Actualizar
  const handleSave = useCallback(async () => {
    if (!canSave || selectedProvider === undefined) return;
    if (!isEditMode && !selectedCompanyId) return;

    const typeOfOriginKey = toEnumKey(TypeOfOriginEnum, selectedProvider);
    if (!typeOfOriginKey) return;

    type DbMapType = Record<
      string,
      {
        table: string;
        fields: { name: string; type: string; isKey?: boolean; computed?: boolean }[];
        progressiveSyncField: string;
      }[]
    >;
    const dbMap = defaultTablesByExternalDb as DbMapType;
    const availableTables = dbMap[String(selectedProvider)] ?? [];

    const tablesToSave = selectedTables.map((tableKey) => {
      const tableInfo = availableTables.find((t) => t.table === tableKey);
      const mappings = selectFieldMappings(tableKey);

      const params = mappings
        .filter((m) => m.enabled !== false)
        .filter((m) => {
          const fieldInfo = tableInfo?.fields.find((f) => f.name === m.originalField);
          return fieldInfo?.computed !== true;
        })
        .map((m) => {
          const fieldInfo = tableInfo?.fields.find((f) => f.name === m.originalField);
          return {
            name: m.originalField,
            alias: m.alias || undefined,
            type: fieldInfo?.type || 'string',
            isKey: fieldInfo?.isKey || false,
          };
        });

      return {
        name: tableKey,
        params,
        initiallySynced:
          existingDataSource?.tables?.find((t) => t.name === tableKey)?.initiallySynced ?? false,
        progressiveSyncField: tableInfo?.progressiveSyncField,
      };
    });

    // Modo Edit: Actualizar
    if (isEditMode && dataSourceId) {
      const updatePayload = {
        name: dataSourceName,
        syncMode: syncType,
        automaticSyncMode: syncType === SyncModeEnum.automatic ? syncFrequency : undefined,
        tables: tablesToSave,
      };

      const result = await update(dataSourceId, updatePayload);
      if (result) {
        // Actualizar el estado original después de guardar exitosamente
        setOriginalState(editableState);
      }
      return;
    }

    // Modo Create: Crear nuevo
    const createPayload = {
      name: dataSourceName,
      typeOfOrigin: typeOfOriginKey,
      endpointUrl: connectionUrl,
      syncMode: syncType,
      automaticSyncMode: syncType === SyncModeEnum.automatic ? syncFrequency : undefined,
      tables: tablesToSave,
      companyId: selectedCompanyId as string,
    };

    const result = await save(createPayload);

    // Si es modo Create y guardó exitosamente, transicionar a Edit
    if (result && mode === DataSourceModalMode.Create) {
      const createdId = result.id;
      if (createdId) {
        setMode(DataSourceModalMode.Edit);
        setDataSourceId(createdId);
        // Establecer el estado original para el nuevo modo Edit
        setTimeout(() => setOriginalState(editableState), 100);
      }
    }
  }, [
    canSave,
    selectedProvider,
    selectedTables,
    selectFieldMappings,
    connectionUrl,
    syncType,
    syncFrequency,
    save,
    update,
    dataSourceName,
    mode,
    isEditMode,
    dataSourceId,
    existingDataSource,
    setOriginalState,
    editableState,
    selectedCompanyId,
  ]);

  // Actualización manual de tablas (ej: refrescar tablas de QuickBooks)
  const handleManualSyncTables = useCallback(async () => {
    if (!dataSourceId || selectedTables.length === 0 || !selectedCompanyId) return;

    await manualSyncTables({
      companyId: selectedCompanyId,
      externalDbId: dataSourceId,
      tables: selectedTables,
    });
  }, [dataSourceId, selectedTables, selectedCompanyId, manualSyncTables]);

  // Textos
  const modalTitle = isEditMode ? modal.editTitle : modal.title;
  const modalDescription = isEditMode ? modal.editDescription : modal.description;
  const savingText = modal.saveMessages?.creatingDb ?? 'Guardando...';
  const updatingText = modal.saveMessages?.updatingDb ?? 'Actualizando...';
  const manualSyncButtonText = modal.saveMessages?.manualSyncButton ?? 'Actualizar tablas';
  const manualSyncingButtonText =
    modal.saveMessages?.manualSyncingButton ?? 'Actualizando tablas...';
  const manualSyncProgressTitle =
    modal.saveMessages?.manualSyncProgressTitle ?? 'Progreso de la actualización';
  const manualSyncStateLabels = {
    pending: modal.saveMessages?.manualSyncStatePending ?? 'En espera',
    processing: modal.saveMessages?.manualSyncStateProcessing ?? 'Actualizando...',
    done: modal.saveMessages?.manualSyncStateDone ?? 'Actualizada',
    error: modal.saveMessages?.manualSyncStateError ?? 'Error',
  } as const;

  // Estado combinado de guardado/actualización
  const isSaving = saveStatus === 'saving' || updateStatus === 'saving';
  const isManualSyncing = manualSyncStatus === ManualSyncStatusEnum.syncing;

  const primaryButtonText = useMemo(() => {
    if (isSaving) {
      return isEditMode ? updatingText : savingText;
    }
    return isEditMode ? common.update : common.save;
  }, [isSaving, isEditMode, updatingText, savingText, common.update, common.save]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden w-[95vw] sm:w-full general-modal-container">
        <div className="w-full overflow-x-hidden">
          <DialogHeader>
            <DialogTitle id="ds-modal-title" className="sr-only">
              {modalTitle}
            </DialogTitle>
            <SeccionTitleGroup title={modalTitle} description={modalDescription} Icon={Database} />
            {isReadOnly && (
              <p className="text-sm text-[var(--color-warning)] mt-2 p-2 rounded-md bg-[var(--color-warning)]/10 border border-[var(--color-warning)]/30">
                {modal.readOnlyNotice}
              </p>
            )}
            <span aria-live="polite" className="sr-only">
              {
                modal.statusLabels?.[
                  DataSourceStatusEnum[connectionStatus] as keyof typeof DataSourceStatusEnum
                ]
              }
            </span>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <StepConnection
              isActive={stepActive[0]}
              readOnly={isReadOnly}
              selectedProvider={selectedProvider}
              setSelectedProvider={setSelectedProvider}
              originTypeMap={originTypeMap}
              onConnectionStatusChange={setConnectionStatus}
              connectionStatus={connectionStatus}
              statusConfig={statusConfig}
              connectionUrl={connectionUrl}
              onConnectionUrlChange={setConnectionUrl}
              dataSourceName={dataSourceName}
              onDataSourceNameChange={setDataSourceName}
              externalNameError={nameErrorMessage}
            />
            <StepTables
              isActive={stepActive[1]}
              readOnly={isReadOnly}
              tables={tables}
              selectedTables={selectedTables}
              handleTableToggle={handleTableToggle}
            />
            <StepMapping
              isActive={stepActive[2]}
              readOnly={isEditMode || isReadOnly}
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
              readOnly={isReadOnly}
              syncType={syncType}
              syncFrequency={syncFrequency}
              onSyncTypeChange={setSyncType}
              onSyncFrequencyChange={setSyncFrequency}
            />
            {isEditMode && <StepLog isActive={stepActive[4] ?? true} />}
          </div>

          {manualSyncProgress && (
            <ManualSyncProgressList
              title={manualSyncProgressTitle}
              progress={manualSyncProgress}
              stateLabels={manualSyncStateLabels}
            />
          )}

          <ModalFooter
            secondaryText={common.cancel}
            primaryText={primaryButtonText}
            onSecondary={handleClose}
            onPrimary={handleSave}
            primaryDisabled={
              isReadOnly ||
              isSaving ||
              hasMappingErrors ||
              hasSyncErrors ||
              hasNameError ||
              (isEditMode && !hasChanges) ||
              (!isEditMode && INVALID_CONNECTION_STATES.includes(connectionStatus))
            }
            primaryLoading={isSaving}
            extraButton={{
              text: isManualSyncing ? manualSyncingButtonText : manualSyncButtonText,
              onClick: handleManualSyncTables,
              disabled:
                !dataSourceId ||
                !selectedCompanyId ||
                selectedTables.length === 0 ||
                isManualSyncing ||
                isSaving,
              loading: isManualSyncing,
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DataSourceModal;

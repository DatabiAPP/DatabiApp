'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Database } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import { SeccionTitleGroup } from '@/components/seccionTitleGroups';
import StepConnection from '@/components/appModals/dataSourceModalComponents/StepConnection';
import StepTables from '@/components/appModals/dataSourceModalComponents/StepTables';
import StepMapping from '@/components/appModals/dataSourceModalComponents/StepMapping';
import StepSync from '@/components/appModals/dataSourceModalComponents/StepSync';
import StepLog from '@/components/appModals/dataSourceModalComponents/StepLog';
import ModalFooter from '@/components/appModals/ModalFooter';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';

import { getLocaleTexts } from '@/i18n';
import { getStatusConfig } from '@/config/pagesSchema';
import { useTablesFromShared } from '@/hooks/useTablesFromShared';
import { originTypeMap } from '@/config/origins';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { selectCurrentCompanyId } from '@/store/authSlice';
import { setActiveDataSourceModal } from '@/store/dataSourceSlice';
import { useModalFormState } from '@/hooks/useModalFormState';

import { DataSourceStatusEnum, SyncModeEnum, TypeOfOriginEnum } from '@ikxvxn/databi-sharedtypes';
import { toEnumValue, toEnumKey, getStoredCurrentCompanyId } from '@/lib/utils';
import { useMappings } from '@/hooks/useMappings';
import { useStepActivation } from '@/hooks/useStepActivation';
import { useEditDataPrefill } from '@/hooks/useEditDataPrefill';
import { anyTableHasErrors } from '@/app/validators/mappingValidation';
import { useSaveDataSource } from '@/hooks/useSaveDataSource';
import { useUpdateDataSource } from '@/hooks/useUpdateDataSource';
import { useHasChanges } from '@/hooks/useHasChanges';
import { useManualSyncTables, ManualSyncStatusEnum } from '@/hooks/useManualSyncTables';
import { useSyncRunPolling, isSyncRunTerminal } from '@/hooks/useSyncRunPolling';
import { TIMING } from '@/config/timing';
import {
  retryFailedTablesSequentially,
  retryTableWithReconciliation,
} from '@/utils/retryFailedTablesSequentially';
import {
  getDataSourceActivityHistory,
  getSyncRun,
  getSyncTableRows,
  retrySyncTable,
} from '@/api/externalDbService';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import type { SyncRunDetail, SyncTableRowsPage } from '@ikxvxn/databi-sharedtypes';

import { DataSourceModalMode } from '@/types/dataSourceModal';
import type { DataSourceActivityPage, DataSourceModalProps } from '@/types/dataSourceModal';

const INVALID_CONNECTION_STATES: DataSourceStatusEnum[] = [
  DataSourceStatusEnum.error,
  DataSourceStatusEnum.inactive,
];

const waitForRetryReconciliation = () =>
  new Promise<void>((resolve) => setTimeout(resolve, TIMING.SYNC_PROGRESS_RETRY_INTERVAL_MS));

async function retryTableAndReconcile(
  externalDbId: string,
  run: SyncRunDetail,
  tableName: string,
  onRunUpdate: (run: SyncRunDetail) => void,
  messages: { tableNotFound: string; unconfirmed: string }
): Promise<'completed' | 'failed'> {
  const maxPolls = Math.ceil(
    TIMING.MANUAL_TABLE_SYNC_TIMEOUT_MS / TIMING.SYNC_PROGRESS_RETRY_INTERVAL_MS
  );
  return retryTableWithReconciliation({
    run,
    tableName,
    retryRequest: async () => {
      const result = await retrySyncTable(externalDbId, run.id, tableName);
      if (result.status === 'completed') return 'completed';
      if (result.status === 'failed') return 'failed';
      return 'started';
    },
    fetchRun: () => getSyncRun(externalDbId, run.id),
    waitForNextPoll: waitForRetryReconciliation,
    maxPolls,
    tableNotFoundMessage: messages.tableNotFound,
    unconfirmedMessage: messages.unconfirmed,
    onRunUpdate,
  });
}

function DataSourceModal({
  mode: initialMode,
  dataSourceId: initialDataSourceId,
  initialSyncRunId,
  open,
  onOpenChange,
}: DataSourceModalProps) {
  const dispatch = useAppDispatch();
  const { status: permissionsStatus, hasPermission } = useCompanyPermissions();
  const permissionsReady = permissionsStatus === 'ready';
  const canCreateDataSource = permissionsReady && hasPermission('data_source', 'create');
  const canUpdateDataSource = permissionsReady && hasPermission('data_source', 'update');
  const canSyncDataSource = permissionsReady && hasPermission('data_source', 'sync');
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
  const canMutateDataSource = isEditMode ? canUpdateDataSource : canCreateDataSource;

  // Empresa seleccionada en la sesión actual (no un id hardcodeado).
  // Si Redux aún no se ha rehidratado (p. ej. recarga de página sin cookie
  // de sesión visible en localhost), se recurre a la empresa persistida.
  const selectedCompanyIdFromStore = useAppSelector(selectCurrentCompanyId);
  const selectedCompanyId = selectedCompanyIdFromStore ?? getStoredCurrentCompanyId();

  // Obtener datos existentes si estamos en modo Edit
  const existingDataSource = useAppSelector((state) =>
    isEditMode && dataSourceId
      ? state.dataSources.items.find((ds) => ds.id === dataSourceId)
      : undefined
  );

  // Estado solo lectura: syncing o falta de permiso bloquean la edición
  const isSyncLocked = useMemo(() => {
    if (!isEditMode || !existingDataSource) return false;
    const statusEnum = toEnumValue(
      DataSourceStatusEnum,
      existingDataSource.status,
      DataSourceStatusEnum.active
    );
    return statusEnum === DataSourceStatusEnum.syncing;
  }, [isEditMode, existingDataSource]);
  const isReadOnly = isSyncLocked || !canMutateDataSource;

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
    sync: manualSyncTables,
    reset: resetManualSync,
  } = useManualSyncTables();
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [retryingTable, setRetryingTable] = useState<string | null>(null);
  const [retryingAllTables, setRetryingAllTables] = useState(false);
  const [historyPage, setHistoryPage] = useState<DataSourceActivityPage | null>(null);
  const [historyPageNumber, setHistoryPageNumber] = useState(1);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [historyDetailLoading, setHistoryDetailLoading] = useState(false);
  const [historyDetailRunId, setHistoryDetailRunId] = useState<string | null>(null);
  const [syncDetailsOpen, setSyncDetailsOpen] = useState(false);
  const [selectedHistoryRun, setSelectedHistoryRun] = useState<SyncRunDetail | null>(null);
  const [tableRowsOpen, setTableRowsOpen] = useState(false);
  const [tableRowsLoading, setTableRowsLoading] = useState(false);
  const [tableRowsError, setTableRowsError] = useState(false);
  const [selectedTableRunId, setSelectedTableRunId] = useState<string | null>(null);
  const [selectedTableName, setSelectedTableName] = useState<string | null>(null);
  const [selectedTableRows, setSelectedTableRows] = useState<SyncTableRowsPage | null>(null);
  const tableRowsRequestRef = useRef(0);
  const historyRefreshRunIdRef = useRef<string | null>(null);
  const discoveredRunIdRef = useRef<string | null>(null);
  const sourceSyncIsActive = Boolean(
    existingDataSource?.sync && !isSyncRunTerminal(existingDataSource.sync.status)
  );
  const trackedDetailsRunId =
    syncDetailsOpen &&
    selectedHistoryRun &&
    (retryingTable !== null || retryingAllTables || !isSyncRunTerminal(selectedHistoryRun.status))
      ? selectedHistoryRun.id
      : undefined;
  const shouldPollSyncRun =
    open &&
    isEditMode &&
    (sourceSyncIsActive ||
      manualSyncStatus === ManualSyncStatusEnum.syncing ||
      Boolean(trackedDetailsRunId));
  const { run: polledRun, error: syncRunError } = useSyncRunPolling(
    dataSourceId,
    shouldPollSyncRun,
    trackedDetailsRunId,
    retryingTable !== null ||
      retryingAllTables ||
      (!trackedDetailsRunId && manualSyncStatus === ManualSyncStatusEnum.syncing)
  );
  const syncRun = polledRun?.externalDbId === dataSourceId ? polledRun : null;
  const activePolledSyncRunId = syncRun && !isSyncRunTerminal(syncRun.status) ? syncRun.id : null;
  const displayedSyncRun =
    selectedHistoryRun &&
    syncRun?.id === selectedHistoryRun.id &&
    syncRun.lastUpdatedAt > selectedHistoryRun.lastUpdatedAt
      ? syncRun
      : (selectedHistoryRun ?? syncRun);
  const terminalSyncRunId = syncRun && isSyncRunTerminal(syncRun.status) ? syncRun.id : null;

  useEffect(() => {
    dispatch(setActiveDataSourceModal(open && isEditMode ? (dataSourceId ?? null) : null));
    return () => {
      dispatch(setActiveDataSourceModal(null));
    };
  }, [dataSourceId, dispatch, isEditMode, open]);

  useEffect(() => {
    setHistoryPage(null);
    setHistoryPageNumber(1);
    setSyncDetailsOpen(false);
    setTableRowsOpen(false);
    setSelectedTableRunId(null);
    setSelectedTableName(null);
    setSelectedTableRows(null);
    setTableRowsError(false);
    setHistoryDetailRunId(null);
    setHistoryDetailLoading(false);
    setSelectedHistoryRun(null);
    historyRefreshRunIdRef.current = null;
    discoveredRunIdRef.current = null;
  }, [dataSourceId, initialSyncRunId, open]);

  useEffect(() => {
    if (!open || !isEditMode || !dataSourceId) return;
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(false);
    getDataSourceActivityHistory(dataSourceId, historyPageNumber, 20)
      .then((page) => {
        if (!cancelled) setHistoryPage(page);
      })
      .catch(() => {
        if (!cancelled) setHistoryError(true);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dataSourceId, historyPageNumber, historyRefreshKey, isEditMode, open]);

  useEffect(() => {
    if (!open || !isEditMode || !dataSourceId || !historyPage || !activePolledSyncRunId) return;
    if (discoveredRunIdRef.current === activePolledSyncRunId) return;
    discoveredRunIdRef.current = activePolledSyncRunId;
    if (
      !historyPage?.items.some(
        (item) => item.kind === 'sync' && item.syncRunId === activePolledSyncRunId
      )
    ) {
      setHistoryRefreshKey((value) => value + 1);
    }
  }, [activePolledSyncRunId, dataSourceId, historyPage, isEditMode, open]);

  useEffect(() => {
    if (!open || !isEditMode || !terminalSyncRunId) return;
    if (historyRefreshRunIdRef.current === terminalSyncRunId) return;
    historyRefreshRunIdRef.current = terminalSyncRunId;
    setHistoryRefreshKey((value) => value + 1);
  }, [isEditMode, open, terminalSyncRunId]);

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
  const finishClose = useCallback(() => {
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

  const handleClose = useCallback(() => {
    if (syncRun && !isSyncRunTerminal(syncRun.status)) {
      setCloseConfirmOpen(true);
      return;
    }
    finishClose();
  }, [finishClose, syncRun]);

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
  }, [isEditMode, editDataPrefilledRef, open, setOriginalState, editableState]);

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
        fields: { name: string; type: string; isKey?: boolean }[];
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
        progressiveSyncField: tableInfo?.progressiveSyncField ?? undefined,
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
        setHistoryRefreshKey((value) => value + 1);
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
    if (!canSyncDataSource || !dataSourceId || selectedTables.length === 0 || !selectedCompanyId) return;

    setSelectedHistoryRun(null);
    const result = await manualSyncTables({
      companyId: selectedCompanyId,
      externalDbId: dataSourceId,
      tables: selectedTables,
    });
    if (result?.runId) {
      historyRefreshRunIdRef.current = result.runId;
      setHistoryRefreshKey((value) => value + 1);
    }
  }, [canSyncDataSource, dataSourceId, selectedTables, selectedCompanyId, manualSyncTables]);

  const handleRetryTable = useCallback(
    async (tableName: string) => {
      if (!canSyncDataSource || !dataSourceId || !displayedSyncRun) return;
      const { id: runId } = displayedSyncRun;
      setRetryingTable(tableName);
      try {
        const outcome = await retryTableAndReconcile(
          dataSourceId,
          displayedSyncRun,
          tableName,
          (updatedRun) =>
            setSelectedHistoryRun((current) => (current?.id === runId ? updatedRun : current)),
          {
            tableNotFound:
              modal.saveMessages?.syncRetryTableNotFound ??
              'No se encontró la tabla en la sincronización.',
            unconfirmed:
              modal.saveMessages?.syncRetryUnconfirmed ??
              'No se pudo confirmar el resultado del reintento.',
          }
        );
        if (outcome === 'failed') {
          toast.error(modal.saveMessages.syncRetryError);
        }
        historyRefreshRunIdRef.current = runId;
        setHistoryRefreshKey((value) => value + 1);
        try {
          const refreshedRun = await getSyncRun(dataSourceId, runId);
          setSelectedHistoryRun((current) => (current?.id === runId ? refreshedRun : current));
        } catch {
          toast.error(modal.saveMessages.syncHistoryError);
        }
      } catch {
        toast.error(modal.saveMessages.syncRetryUnconfirmed);
      } finally {
        setRetryingTable(null);
      }
    },
    [canSyncDataSource, dataSourceId, displayedSyncRun, modal.saveMessages]
  );

  const handleRetryAllTables = useCallback(async () => {
    if (!canSyncDataSource || !dataSourceId || !displayedSyncRun || retryingAllTables) return;
    const run = displayedSyncRun;
    const failedTables = run.tables.filter((table) => table.status === 'failed');
    if (failedTables.length < 2) return;

    setRetryingAllTables(true);
    const result = await retryFailedTablesSequentially(
      failedTables.map((table) => table.name),
      (tableName) =>
        retryTableAndReconcile(
          dataSourceId,
          run,
          tableName,
          (updatedRun) =>
            setSelectedHistoryRun((current) => (current?.id === run.id ? updatedRun : current)),
          {
            tableNotFound:
              modal.saveMessages?.syncRetryTableNotFound ??
              'No se encontró la tabla en la sincronización.',
            unconfirmed:
              modal.saveMessages?.syncRetryUnconfirmed ??
              'No se pudo confirmar el resultado del reintento.',
          }
        ),
      setRetryingTable
    );
    setRetryingTable(null);
    historyRefreshRunIdRef.current = run.id;
    setHistoryRefreshKey((value) => value + 1);

    try {
      const refreshedRun = await getSyncRun(dataSourceId, run.id);
      setSelectedHistoryRun((current) => (current?.id === run.id ? refreshedRun : current));
    } catch {
      toast.error(modal.saveMessages.syncHistoryError);
    }

    const summary = (
      modal.saveMessages?.syncRetryAllSummary ??
      'Reintento terminado: {completed} completadas y {failed} fallidas.'
    )
      .replace('{completed}', String(result.completed.length))
      .replace('{failed}', String(result.failed.length));
    if (result.stoppedAt !== undefined) {
      const stoppedSummary = modal.saveMessages.syncRetryAllStopped
        .replace('{completed}', String(result.completed.length))
        .replace('{failed}', String(result.failed.length));
      toast.error(stoppedSummary);
    } else if (result.failed.length > 0) {
      toast.error(summary);
    } else {
      toast.success(summary);
    }
    setRetryingAllTables(false);
  }, [canSyncDataSource, dataSourceId, displayedSyncRun, modal.saveMessages, retryingAllTables]);

  const handleOpenSyncDetails = useCallback(
    async (runId: string) => {
      if (!dataSourceId) return;
      setHistoryDetailRunId(runId);
      setHistoryDetailLoading(true);
      setSelectedHistoryRun(null);
      try {
        const run = await getSyncRun(dataSourceId, runId);
        const historyRun = historyPage?.items.find(
          (item) => item.kind === 'sync' && item.syncRunId === runId
        );
        if (historyRun?.kind === 'sync' && historyRun.status !== run.status) {
          setHistoryRefreshKey((value) => value + 1);
        }
        setSelectedHistoryRun(run);
        setSyncDetailsOpen(true);
      } catch {
        setSyncDetailsOpen(false);
        toast.error(modal.saveMessages.syncHistoryError);
      } finally {
        setHistoryDetailLoading(false);
        setHistoryDetailRunId(null);
      }
    },
    [dataSourceId, historyPage, modal.saveMessages]
  );

  const handleSyncDetailsOpenChange = useCallback((nextOpen: boolean) => {
    setSyncDetailsOpen(nextOpen);
    if (!nextOpen) {
      setSelectedHistoryRun(null);
      setHistoryDetailRunId(null);
      setTableRowsOpen(false);
      setSelectedTableRunId(null);
      setSelectedTableName(null);
      setSelectedTableRows(null);
      setTableRowsError(false);
    }
  }, []);

  const loadSyncTableRows = useCallback(
    async (runId: string, tableName: string, page: number) => {
      if (!dataSourceId) return;
      const requestId = tableRowsRequestRef.current + 1;
      tableRowsRequestRef.current = requestId;
      setTableRowsLoading(true);
      setTableRowsError(false);
      try {
        const rows = await getSyncTableRows(dataSourceId, runId, tableName, page, 50);
        if (tableRowsRequestRef.current === requestId) setSelectedTableRows(rows);
      } catch {
        if (tableRowsRequestRef.current === requestId) {
          setTableRowsError(true);
          setSelectedTableRows(null);
        }
      } finally {
        if (tableRowsRequestRef.current === requestId) setTableRowsLoading(false);
      }
    },
    [dataSourceId]
  );

  const handleOpenTableRows = useCallback(
    (runId: string, tableName: string) => {
      setSelectedTableRunId(runId);
      setSelectedTableName(tableName);
      setSelectedTableRows(null);
      setTableRowsOpen(true);
      void loadSyncTableRows(runId, tableName, 1);
    },
    [loadSyncTableRows]
  );

  const handleTableRowsPageChange = useCallback(
    (page: number) => {
      if (!selectedTableRunId || !selectedTableName) return;
      void loadSyncTableRows(selectedTableRunId, selectedTableName, page);
    },
    [loadSyncTableRows, selectedTableName, selectedTableRunId]
  );

  const handleTableRowsOpenChange = useCallback((nextOpen: boolean) => {
    setTableRowsOpen(nextOpen);
    if (!nextOpen) {
      setSelectedTableRunId(null);
      setSelectedTableName(null);
      setSelectedTableRows(null);
      setTableRowsError(false);
    }
  }, []);

  // Textos
  const modalTitle = isEditMode ? modal.editTitle : modal.title;
  const modalDescription = isEditMode ? modal.editDescription : modal.description;
  const savingText = modal.saveMessages?.creatingDb ?? 'Guardando...';
  const updatingText = modal.saveMessages?.updatingDb ?? 'Actualizando...';
  const manualSyncButtonText = modal.saveMessages?.manualSyncButton ?? 'Actualizar tablas';
  const manualSyncingButtonText =
    modal.saveMessages?.manualSyncingButton ?? 'Actualizando tablas...';
  const manualSyncStateLabels: Record<string, string> = {
    pending: modal.saveMessages?.syncRunStatusPending ?? 'Pendiente',
    loading: modal.saveMessages?.syncTableLoading ?? 'Cargando',
    writing: modal.saveMessages?.syncTableWriting ?? 'Guardando',
    completed: modal.saveMessages?.syncTableCompleted ?? 'Completada',
    failed: modal.saveMessages?.syncTableFailed ?? 'Fallida',
    retrying: modal.saveMessages?.syncTableRetrying ?? 'Reintentando',
  };
  const syncRunStatusLabels: Record<string, string> = {
    pending: modal.saveMessages?.syncRunStatusPending ?? 'Pendiente',
    syncing: modal.saveMessages?.syncRunStatusSyncing ?? 'Sincronizando',
    completed: modal.saveMessages?.syncRunStatusCompleted ?? 'Completada',
    partially_completed:
      modal.saveMessages?.syncRunStatusPartiallyCompleted ?? 'Completada parcialmente',
    failed: modal.saveMessages?.syncRunStatusFailed ?? 'Fallida',
  };

  // Estado combinado de guardado/actualización
  const isSaving = saveStatus === 'saving' || updateStatus === 'saving';
  const isManualSyncing =
    manualSyncStatus === ManualSyncStatusEnum.syncing ||
    (syncRun !== null && !isSyncRunTerminal(syncRun.status));
  const primaryButtonText = useMemo(() => {
    if (isSaving) {
      return isEditMode ? updatingText : savingText;
    }
    return isEditMode ? common.update : common.save;
  }, [isSaving, isEditMode, updatingText, savingText, common.update, common.save]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="general-modal-container flex min-h-[60vh] max-h-[90vh] w-[95vw] flex-col overflow-hidden sm:w-full sm:max-w-4xl"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle className="sr-only">
            {modalTitle}
          </DialogTitle>
          <SeccionTitleGroup title={modalTitle} description={modalDescription} Icon={Database} />
          {isReadOnly && (
            <p className="mt-2 rounded-md border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 p-2 text-sm text-[var(--color-warning)]">
              {isSyncLocked ? modal.readOnlyNotice : locale.pages.authorizationAdmin.denied}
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

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-1 py-1">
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
              sourceId={open && isEditMode ? dataSourceId : undefined}
              canUpdateCurrency={canUpdateDataSource}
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
            {isEditMode && (
              <StepLog
                isActive={stepActive[4] ?? true}
                sourceKey={existingDataSource?.typeOfOrigin ?? selectedProvider}
                items={historyPage?.items ?? []}
                page={historyPage?.page ?? historyPageNumber}
                totalPages={historyPage?.totalPages ?? 0}
                loading={historyLoading}
                historyError={historyError}
                previousLabel={common.previous}
                nextLabel={common.next}
                emptyLabel={modal.saveMessages?.syncHistoryEmpty ?? 'No hay sincronizaciones.'}
                selectLabel={modal.saveMessages?.syncHistorySelect ?? 'Ver detalle'}
                loadingLabel={modal.saveMessages?.syncHistoryLoading ?? 'Cargando...'}
                detailsRunId={historyDetailRunId}
                polledRun={syncRun}
                detailsOpen={syncDetailsOpen}
                detailsLoading={historyDetailLoading}
                selectedRun={displayedSyncRun ?? null}
                tableRowsOpen={tableRowsOpen}
                tableRowsLoading={tableRowsLoading}
                tableRowsError={tableRowsError}
                selectedTableName={selectedTableName}
                selectedTableRows={selectedTableRows}
                pollingError={Boolean(trackedDetailsRunId && syncRunError)}
                targetSyncRunId={initialSyncRunId}
                statusLabels={syncRunStatusLabels}
                stateLabels={manualSyncStateLabels}
                triggerLabels={modal.syncTriggers}
                rowsLabel={modal.saveMessages?.syncRows ?? 'filas escritas'}
                errorLabel={modal.saveMessages?.syncError ?? 'Error'}
                retryLabel={modal.saveMessages?.syncRetry ?? 'Reintentar'}
                retryingLabel={modal.saveMessages?.syncRetrying ?? 'Reintentando...'}
                retryAllLabel={modal.saveMessages?.syncRetryAll ?? 'Reintentar todas las fallidas'}
                retryAllProgressLabel={
                  modal.saveMessages?.syncRetryAllProgress ?? 'Reintentando todas las fallidas...'
                }
                retryingAll={retryingAllTables}
                retryingTable={retryingTable}
                canRetry={canSyncDataSource}
                onPageChange={setHistoryPageNumber}
                onOpenDetails={handleOpenSyncDetails}
                onDetailsOpenChange={handleSyncDetailsOpenChange}
                onOpenTableRows={handleOpenTableRows}
                onTableRowsOpenChange={handleTableRowsOpenChange}
                onTableRowsPageChange={handleTableRowsPageChange}
                onRetry={handleRetryTable}
                onRetryAll={handleRetryAllTables}
              />
            )}
          </div>

          {syncRunError && !trackedDetailsRunId && (
            <p className="mt-2 shrink-0 text-sm text-[var(--color-error)]" role="status">
              {modal.saveMessages?.syncPollingError ??
                'No se pudo consultar el progreso. Reintentando...'}
            </p>
          )}
        </div>
        <div className="shrink-0">
          <ModalFooter
            secondaryText={common.cancel}
            primaryText={primaryButtonText}
            onSecondary={handleClose}
            onPrimary={handleSave}
            primaryDisabled={
              !canMutateDataSource ||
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
                !canSyncDataSource ||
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
      <ConfirmModal
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        intent={ConfirmModalIntent.Action}
        title={modal.saveMessages?.closeActiveSyncTitle ?? 'La sincronización sigue activa'}
        description={
          modal.saveMessages?.closeActiveSyncDescription ??
          'La sincronización continuará en segundo plano.'
        }
        confirmText={modal.saveMessages?.closeActiveSyncConfirm ?? 'Cerrar y continuar'}
        cancelText={common.cancel}
        onConfirm={finishClose}
      />
    </Dialog>
  );
}

export default DataSourceModal;

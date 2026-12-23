'use client';

import React, { useState, useEffect, useCallback, useId, useMemo, useRef } from 'react';
import {
  RefreshCw,
  Table2,
  List,
  Download,
  Upload,
  FileSpreadsheet,
  ListPlus,
  Columns3,
  CalendarDays,
  CircleAlert,
  Info,
  X,
} from 'lucide-react';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ActionButton } from '@/components/ui/action-button';
import { Spinner } from '@/components/ui/spinner';

import { SearchInput } from '@/components/searchInput';
import { TableState } from '@/components/tableState';
import { getLocaleTexts } from '@/i18n';
import { CustomerTreeAction, CustomerTreeModal, useCustomerTreeDisplay } from '@/components/tableViewer/CustomerTreeControls';
import { buildCustomerTree } from '@/components/tableViewer/customerTree';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { updateCachedRow } from '@/store/tableViewerSlice';
import {
  formatDateDDMMYYYY,
  formatDateDDMMYYYYInTimeZone,
} from '@/utils/dateFormatting';
import { useTableViewer } from '@/hooks/useTableViewer';
import { useExcelUploadValidation } from '@/hooks/useExcelUploadValidation';
import { useColumnVisibilityPreference } from '@/hooks/useColumnVisibilityPreference';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import DataViewer from '@/components/tableViewer/DataViewer';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import TableSelector from '@/components/tableViewer/TableSelector';
import { StatItem } from '@/components/statItem';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RowDetailModal } from '@/components/appModals/RowDetailModal';
import { ColumnVisibilityModal } from '@/components/columnVisibility/ColumnVisibilityModal';
import { getVirtualParamsByTable, uploadAllParamsExcel } from '@/api/virtualParamService';
import { getSourceTableOptions, getTableInfo, resolveOriginKey } from '@/config/visibleSchema';
import { getParamAliasForSource, getTableAliasForSource } from '@/i18n/sourceAliases';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import {
  downloadAllParamsTemplate,
  recordTableRowRead,
  updateDataViewerParameterBatch,
  updateDataViewerParameterCell,
} from '@/api/tableDataService';
import { toast } from 'sonner';
import { TypeOfOriginEnum, VirtualPopulationMethodEnum } from '@ikxvxn/databi-sharedtypes';
import type { RequiredParameterStatus, TableColumn } from '@/types/tableViewer';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

// Página de visor de tablas: pagina de a 50 filas fijas contra el backend
const ITEMS_PER_PAGE = 50;

function getCurrentDateInputValue(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
}

function DataViewerPageContent({
  hasPermission,
}: {
  hasPermission: ReturnType<typeof useCompanyPermissions>['hasPermission'];
}) {
  const searchId = useId();
  const importDateId = useId();
  const incompleteOnlyId = useId();
  const missingParameterId = useId();
  const dispatch = useAppDispatch();
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const canEditDataRows = hasPermission('data_viewer', 'update');
  const canReadVirtualParameters = hasPermission('virtual_parameter', 'read');
  const canImportParameters =
    canEditDataRows && hasPermission('virtual_parameter', 'update');
  const canPopulateParameters =
    canEditDataRows && hasPermission('virtual_parameter', 'update');
  const dataSourcesState = useAppSelector((state) => state.dataSources);
  const dataSourcesDisabled =
    !selectedCompanyId ||
    dataSourcesState.loadedCompanyId !== selectedCompanyId ||
    dataSourcesState.activeRequestId !== null ||
    dataSourcesState.error !== null;
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const common = locale.common;

  const [selectedDbId, setSelectedDbId] = useState<string>('');
  const [selectedTableName, setSelectedTableName] = useState<string>('');
  const [customerDepth, setCustomerDepth] = useState<number | null>(null);
  const [customerTreeModalOpen, setCustomerTreeModalOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [importDate, setImportDate] = useState('');
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [missingRequiredParameter, setMissingRequiredParameter] = useState('');
  const importDateInputRef = useRef<HTMLInputElement>(null);
  const [lastCompleteness, setLastCompleteness] = useState<{
    scope: string;
    status: RequiredParameterStatus;
  } | null>(null);
  const [columnVisibilityModalOpen, setColumnVisibilityModalOpen] = useState(false);

  // Estado del modal de detalle de fila
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null);
  const [detailColumns, setDetailColumns] = useState<TableColumn[]>([]);
  const [populationParameterId, setPopulationParameterId] = useState('');
  const [populationRowKeys, setPopulationRowKeys] = useState<Set<string>>(new Set());
  const [populationEditingRowKey, setPopulationEditingRowKey] = useState<string | null>(null);
  const [populationBusy, setPopulationBusy] = useState(false);
  const [detailVirtualParams, setDetailVirtualParams] = useState<VirtualParam[]>([]);
  const [detailVirtualParamsLoading, setDetailVirtualParamsLoading] = useState(false);
  // Ref para cargar virtualParams solo una vez por tabla seleccionada
  const vpLoadedForRef = useRef<string>('');
  const virtualParamsCacheRef = useRef<Map<string, VirtualParam[]>>(new Map());

  // Estado para descarga/subida de plantilla de parámetros
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const { validateExcelFile } = useExcelUploadValidation();

  const selectedDb = useMemo(
    () => dataSources.find((ds) => ds.id === selectedDbId) ?? null,
    [dataSources, selectedDbId]
  );
  const isQuickBooksSource =
    String(selectedDb?.typeOfOrigin ?? '') === String(TypeOfOriginEnum.quickbooks_desktop);
  const viewerTimeZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    []
  );
  const importDateFilter = useMemo(
    () => importDate ? { date: importDate, timeZone: viewerTimeZone } : undefined,
    [importDate, viewerTimeZone]
  );

  const availableTables = useMemo(() => getSourceTableOptions(selectedDb), [selectedDb]);

  const resolvedTableName = availableTables.some((table) => table.name === selectedTableName)
    ? selectedTableName
    : availableTables[0]?.name ?? '';
  const supportsCustomerTree = isQuickBooksSource && resolvedTableName === 'Customer';
  const customerTreeActive = supportsCustomerTree && customerDepth !== null;

  // Determinar si hay selección válida
  const canLoadData =
    dataSourcesState.loadedCompanyId === selectedCompanyId &&
    Boolean(selectedDb && resolvedTableName);

  // Hook del visor. Se llama incondicionalmente (reglas de hooks), pero se le
  // pasan strings vacíos hasta tener selección real para que sus guards internos
  // (`if (!externalDbId || !tableName) return`) eviten disparar fetch/schema.
  const viewerResult = useTableViewer({
    externalDbId: canLoadData ? selectedDbId : '',
    tableName: canLoadData ? resolvedTableName : '',
    sourceKey: selectedDb?.typeOfOrigin,
    limit: ITEMS_PER_PAGE,
    importDate: importDateFilter,
    incompleteOnly,
    missingRequiredParameter: missingRequiredParameter || undefined,
    customerTree: customerTreeActive || undefined,
    incremental: true,
  });
  const applyTableSearch = viewerResult.search;
  const refreshViewerData = viewerResult.refresh;
  const goToPage = viewerResult.goToPage;
  const columnPreference = useColumnVisibilityPreference({
    viewType: 'table',
    externalDbId: selectedDbId,
    viewKey: resolvedTableName,
  });

  // Handlers
  const handleDbChange = useCallback((dbId: string) => {
    setSelectedDbId(dbId);
    setCustomerDepth(null);
    setSelectedTableName(''); // Reset tabla al cambiar BD
    setSearchInput('');
    setImportDate('');
    setIncompleteOnly(false);
    setMissingRequiredParameter('');
    setLastCompleteness(null);
    vpLoadedForRef.current = '';
    setDetailVirtualParams([]);
    setDetailVirtualParamsLoading(true);
    setPopulationParameterId('');
    setPopulationRowKeys(new Set());
  }, []);

  const handleTableChange = useCallback((tableName: string) => {
    setCustomerDepth(null);
    setSelectedTableName(tableName);
    setSearchInput('');
    setImportDate('');
    setIncompleteOnly(false);
    setMissingRequiredParameter('');
    setLastCompleteness(null);
    vpLoadedForRef.current = '';
    setDetailVirtualParams([]);
    setDetailVirtualParamsLoading(true);
    setPopulationParameterId('');
    setPopulationRowKeys(new Set());
  }, []);

  const handleSearchChange = useCallback((query: string) => {
    setSearchInput(query);
  }, []);

  const reviewIncompleteRows = useCallback(() => {
    setSearchInput('');
    applyTableSearch('');
    setImportDate('');
    setMissingRequiredParameter('');
    setIncompleteOnly(true);
    goToPage(1);
  }, [applyTableSearch, goToPage]);

  const completenessScope = JSON.stringify([selectedCompanyId, selectedDbId, resolvedTableName]);
  const currentCompleteness = isQuickBooksSource && !viewerResult.loading && !viewerResult.error
    ? viewerResult.requiredParameterStatus
    : undefined;
  const requiredParameterStatus = currentCompleteness ??
    (lastCompleteness?.scope === completenessScope ? lastCompleteness.status : undefined);
  const requiredParameterNames = requiredParameterStatus?.requiredParameterNames ?? [];
  const incompleteRowCount = requiredParameterStatus?.incompleteRowCount ?? 0;
  const showingAllIncompleteRows =
    incompleteOnly && !importDate && !searchInput && !viewerResult.searchQuery && !missingRequiredParameter;
  const tableDisplayName = getTableAliasForSource(
    selectedDb?.typeOfOrigin,
    resolvedTableName,
    selectedTableName || resolvedTableName
  );

  useEffect(() => {
    if (!currentCompleteness) return;
    if (
      missingRequiredParameter &&
      !currentCompleteness.requiredParameterNames.includes(missingRequiredParameter)
    ) {
      setMissingRequiredParameter('');
      goToPage(1);
    }
    if (incompleteOnly && currentCompleteness.requiredParameterNames.length === 0) {
      setIncompleteOnly(false);
      goToPage(1);
    }
  }, [currentCompleteness, goToPage, incompleteOnly, missingRequiredParameter]);

  useEffect(() => {
    if (currentCompleteness) {
      setLastCompleteness({ scope: completenessScope, status: currentCompleteness });
    }
  }, [completenessScope, currentCompleteness]);

  const openImportDatePicker = useCallback(() => {
    const input = importDateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    } else {
      input.focus();
      input.click();
    }
  }, []);

  useEffect(() => {
    if (dataSourcesDisabled) return;
    if (!dataSources.some((source) => source.id === selectedDbId)) {
      handleDbChange(dataSources[0]?.id ?? '');
    }
  }, [dataSources, dataSourcesDisabled, handleDbChange, selectedDbId]);

  useEffect(() => {
    if (dataSourcesDisabled || !selectedDb) return;
    if (selectedTableName !== resolvedTableName) {
      if (!selectedTableName) setSelectedTableName(resolvedTableName);
      else handleTableChange(resolvedTableName);
    }
  }, [dataSourcesDisabled, handleTableChange, resolvedTableName, selectedDb, selectedTableName]);

  // Cargar VirtualParams UNA vez por tabla (no por fila), apenas se selecciona la tabla,
  // para que ya estén listos cuando el usuario abra el primer detalle de fila.
  useEffect(() => {
    if (!selectedDbId || !resolvedTableName) {
      setDetailVirtualParamsLoading(false);
      return;
    }

    const cacheKey = `${selectedDbId}:${resolvedTableName}`;
    if (vpLoadedForRef.current === cacheKey) return;
    vpLoadedForRef.current = cacheKey;

    const cachedParams = virtualParamsCacheRef.current.get(cacheKey);
    if (cachedParams) {
      setDetailVirtualParams(cachedParams);
      setDetailVirtualParamsLoading(false);
      return;
    }

    setDetailVirtualParamsLoading(true);
    let cancelled = false;
    getVirtualParamsByTable(selectedDbId, resolvedTableName)
      .then((vps) => {
        virtualParamsCacheRef.current.set(cacheKey, vps);
        if (!cancelled) {
          setDetailVirtualParams(vps);
          setDetailVirtualParamsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetailVirtualParams([]);
          setDetailVirtualParamsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedTableName, selectedDbId]);

  const populationParameters = useMemo(
    () =>
      detailVirtualParams
        .filter(param =>
          canPopulateParameters &&
          param.id &&
          param.populationMethod !==
            VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule]
        )
        .map(param => ({
          id: String(param.id),
          name: param.name,
          label: getParamAliasForSource(
            selectedDb?.typeOfOrigin,
            resolvedTableName,
            param.name,
            param.name
          ),
          parameterType: String(param.parameterType),
          categories: param.categories,
          discreteCount: param.discreteCount,
        })),
    [canPopulateParameters, detailVirtualParams, resolvedTableName, selectedDb?.typeOfOrigin]
  );
  const populationParameter = populationParameters.find(
    parameter => parameter.id === populationParameterId
  );

  useEffect(() => {
    if (
      populationParameterId &&
      !populationParameters.some(parameter => parameter.id === populationParameterId)
    ) {
      setPopulationParameterId('');
    }
  }, [populationParameterId, populationParameters]);

  // Handler de detalle de fila: todos los campos del row (virtualParams ya están cargados por tabla).
  const handleRowDetail = useCallback(
    (row: Record<string, unknown>) => {
      const rowKey = viewerResult.keyField ? row[viewerResult.keyField] : undefined;
      if (selectedDbId && resolvedTableName && rowKey !== undefined && rowKey !== null) {
        void recordTableRowRead(selectedDbId, resolvedTableName, String(rowKey))
          .catch(() => toast.error(pageTexts.rowReadTrackingError));
      }
      setDetailRow(row);
      setDetailModalOpen(true);

      // Derivar columnas desde el índice estático (todos los campos del schema de la tabla)
      const origin = (selectedDb?.typeOfOrigin ?? -1) as TypeOfOriginEnum;
      const tableInfo = getTableInfo(origin, resolvedTableName);
      const physicalCols: TableColumn[] = tableInfo
        ? Array.from(tableInfo.fieldsByName.values()).map((f) => ({
            key: f.name,
            label: f.displayName,
            type: f.type,
          }))
        : [];
      const calculatedCols = viewerResult.columns.filter(
        (col) =>
          col.populationMethod ===
          VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule]
      );
      const allCols: TableColumn[] = tableInfo
        ? [...physicalCols, ...calculatedCols]
        : viewerResult.columns.length > 0
          ? viewerResult.columns
          : Object.keys(row)
              .filter((k) => k !== '_id')
              .map((k) => ({ key: k, label: k, type: 'string' }));
      setDetailColumns(allCols);
    },
    [
      pageTexts.rowReadTrackingError,
      selectedDb,
      selectedDbId,
      resolvedTableName,
      viewerResult.columns,
      viewerResult.keyField,
    ]
  );

  // Clave única de la fila en detalle (según campo isKey del schema de la tabla)
  const detailRowKey = useMemo(() => {
    if (!detailRow || !viewerResult.keyField) return null;
    const value = detailRow[viewerResult.keyField];
    return value !== null && value !== undefined ? String(value) : null;
  }, [detailRow, viewerResult.keyField]);

  useEffect(() => {
    const keyField = viewerResult.keyField;
    if (!detailRowKey || !keyField) return;
    const refreshedRow = viewerResult.data.find(
      row => String(row[keyField]) === detailRowKey
    );
    if (!refreshedRow) return;
    const missingNames = Array.isArray(refreshedRow.missingRequiredParameters)
      ? refreshedRow.missingRequiredParameters.filter(
          (name): name is string => typeof name === 'string'
        )
      : [];
    setDetailRow(current => {
      if (!current) return current;
      const currentNames = Array.isArray(current.missingRequiredParameters)
        ? current.missingRequiredParameters.filter(
            (name): name is string => typeof name === 'string'
          )
        : [];
      if (
        currentNames.length === missingNames.length &&
        currentNames.every((name, index) => name === missingNames[index])
      ) {
        return current;
      }
      return { ...current, missingRequiredParameters: missingNames };
    });
  }, [detailRowKey, viewerResult.data, viewerResult.keyField]);

  // El schema (y por lo tanto el campo isKey) aún no ha llegado del backend
  const rowKeyLoading = canLoadData && viewerResult.columns.length === 0;

  // Al guardar parámetros editados: refleja el cambio en la fila abierta (los VirtualParams
  // viven anidados bajo `row.virtualParams`) e invalida solo las filas cacheadas (no el
  // schema, para no perder el keyField/columnas).
  const handleParamsSaved = useCallback(
    (updatedValues: Record<string, unknown>) => {
      setDetailRow((prev) =>
        prev
          ? {
              ...prev,
              virtualParams: {
                ...(prev.virtualParams as Record<string, unknown> | undefined),
                ...updatedValues,
              },
            }
          : prev
      );
      if (detailRowKey && viewerResult.keyField) {
        dispatch(
          updateCachedRow({
            dbId: selectedDbId,
            tableName: resolvedTableName,
            keyField: viewerResult.keyField,
            rowKey: detailRowKey,
            values: updatedValues,
          })
        );
      }
      refreshViewerData();
    },
    [
      detailRowKey,
      dispatch,
      refreshViewerData,
      selectedDbId,
      resolvedTableName,
      viewerResult.keyField,
    ]
  );

  // Debounce búsqueda
  useEffect(() => {
    if (!canLoadData) return;

    const timer = setTimeout(() => {
      applyTableSearch(searchInput);
    }, 500);

    return () => clearTimeout(timer);
  }, [applyTableSearch, searchInput, canLoadData]);

  // Determina si la tabla seleccionada tiene parámetros por defecto
  const tableHasDefaultParams = useMemo(() => {
    if (!selectedDb || !selectedTableName) return false;
    const origin = resolveOriginKey(selectedDb.typeOfOrigin);
    if (origin === undefined) return false;
    const tables = defaultTablesByExternalDb[origin] ?? [];
    const tableConfig = tables.find((t) => t.table === selectedTableName);
    return (tableConfig?.defaultParams?.length ?? 0) > 0;
  }, [selectedDb, selectedTableName]);

  const handleDownloadTemplate = useCallback(async () => {
    if (!canReadVirtualParameters || !selectedDbId || !selectedTableName) return;
    setIsDownloadingTemplate(true);
    try {
      await downloadAllParamsTemplate(selectedDbId, selectedTableName);
    } catch {
      toast.error(pageTexts.downloadError);
    } finally {
      setIsDownloadingTemplate(false);
    }
  }, [
    canReadVirtualParameters,
    selectedDbId,
    selectedTableName,
    pageTexts.downloadError,
  ]);

  const handleUploadExcel = useCallback(
    async (file: File) => {
      if (!canImportParameters || !validateExcelFile(file)) return;
      const buffer = await file.arrayBuffer();
      setIsUploadingExcel(true);
      try {
        const result = await uploadAllParamsExcel(selectedDbId, selectedTableName, buffer);
        if (result.errors && result.errors.length > 0) {
          toast.warning(
            pageTexts.uploadPartialError.replace(
              '{params}',
              result.errors.map((e) => e.paramName).join(', ')
            )
          );
        } else {
          toast.success(pageTexts.uploadSuccess);
        }
        refreshViewerData();
      } catch {
        toast.error(pageTexts.uploadError);
      } finally {
        setIsUploadingExcel(false);
      }
    },
    [
      canImportParameters,
      selectedDbId,
      selectedTableName,
      validateExcelFile,
      refreshViewerData,
      pageTexts,
    ]
  );

  // Labels para selector
  const selectorLabels = useMemo(
    () => ({
      selectDb: pageTexts.selectDb,
      selectTable: pageTexts.selectTable,
      dbPlaceholder: pageTexts.dbPlaceholder,
      tablePlaceholder: pageTexts.tablePlaceholder,
      notSyncedTooltip: pageTexts.notSyncedTooltip,
      dbOrdinal: 1,
      tableOrdinal: 2,
    }),
    [pageTexts]
  );

  // Columnas visibles para el DataTable: solo las marcadas con visible === true en defaultTablesByExternalDb.
  // Si ninguna columna está marcada, mostramos todas para no dejar la tabla vacía.
  const defaultVisibleColumns = useMemo(() => {
    let columns = viewerResult.columns;
    if (selectedDb && selectedTableName) {
      const origin = selectedDb.typeOfOrigin as TypeOfOriginEnum;
      const tableInfo = getTableInfo(origin, selectedTableName);
      if (tableInfo) {
        const hasVisiblePhysicalField = viewerResult.columns.some(
          (col) =>
            col.populationMethod !==
              VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule] &&
            tableInfo.fieldsByName.get(col.key)?.visible === true
        );
        if (hasVisiblePhysicalField) {
          const curated = viewerResult.columns.filter(
            (col) =>
              col.key === 'customerHierarchy' ||
              col.populationMethod ===
                VirtualPopulationMethodEnum[VirtualPopulationMethodEnum.logical_rule] ||
              tableInfo.fieldsByName.get(col.key)?.visible === true
          );
          columns = curated.length > 0 ? curated : viewerResult.columns;
        }
      }
    }

    if (!isQuickBooksSource) return columns;
    return [
      ...columns.filter((column) => column.key !== 'importedAt'),
      {
        key: 'importedAt',
        label: pageTexts.importDate,
        type: 'date',
        render: (value: unknown) =>
          formatDateDDMMYYYYInTimeZone(
            value,
            viewerTimeZone,
            pageTexts.importDateUnknown
          ),
      },
    ];
  }, [
    viewerResult.columns,
    selectedDb,
    selectedTableName,
    isQuickBooksSource,
    viewerTimeZone,
    pageTexts.importDate,
    pageTexts.importDateUnknown,
  ]);

  const visibleColumns = useMemo(() => {
    const hiddenKeys = new Set(columnPreference.hiddenColumnKeys ?? []);
    const configuredColumns = defaultVisibleColumns.filter(column => !hiddenKeys.has(column.key));
    return configuredColumns.length > 0 ? configuredColumns : defaultVisibleColumns.slice(0, 1);
  }, [columnPreference.hiddenColumnKeys, defaultVisibleColumns]);

  const populationColumns = useMemo(() => {
    if (!populationParameter) return visibleColumns;
    if (visibleColumns.some(column => column.key === populationParameter.name)) {
      return visibleColumns;
    }
    return [
      ...visibleColumns,
      {
        key: populationParameter.name,
        label: populationParameter.label ?? populationParameter.name,
        type: populationParameter.parameterType,
      },
    ];
  }, [populationParameter, visibleColumns]);

  const handlePopulationCellCommit = useCallback(
    async (rowKey: string, value: unknown) => {
      if (
        !selectedDbId ||
        !resolvedTableName ||
        !populationParameter ||
        !viewerResult.keyField
      ) {
        return;
      }
      setPopulationEditingRowKey(rowKey);
      try {
        const result = await updateDataViewerParameterCell(
          selectedDbId,
          resolvedTableName,
          rowKey,
          populationParameter.id,
          value
        );
        dispatch(
          updateCachedRow({
            dbId: selectedDbId,
            tableName: resolvedTableName,
            keyField: viewerResult.keyField,
            rowKey,
            values: { [populationParameter.name]: result.value },
          })
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : pageTexts.errors.loadError);
      } finally {
        setPopulationEditingRowKey(null);
      }
    },
    [
      dispatch,
      pageTexts.errors.loadError,
      populationParameter,
      resolvedTableName,
      selectedDbId,
      viewerResult.keyField,
    ]
  );

  const handlePopulationApplyValue = useCallback(
    async (value: unknown) => {
      if (
        !selectedDbId ||
        !resolvedTableName ||
        !populationParameter ||
        !viewerResult.keyField ||
        populationRowKeys.size === 0
      ) {
        return;
      }
      setPopulationBusy(true);
      try {
        await updateDataViewerParameterBatch(
          selectedDbId,
          resolvedTableName,
          populationParameter.id,
          [...populationRowKeys],
          value
        );
        populationRowKeys.forEach(rowKey => {
          dispatch(
            updateCachedRow({
              dbId: selectedDbId,
              tableName: resolvedTableName,
              keyField: viewerResult.keyField!,
              rowKey,
              values: { [populationParameter.name]: value },
            })
          );
        });
        setPopulationRowKeys(new Set());
      } catch (error) {
        toast.error(error instanceof Error ? error.message : pageTexts.errors.loadError);
      } finally {
        setPopulationBusy(false);
      }
    },
    [
      dispatch,
      pageTexts.errors.loadError,
      populationParameter,
      populationRowKeys,
      resolvedTableName,
      selectedDbId,
      viewerResult.keyField,
    ]
  );

  const columnOptions = useMemo(
    () => defaultVisibleColumns.map(column => ({ value: column.key, label: column.label })),
    [defaultVisibleColumns]
  );
  const viewerTree = useMemo(
    () => buildCustomerTree(customerTreeActive ? viewerResult.data : [], false),
    [customerTreeActive, viewerResult.data],
  );
  const viewerTreeDepth = viewerResult.customerTreeMaxDepth ?? viewerTree.maxDepth;
  const viewerTreeDisplay = useCustomerTreeDisplay(
    viewerTree.roots, populationColumns, customerTreeActive, Math.min(customerDepth ?? 0, viewerTreeDepth),
    JSON.stringify([selectedDbId, viewerResult.searchQuery, importDate, incompleteOnly, missingRequiredParameter, customerTreeActive]),
  );

  const selectedColumnKeys = useMemo(() => {
    const hiddenKeys = new Set(columnPreference.hiddenColumnKeys ?? []);
    const selected = columnOptions
      .filter(option => !hiddenKeys.has(option.value))
      .map(option => option.value);
    return selected.length > 0 ? selected : columnOptions.slice(0, 1).map(option => option.value);
  }, [columnOptions, columnPreference.hiddenColumnKeys]);

  const handleColumnVisibilityApply = useCallback(
    (selectedKeys: string[]) => {
      const selectedKeySet = new Set(selectedKeys);
      columnPreference.save(
        defaultVisibleColumns
          .map(column => column.key)
          .filter(columnKey => !selectedKeySet.has(columnKey))
      );
    },
    [columnPreference, defaultVisibleColumns]
  );

  const handleColumnVisibilityReset = useCallback(() => {
    void columnPreference.reset().catch(() => undefined);
  }, [columnPreference]);

  const columnLayoutKey = useMemo(
    () => JSON.stringify([selectedDbId, resolvedTableName]),
    [selectedDbId, resolvedTableName]
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup
        title={pageTexts.title}
        description={pageTexts.description}
        Icon={List}
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ActionButton responsive variant="primary" icon={<ListPlus />} aria-label={common.moreActions}>
                {common.moreActions}
              </ActionButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{common.viewerMenu}</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={!columnOptions.length || columnPreference.loading}
                onSelect={() => setColumnVisibilityModalOpen(true)}
              >
                <Columns3 className="size-4 stroke-[1.5]" />
                {common.columnVisibility.title}
              </DropdownMenuItem>
              <ColumnSizingMenu
                labels={common}
                disabled={!visibleColumns.length}
                showLabel={false}
                showActionColumnControl
              />
              {canLoadData && supportsCustomerTree && (
                <CustomerTreeAction loading={viewerResult.loading} onSelect={() => setCustomerTreeModalOpen(true)} />
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
        {canLoadData && (viewerResult.totalItems > 0 || viewerResult.lastSync) && (
          <div className="absolute right-4 top-4 z-10 flex flex-row gap-6">
            {viewerResult.totalItems > 0 && (
              <StatItem icon={Table2} iconTooltip="Número de elementos">
                {viewerResult.totalItems}
              </StatItem>
            )}

            {viewerResult.lastSync && (
              <StatItem
                icon={RefreshCw}
                iconTooltip={pageTexts.lastSyncTooltip}
                dateTime={String(viewerResult.lastSync)}
              >
                {formatDateDDMMYYYY(viewerResult.lastSync)}
              </StatItem>
            )}
          </div>
        )}

        <TableSelector
          dataSources={dataSources}
          selectedDbId={selectedDbId}
          selectedTableName={resolvedTableName}
          onDbChange={handleDbChange}
          onTableChange={handleTableChange}
          labels={selectorLabels}
          disabled={dataSourcesDisabled}
        />

        {canLoadData && (
          <div>
            <SubseccionTitleGroup title={pageTexts.selectFilters} ordinal={3} />
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              {isQuickBooksSource && (
                <div className="w-fit max-w-full space-y-1">
                  <div className="flex h-5 items-center gap-1">
                    <Label htmlFor={importDateId}>{pageTexts.importDate}</Label>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          id={importDateId}
                          type="button"
                          className="inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={pageTexts.importDateDescription}
                        >
                          <Info className="size-3.5" aria-hidden="true" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        <p>{pageTexts.importDateDescription}</p>
                        <p>{pageTexts.importDateTimeZone.replace('{timeZone}', viewerTimeZone)}</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="flex max-w-full items-center gap-2">
                    <button
                      type="button"
                      onClick={openImportDatePicker}
                      aria-label={`${pageTexts.importDate}: ${
                        importDate
                          ? formatDateDDMMYYYY(importDate)
                          : pageTexts.importDatePlaceholder
                      }`}
                      className="inline-flex h-10 w-48 max-w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm hover:bg-accent"
                    >
                      <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className={importDate ? '' : 'text-muted-foreground'}>
                        {importDate
                          ? formatDateDDMMYYYY(importDate)
                          : pageTexts.importDatePlaceholder}
                      </span>
                    </button>
                    <input
                      ref={importDateInputRef}
                      id={`${importDateId}-native`}
                      type="date"
                      max={getCurrentDateInputValue()}
                      value={importDate}
                      onChange={(event) => {
                        const selectedDate = event.target.value;
                        if (selectedDate > getCurrentDateInputValue()) return;
                        setImportDate(selectedDate);
                        viewerResult.goToPage(1);
                      }}
                      aria-hidden="true"
                      tabIndex={-1}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={!importDate}
                      title={pageTexts.clearImportDate}
                      aria-label={pageTexts.clearImportDate}
                      onClick={() => {
                        setImportDate('');
                        viewerResult.goToPage(1);
                      }}
                      className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
              {isQuickBooksSource && requiredParameterNames.length > 0 ? (
                <div className="flex max-w-full flex-wrap items-end gap-4">
                  <div className="grid w-fit max-w-full grid-cols-1 gap-1">
                    <div className="flex h-5 items-center gap-1">
                      <Label htmlFor={missingParameterId} className="block min-w-0 truncate">
                        {pageTexts.missingRequiredParameter}
                      </Label>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={pageTexts.requiredParameterFilterHelpLabel}
                            className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Info className="size-3.5" aria-hidden="true" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-xs">
                          {pageTexts.requiredParameterFilterHelp}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                    <select
                      id={missingParameterId}
                      value={missingRequiredParameter}
                      onChange={event => {
                        setMissingRequiredParameter(event.target.value);
                        viewerResult.goToPage(1);
                      }}
                      className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="">{pageTexts.allRequiredParameters}</option>
                      {requiredParameterNames.map(name => (
                        <option key={name} value={name}>
                          {getParamAliasForSource(
                            selectedDb?.typeOfOrigin,
                            resolvedTableName,
                            name,
                            name
                          )}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label
                    htmlFor={incompleteOnlyId}
                    className="flex min-h-10 items-center gap-2 text-sm"
                  >
                    <input
                      id={incompleteOnlyId}
                      type="checkbox"
                      autoComplete="off"
                      checked={incompleteOnly}
                      onChange={event => {
                        setIncompleteOnly(event.target.checked);
                        viewerResult.goToPage(1);
                      }}
                      className="size-4 shrink-0 accent-primary"
                    />
                    {pageTexts.incompleteOnly}
                  </label>
                </div>
              ) : null}
              <div className="flex w-full flex-wrap items-end gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <Label htmlFor={searchId}>{common.search}</Label>
                  <SearchInput
                    id={searchId}
                    value={searchInput}
                    onChange={handleSearchChange}
                    placeholder={pageTexts.searchPlaceholder}
                    ariaLabel={common.search}
                    clearAriaLabel={common.ariaLabels.clearSearch}
                  />
                </div>
                {canLoadData && tableHasDefaultParams && canReadVirtualParameters && (
                  <>
                    {canImportParameters ? (
                      <input
                        ref={excelInputRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadExcel(file);
                          e.target.value = '';
                        }}
                      />
                    ) : null}
                    <Tooltip>
                      <DropdownMenu>
                        <TooltipTrigger asChild>
                          <DropdownMenuTrigger asChild>
                            <ActionButton
                              type="button"
                              disabled={isDownloadingTemplate || isUploadingExcel}
                              aria-label="Poblar tabla"
                              variant="outline"
                              icon={<FileSpreadsheet />}
                            />
                          </DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="top">Poblar tabla</TooltipContent>
                        <DropdownMenuContent align="end">
                          {canImportParameters ? (
                            <DropdownMenuItem
                              disabled={isUploadingExcel || isDownloadingTemplate}
                              onSelect={() => excelInputRef.current?.click()}
                            >
                              <Upload />
                              Subir plantilla con datos
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuItem
                            disabled={isDownloadingTemplate || isUploadingExcel}
                            onSelect={() => void handleDownloadTemplate()}
                          >
                            <Download />
                            Descargar plantilla Guía
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </Tooltip>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {canLoadData && isQuickBooksSource && incompleteRowCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-50/50 px-3 py-2 dark:bg-amber-950/20">
            <div className="flex min-w-0 items-center gap-2 text-sm" role="status">
              <CircleAlert className="size-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              <p>{pageTexts.incompleteRowsNotice(incompleteRowCount, tableDisplayName)}</p>
            </div>
            <ActionButton
              type="button"
              variant="outline"
              disabled={showingAllIncompleteRows}
              onClick={reviewIncompleteRows}
            >
              {pageTexts.reviewIncompleteRows}
            </ActionButton>
          </div>
        ) : null}

        {canLoadData ? (
          <DataViewer
            columns={viewerTreeDisplay?.columns ?? populationColumns}
            data={viewerTreeDisplay?.rows ?? viewerResult.data}
            pageSize={ITEMS_PER_PAGE}
            totalItems={viewerResult.totalItems}
            loading={viewerResult.loading}
            emptyText={pageTexts.noData}
            loadingText={pageTexts.loadingText}
            errorText={
              viewerResult.error
                ? `${pageTexts.errors.loadError}: ${viewerResult.error}`
                : undefined
            }
            boolLabels={{ true: pageTexts.boolTrue, false: pageTexts.boolFalse }}
            layoutKey={columnLayoutKey}
            onRowDetail={handleRowDetail}
            isRowDetailAvailable={customerTreeActive ? row => !row.customerTreeHeading : undefined}
            rowDetailTooltip={pageTexts.rowDetailTooltip}
            incremental
            onLoadMore={viewerResult.nextPage}
            population={
              canPopulateParameters && viewerResult.keyField && populationParameters.length > 0
                ? {
                    parameters: populationParameters,
                    loading: detailVirtualParamsLoading,
                    selectedParameterId: populationParameterId,
                    onParameterChange: parameterId => {
                      setPopulationParameterId(parameterId);
                      setPopulationRowKeys(new Set());
                    },
                    rowKeyField: viewerResult.keyField,
                    selectedRowKeys: populationRowKeys,
                    onRowSelectionChange: (rowKey, selected) => {
                      setPopulationRowKeys(current => {
                        const next = new Set(current);
                        if (selected) next.add(rowKey);
                        else next.delete(rowKey);
                        return next;
                      });
                    },
                    onSelectAllRows: selected => {
                      const pageRows = (viewerTreeDisplay?.rows ?? viewerResult.data)
                        .filter(row => row.rowType !== 'summary')
                        .map(row => (row as Record<string, unknown>)[viewerResult.keyField!])
                        .filter(value => value !== null && value !== undefined)
                        .map(String);
                      setPopulationRowKeys(current => {
                        const next = new Set(current);
                        pageRows.forEach(rowKey => {
                          if (selected) next.add(rowKey);
                          else next.delete(rowKey);
                        });
                        return next;
                      });
                    },
                    onCellCommit: handlePopulationCellCommit,
                    onApplyValue: handlePopulationApplyValue,
                    busy: populationBusy,
                    editingRowKey: populationEditingRowKey,
                    labels: {
                      parameter: pageTexts.population.parameter,
                      parameterPlaceholder: pageTexts.population.parameterPlaceholder,
                      applyValue: pageTexts.population.applyValue,
                      applying: pageTexts.population.applying,
                      loading: pageTexts.population.loading,
                      selected: pageTexts.population.selected,
                      valuePlaceholder: pageTexts.population.valuePlaceholder,
                    },
                  }
                : undefined
            }
            pagination={{
              currentPage: viewerResult.page,
              totalPages: viewerResult.totalPages,
              onPageChange: viewerResult.goToPage,
              ariaLabel: pageTexts.pagination.ariaLabel,
              previousText: common.previous,
              nextText: common.next,
              goToPageText: common.ariaLabels.goToPage,
            }}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center border rounded-lg min-h-[400px]">
            <TableState icon={<List />} text={pageTexts.noSelection} />
          </div>
        )}
      </Card>

      <CustomerTreeModal
        open={customerTreeModalOpen && supportsCustomerTree}
        onOpenChange={setCustomerTreeModalOpen}
        depth={customerDepth}
        maxDepth={viewerTreeDepth}
        onApply={depth => {
          if ((depth === null) !== (customerDepth === null)) goToPage(1);
          setCustomerDepth(depth);
        }}
      />
      <ColumnVisibilityModal
        open={columnVisibilityModalOpen}
        onOpenChange={setColumnVisibilityModalOpen}
        options={columnOptions}
        selectedValues={selectedColumnKeys}
        onApply={handleColumnVisibilityApply}
        onReset={handleColumnVisibilityReset}
        labels={common.columnVisibility}
        loading={columnPreference.loading}
      />

      {/* Modal de detalle de fila */}
      {detailRow && (
        <RowDetailModal
          open={detailModalOpen}
          onOpenChange={setDetailModalOpen}
          row={detailRow}
          columns={detailColumns}
          virtualParams={detailVirtualParams}
          externalDbId={selectedDbId}
          tableName={resolvedTableName}
          sourceKey={selectedDb?.typeOfOrigin}
          rowKey={detailRowKey}
          rowKeyLoading={rowKeyLoading}
          displayTimeZone={viewerTimeZone}
          canEditRows={canEditDataRows}
          onSaved={handleParamsSaved}
        />
      )}
    </div>
  );
}

export default function DataViewerPage() {
  const { companyId, userId, status, hasPermission } = useCompanyPermissions();
  const { pages } = getLocaleTexts();

  if (!userId || status !== 'ready' || !hasPermission('data_viewer', 'read')) {
    const loading = !userId || status === 'loading';
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup
          title={pages.dataViewer.title}
          description={pages.dataViewer.description}
          Icon={List}
        />
        <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
          <TableSelector
            dataSources={[]}
            selectedDbId=""
            selectedTableName=""
            onDbChange={() => {}}
            onTableChange={() => {}}
            labels={{
              selectDb: pages.dataViewer.selectDb,
              selectTable: pages.dataViewer.selectTable,
              dbPlaceholder: pages.dataViewer.dbPlaceholder,
              tablePlaceholder: pages.dataViewer.tablePlaceholder,
              notSyncedTooltip: pages.dataViewer.notSyncedTooltip,
              dbOrdinal: 1,
              tableOrdinal: 2,
            }}
            disabled
          />
          <div
            className="flex min-h-[400px] flex-1 items-center justify-center rounded-lg border"
            aria-busy={loading}
          >
            {loading ? (
              <div role="status">
                <TableState icon={<Spinner />} text={pages.dataViewer.loadingText} />
              </div>
            ) : status === 'error' ? (
              <p role="alert" className="p-4 text-center text-sm text-destructive">
                {pages.authorizationAdmin.loadError}
              </p>
            ) : null}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <DataViewerProvider key={companyId}>
      <DataViewerPageContent hasPermission={hasPermission} />
    </DataViewerProvider>
  );
}

'use client';

import React, { useState, useEffect, useCallback, useId, useMemo, useRef } from 'react';
import {
  RefreshCw,
  ListChecks,
  List,
  Download,
  Upload,
  FileSpreadsheet,
  ListPlus,
  Columns3,
  SquarePen,
  CircleAlert,
  Info,
} from 'lucide-react';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { Skeleton, SkeletonTransition } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ActionButton } from '@/components/ui/action-button';
import { Spinner } from '@/components/ui/spinner';
import { ReportControls } from '@/components/reports/ReportControls';

import { SearchInput } from '@/components/searchInput';
import { DataPagination } from '@/components/dataPagination';
import { TableState } from '@/components/tableState';
import { getLocaleTexts } from '@/i18n';
import { CustomerTreeSubmenu, useCustomerTreeDisplay } from '@/components/tableViewer/CustomerTreeControls';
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
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { RowDetailModal } from '@/components/appModals/RowDetailModal';
import { ColumnPopulationModal } from '@/components/tableViewer/ColumnPopulationModal';
import { ColumnVisibilityModal } from '@/components/columnVisibility/ColumnVisibilityModal';
import { getVirtualParamsByTable, uploadAllParamsExcel } from '@/api/virtualParamService';
import { getSourceTableOptions, getTableInfo, resolveOriginKey } from '@/config/visibleSchema';
import { getParamAliasForSource, getTableAliasForSource } from '@/i18n/sourceAliases';
import { defaultTablesByExternalDb } from '@ikxvxn/databi-sharedtypes';
import {
  downloadAllParamsTemplate,
  recordTableRowRead,
} from '@/api/tableDataService';
import { toast } from 'sonner';
import { TypeOfOriginEnum, VirtualPopulationMethodEnum } from '@ikxvxn/databi-sharedtypes';
import type { RequiredParameterStatus, TableColumn } from '@/types/tableViewer';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

// Página de visor de tablas: pagina de a 50 filas fijas contra el backend
const ITEMS_PER_PAGE = 50;
const SHOW_VIEWER_FILTERS = false;
const EMPTY_VISIBLE_COLUMNS: TableColumn[] = [];

function getCurrentDateInputValue(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
}

function ViewerStatsSkeleton() {
  return (
    <>
      <StatItem inline icon={ListChecks}>
        <Skeleton className="my-0.5 h-3 w-9" aria-hidden="true" />
      </StatItem>
      <StatItem inline icon={RefreshCw}>
        <Skeleton className="my-0.5 h-3 w-16" aria-hidden="true" />
      </StatItem>
    </>
  );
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
    dataSourcesState.loading ||
    dataSourcesState.error !== null;
  const locale = getLocaleTexts();
  const pageTexts = locale.pages.dataViewer;
  const common = locale.common;

  const [selectedDbId, setSelectedDbId] = useState<string>('');
  const [selectedTableName, setSelectedTableName] = useState<string>('');
  const [customerDepth, setCustomerDepth] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [importDate, setImportDate] = useState('');
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [missingRequiredParameter, setMissingRequiredParameter] = useState('');
  const [lastCompleteness, setLastCompleteness] = useState<{
    scope: string;
    status: RequiredParameterStatus;
  } | null>(null);
  const [columnVisibilityModalOpen, setColumnVisibilityModalOpen] = useState(false);
  const [columnPopulationModalOpen, setColumnPopulationModalOpen] = useState(false);

  // Estado del modal de detalle de fila
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<Record<string, unknown> | null>(null);
  const [detailColumns, setDetailColumns] = useState<TableColumn[]>([]);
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

  // Determinar si hay selección válida o autoselección en curso
  const canLoadData =
    dataSourcesState.loadedCompanyId === selectedCompanyId &&
    Boolean(selectedDb && resolvedTableName);
  const autoSelecting =
    !dataSourcesDisabled &&
    ((dataSources.length > 0 && !selectedDb) ||
      (Boolean(selectedDb) && availableTables.length > 0 && !resolvedTableName));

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
  });
  const columnPreference = useColumnVisibilityPreference({
    viewType: 'table',
    externalDbId: selectedDbId,
    viewKey: resolvedTableName,
  });
  const columnPreferencesPending =
    Boolean(selectedDbId && resolvedTableName) &&
    (columnPreference.loading || columnPreference.hiddenColumnKeys === null);
  const effectiveLoading =
    (!dataSourcesState.error && dataSourcesDisabled) ||
    autoSelecting ||
    viewerResult.loading ||
    columnPreferencesPending;
  const applyTableSearch = viewerResult.search;
  const refreshViewerData = viewerResult.refresh;
  const goToPage = viewerResult.goToPage;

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

  const missingParameterSelectValue = missingRequiredParameter || '__all__';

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
    if (!canLoadData || searchInput === viewerResult.searchQuery) return;

    const timer = setTimeout(() => {
      applyTableSearch(searchInput);
    }, 500);

    return () => clearTimeout(timer);
  }, [applyTableSearch, searchInput, canLoadData, viewerResult.searchQuery]);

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
    viewerTree.roots, visibleColumns, customerTreeActive, Math.min(customerDepth ?? 0, viewerTreeDepth),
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
          <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ActionButton responsive variant="primary" icon={<ListPlus />} aria-label={common.moreActions}>
                {common.moreActions}
              </ActionButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{common.viewerMenu}</DropdownMenuLabel>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2">
                  <Columns3 className="size-4 stroke-[1.5]" />
                  {locale.pages.clientReports.viewerColumnsRows}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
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
                    <CustomerTreeSubmenu
                      depth={customerDepth}
                      maxDepth={viewerTreeDepth}
                      loading={viewerResult.loading}
                      onSelect={(depth) => {
                        if ((depth === null) !== (customerDepth === null)) goToPage(1);
                        setCustomerDepth(depth);
                      }}
                    />
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {canLoadData && ((tableHasDefaultParams && canReadVirtualParameters) || (canPopulateParameters && viewerResult.keyField && populationParameters.length > 0)) && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{pageTexts.populateTable}</DropdownMenuLabel>
                  {tableHasDefaultParams && canReadVirtualParameters && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <FileSpreadsheet className="size-4 stroke-[1.5]" />
                        {pageTexts.allColumns}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        {canImportParameters && (
                          <DropdownMenuItem
                            disabled={isUploadingExcel || isDownloadingTemplate}
                            onSelect={() => excelInputRef.current?.click()}
                          >
                            <Upload />
                            {pageTexts.uploadTemplateWithData}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          disabled={isDownloadingTemplate || isUploadingExcel}
                          onSelect={() => void handleDownloadTemplate()}
                        >
                          <Download />
                          {pageTexts.downloadGuideTemplate}
                        </DropdownMenuItem>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  )}
                  {canPopulateParameters && viewerResult.keyField && populationParameters.length > 0 && (
                    <DropdownMenuItem
                      onSelect={() => setColumnPopulationModalOpen(true)}
                    >
                      <SquarePen className="size-4 stroke-[1.5]" />
                      {pageTexts.specificColumn}
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {canLoadData && tableHasDefaultParams && canImportParameters ? (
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
        </>
        }
      />

      <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
        <ReportControls
          id="data-viewer-controls"
          showText={locale.pages.clientReports.showControls}
          hideText={locale.pages.clientReports.hideControls}
          leadingContent={
            effectiveLoading || (canLoadData && (viewerResult.totalItems > 0 || viewerResult.lastSync)) ? (
              <SkeletonTransition
                loading={
                  (!dataSourcesState.error && dataSourcesDisabled) ||
                  autoSelecting ||
                  (viewerResult.loading && viewerResult.totalItems === 0 && !viewerResult.lastSync)
                }
                className="flex flex-wrap items-center gap-4"
                skeleton={<ViewerStatsSkeleton />}
              >
                {viewerResult.totalItems > 0 && (
                  <StatItem icon={ListChecks} iconTooltip={pageTexts.recordsCountTooltip}>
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
              </SkeletonTransition>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-4">

            <TableSelector
              dataSources={dataSources}
              selectedDbId={selectedDbId}
              selectedTableName={resolvedTableName}
              onDbChange={handleDbChange}
              onTableChange={handleTableChange}
              labels={selectorLabels}
              loading={dataSourcesDisabled}
              disabled={dataSourcesDisabled}
            />

            {SHOW_VIEWER_FILTERS && canLoadData && (
              <div>
                <SubseccionTitleGroup title={pageTexts.selectFilters} ordinal={3} />
                <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                  {isQuickBooksSource && (
                    <div className="flex w-fit max-w-full flex-col gap-1.5">
                      <div className="flex h-5 items-center gap-1">
                        <Label htmlFor={importDateId}>{pageTexts.importDate}</Label>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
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
                      <DatePicker
                        id={importDateId}
                        value={importDate}
                        max={getCurrentDateInputValue()}
                        placeholder={pageTexts.importDatePlaceholder}
                        clearable
                        clearAriaLabel={pageTexts.clearImportDate}
                        onChange={(selectedDate) => {
                          if (selectedDate && selectedDate > getCurrentDateInputValue()) return;
                          setImportDate(selectedDate);
                          viewerResult.goToPage(1);
                        }}
                        className="w-56 max-w-full"
                      />
                    </div>
                  )}
                  {isQuickBooksSource && requiredParameterNames.length > 0 ? (
                    <div className="flex max-w-full flex-wrap items-end gap-4">
                      <div className="grid w-fit max-w-full grid-cols-1 gap-1.5">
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
                        <Select
                          value={missingParameterSelectValue}
                          onValueChange={(value) => {
                            setMissingRequiredParameter(value === '__all__' ? '' : value);
                            viewerResult.goToPage(1);
                          }}
                        >
                          <SelectTrigger id={missingParameterId} className="h-9 w-full min-w-48">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__all__">{pageTexts.allRequiredParameters}</SelectItem>
                            {requiredParameterNames.map(name => (
                              <SelectItem key={name} value={name}>
                                {getParamAliasForSource(
                                  selectedDb?.typeOfOrigin,
                                  resolvedTableName,
                                  name,
                                  name
                                )}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <label
                        htmlFor={incompleteOnlyId}
                        className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-normal"
                      >
                        <Checkbox
                          id={incompleteOnlyId}
                          autoComplete="off"
                          checked={incompleteOnly}
                          onChange={event => {
                            setIncompleteOnly(event.target.checked);
                            viewerResult.goToPage(1);
                          }}
                        />
                        {pageTexts.incompleteOnly}
                      </label>
                    </div>
                  ) : null}
                  <div className="flex w-full flex-wrap items-end gap-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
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
                                  aria-label={pageTexts.populateTable}
                                  variant="outline"
                                  icon={<FileSpreadsheet />}
                                />
                              </DropdownMenuTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="top">{pageTexts.populateTable}</TooltipContent>
                            <DropdownMenuContent align="end">
                              {canImportParameters ? (
                                <DropdownMenuItem
                                  disabled={isUploadingExcel || isDownloadingTemplate}
                                  onSelect={() => excelInputRef.current?.click()}
                                >
                                  <Upload />
                                  {pageTexts.uploadTemplateWithData}
                                </DropdownMenuItem>
                              ) : null}
                              <DropdownMenuItem
                                disabled={isDownloadingTemplate || isUploadingExcel}
                                onSelect={() => void handleDownloadTemplate()}
                              >
                                <Download />
                                {pageTexts.downloadGuideTemplate}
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
          </div>
        </ReportControls>

        {canLoadData && isQuickBooksSource && incompleteRowCount > 0 ? (
          <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3 py-2">
            <CircleAlert aria-hidden="true" />
            <AlertDescription className="flex w-full flex-wrap items-center justify-between gap-3 text-foreground" role="status">
              <p>{pageTexts.incompleteRowsNotice(incompleteRowCount, tableDisplayName)}</p>
              <ActionButton
                type="button"
                variant="outline"
                disabled={showingAllIncompleteRows}
                onClick={reviewIncompleteRows}
              >
                {pageTexts.reviewIncompleteRows}
              </ActionButton>
            </AlertDescription>
          </Alert>
        ) : null}

        <DataViewer
          columns={
            columnPreferencesPending
              ? EMPTY_VISIBLE_COLUMNS
              : (viewerTreeDisplay?.columns ?? visibleColumns)
          }
          data={viewerTreeDisplay?.rows ?? viewerResult.data}
          pageSize={ITEMS_PER_PAGE}
          totalItems={viewerResult.totalItems}
          loading={effectiveLoading}
          emptyText={pageTexts.noData}
          loadingText={pageTexts.loadingText}
          stateContent={
            !canLoadData && !effectiveLoading
              ? <TableState icon={<List />} text={pageTexts.noSelection} className="min-h-0 flex-1" />
              : undefined
          }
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
      </Card>

      <ColumnPopulationModal
        open={columnPopulationModalOpen}
        onOpenChange={setColumnPopulationModalOpen}
        externalDbId={selectedDbId}
        tableName={resolvedTableName}
        sourceKey={selectedDb?.typeOfOrigin}
        parameters={populationParameters}
        visibleColumns={visibleColumns}
        paramsLoading={detailVirtualParamsLoading}
        dataSourceName={selectedDb?.name ?? ''}
        tableDisplayName={tableDisplayName}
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
  const { pages, common } = getLocaleTexts();

  if (!userId || status !== 'ready' || !hasPermission('data_viewer', 'read')) {
    const loading = !userId || status === 'loading' || (Boolean(companyId) && status === 'idle');
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
        <SeccionTitleGroup
          title={pages.dataViewer.title}
          description={pages.dataViewer.description}
          Icon={List}
          action={
            <ActionButton responsive variant="primary" icon={<ListPlus />} disabled aria-label={getLocaleTexts().common.moreActions}>
              {getLocaleTexts().common.moreActions}
            </ActionButton>
          }
        />
        <Card className="relative flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-hidden p-4">
          <ReportControls
            id="data-viewer-controls"
            showText={pages.clientReports.showControls}
            hideText={pages.clientReports.hideControls}
            leadingContent={
              loading ? (
                <div className="databi-reveal flex flex-wrap items-center gap-4">
                  <ViewerStatsSkeleton />
                </div>
              ) : undefined
            }
          >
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
              loading={loading}
              disabled
            />
          </ReportControls>
          <div
            className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border"
            aria-busy={loading}
          >
            <div className="flex min-h-0 flex-1 items-center justify-center">
              {loading ? (
                <div role="status">
                  <TableState
                    icon={<Spinner className="size-8 text-muted-foreground" />}
                    text={pages.dataViewer.loadingText}
                  />
                </div>
              ) : status === 'error' ? (
                <p role="alert" className="p-4 text-center text-sm text-destructive">
                  {pages.authorizationAdmin.loadError}
                </p>
              ) : null}
            </div>
            <div className="shrink-0">
              <DataPagination
                currentPage={1}
                totalPages={1}
                onPageChange={() => {}}
                ariaLabel={pages.dataViewer.pagination.ariaLabel}
                previousText={common.previous}
                nextText={common.next}
                goToPageText={common.ariaLabels.goToPage}
                disabled
              />
            </div>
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

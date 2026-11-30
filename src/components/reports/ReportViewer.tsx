'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ReportAliasDefinition } from '@ikxvxn/databi-sharedtypes';
import {
  isNumericParameterType,
  getReportActiveGroups,
  type ReportSortState,
  type ReportPivotAggregation,
  type ReportPivotFilterValue,
  stableSerializeQuery as stableSerialize,
} from '@ikxvxn/databi-sharedtypes';
import {
  DEFAULT_REPORT_RANKING,
  isEmptyFilterOperator,
  type ReportFilterState,
  type ReportRanking,
  type ReportRowVisibility,
} from '@/app/validators/clientReportValidation';
import {
  ChevronLeft,
  ChevronRight,
  Archive,
  CalendarDays,
  FileDown,
  FileInput,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Files,
  FilterX,
  ListPlus,
  ListCollapse,
  Rows3,
  Printer,
  Sigma,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import ConfirmModal, { ConfirmModalIntent } from '@/components/appModals/ConfirmModal';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchInput } from '@/components/searchInput';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ActionButton } from '@/components/ui/action-button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import ReportDialogContent from '@/components/reports/ReportDialogContent';
import ReportTemplateDialog from '@/components/reports/ReportTemplateDialog';
import DetailField from '@/components/appModals/DetailField';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import ReportComparisonTable from '@/components/reports/ReportComparisonTable';
import ReportComparisonTotals from '@/components/reports/ReportComparisonTotals';
import ReportFilesList from '@/components/reports/ReportFilesList';
import ReportTemplatesList from '@/components/reports/ReportTemplatesList';
import ReportPrintTable from '@/components/reports/ReportPrintTable';
import {
  ReportAdvancedFilters,
  type ReportAdvancedFiltersValue,
} from '@/components/reports/ReportAdvancedFiltersModal';
import ReportResults from '@/components/reports/ReportResults';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { useReportTemplates } from '@/hooks/useReportTemplates';
import { useColumnVisibilityPreference } from '@/hooks/useColumnVisibilityPreference';
import { ApiError } from '@/api/apiClient';
import {
  fetchReports,
  fetchReportComparisonYears,
  printReport,
  createReportTemplate,
  deleteReportTemplate,
  createReportSnapshot,
  fetchReportSnapshots,
  deleteReportSnapshot,
  downloadReportSnapshot,
  updateReportTemplate,
  type CreateReportTemplatePayload,
  type ReportTemplate,
  type ReportSnapshot,
  type ReportSnapshotFormat,
  type ClientReportDefinition,
  type ReportRequest,
  type ReportExecutionResponse,
  type ReportComparisonResponse,
  type ReportSummary,
} from '@/api/reportServices';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import {
  getAvailableDatePresetKeys,
  getDateRangeForPreset,
  isCurrentYearDateRange,
  toDisplayDate,
  toIsoDateFromDisplay,
  type DatePresetKey,
} from '@/components/reports/reportDatePresets';
import {
  applyLocalFilters,
  buildLocalReportRows,
  calculateLocalSummary,
  getGroupColumnKey,
  getReportFilterValues,
  rankReportRows,
  getReportVisibleRows,
  buildSummaryRows,
  filterReportTotalRows,
  type ReportTotalKind,
  REPORT_GROUP_COLUMN_PREFIX,
} from '@/components/reports/reportViewUtils';
import {
  buildReportConfigurationSummary,
  getReportSummaryFieldLabel,
  mapReportAliases,
  restoreReportTemplateConfiguration,
  sanitizeReportTemplateFilters,
} from '@/components/reports/reportCatalogUtils';
import {
  buildComparisonColumns,
  buildMultiComparisonResponse,
  buildPivotReport,
  buildReportColumns,
  buildReportGroupingOptions,
  type ReportPivotDimension,
  type ReportPivotState,
} from '@/components/reports/reportColumnUtils';
import { buildExportSections } from '@/components/reports/reportExportSections';
import { createReportAmountFormatter, reportNumberFormats } from './reportNumberFormat';
import { filterComparisonRows } from '@/components/reports/reportComparisonUtils';
import { getCurrencySymbol } from '@/components/reports/reportCurrencyUtils';
import CurrencySelector, { ALL_CURRENCIES_VALUE } from '@/components/CurrencySelector';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { ReportControls } from '@/components/reports/ReportControls';
import type { getLocaleTexts } from '@/i18n';

const ITEMS_PER_PAGE = 50;

type ReportViewerLabels = ReturnType<typeof getLocaleTexts>['pages']['clientReports'];
type ReportViewerCommonLabels = Pick<
  ReturnType<typeof getLocaleTexts>['common'],
  'search' | 'previous' | 'next' | 'cancel' | 'ariaLabels' | 'columnSizing' | 'viewerMenu'
> &
  Pick<ReturnType<typeof getLocaleTexts>['pages']['dataViewer'], 'boolTrue' | 'boolFalse'>;

interface ReportValidator {
  validate(values: { sourceId: string; reportKey: string; startDate: string; endDate: string }): {
    success: boolean;
    fieldErrors: Record<string, string | null>;
  };
}

interface ReportViewerProps {
  labels: ReportViewerLabels;
  commonLabels: ReportViewerCommonLabels;
  icon: LucideIcon;
  reportAliases?: Record<string, ReportAliasDefinition>;
  idPrefix?: string;
  createValidator: () => ReportValidator;
  runReport: (
    report: ClientReportDefinition,
    request: ReportRequest,
    signal?: AbortSignal
  ) => Promise<ReportExecutionResponse>;
}

/** Devuelve la parte de fecha ISO usada por controles y configuraciones. */
function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Adapta el formato del control al contrato DD-MM-YYYY del servidor. */
function toBackendDate(isoDate: string): string {
  return toDisplayDate(isoDate).replaceAll('/', '-');
}

function ReportDateField({
  id, label, value, placeholder, disabled, onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const pickerRef = useRef<HTMLInputElement>(null);

  return (
    <div className="relative min-w-0 space-y-1">
      <Label id={`${id}-label`} htmlFor={id} className="font-light">{label}</Label>
      <Button
        id={id}
        type="button"
        variant="outline"
        className="w-full justify-start gap-2 px-3 font-light"
        aria-labelledby={`${id}-label ${id}-value`}
        disabled={disabled}
        onClick={() => {
          const picker = pickerRef.current;
          if (!picker) return;
          if (typeof picker.showPicker === 'function') {
            picker.showPicker();
          } else {
            picker.focus();
            picker.click();
          }
        }}
      >
        <CalendarDays className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <span id={`${id}-value`} className="truncate">{toDisplayDate(value) || placeholder}</span>
      </Button>
      <input
        ref={pickerRef}
        type="date"
        value={value}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only bottom-0 left-0"
      />
    </div>
  );
}

/** Presenta ambos extremos de una comparacion con el formateador comun. */
function formatComparisonDateRange(startDate: string, endDate: string): string {
  return `${toDisplayDate(startDate)} - ${toDisplayDate(endDate)}`;
}

/** Desplaza el ano de una fecha ISO en UTC para construir periodos comparables. */
function shiftIsoDateYear(isoDate: string, year: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCFullYear(year);
  return toIsoDate(date);
}

/** Inicializa el visor con los ultimos seis meses; no solicita datos. */
function getInitialDateRange(): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date(end);
  start.setMonth(start.getMonth() - 6);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

/** Coordina catalogo, consulta cancelable y acciones. Columnas, agrupaciones, pivotes y
 * exportaciones delegan en utilidades puras para no duplicar reglas de presentacion. */
function ReportViewerContent({
  labels,
  commonLabels,
  icon: Icon,
  reportAliases = {},
  idPrefix = 'report',
  createValidator,
  runReport,
}: ReportViewerProps) {
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const {
    companyId,
    userId,
    status: permissionsStatus,
    hasPermission,
  } = useCompanyPermissions();
  const permissionsReady = permissionsStatus === 'ready';
  const canReadReports = hasPermission('report', 'read');
  const canRunReports = hasPermission('report', 'run');
  const canExportReports = hasPermission('report', 'export');
  const canReadTemplates = hasPermission('report_template', 'read');
  const canCreateTemplates = hasPermission('report_template', 'create');
  const canUpdateTemplates = hasPermission('report_template', 'update');
  const canDeleteTemplates = hasPermission('report_template', 'delete');
  const canReadSnapshots = hasPermission('report_snapshot', 'read');
  const canCreateSnapshots = hasPermission('report_snapshot', 'create');
  const canDownloadSnapshots = hasPermission('report_snapshot', 'download');
  const canDeleteSnapshots = hasPermission('report_snapshot', 'delete');
  const templateScope = userId && companyId
    ? stableSerialize({
        userId,
        companyId,
      })
    : null;
  useEffect(() => {
    if (permissionsStatus === 'error') toast.error(labels.permissionLoadError);
  }, [labels.permissionLoadError, permissionsStatus]);
  const { error: requestError, handleError, clearError } = useErrorHandler();
  const {
    error: catalogError,
    handleError: handleCatalogError,
    clearError: clearCatalogError,
  } = useErrorHandler();
  const initialRange = useMemo(getInitialDateRange, []);
  const validator = useMemo(createValidator, [createValidator]);

  const [reports, setReports] = useState<ClientReportDefinition[]>([]);
  const [catalogSourceId, setCatalogSourceId] = useState('');
  const [templateCatalogs, setTemplateCatalogs] = useState<
    Record<string, ClientReportDefinition[]>
  >({});
  const [reportsLoading, setReportsLoading] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [selectedReportKey, setSelectedReportKey] = useState('');
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
  const [visibleTotals, setVisibleTotals] = useState<ReportTotalKind[]>([]);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [datePreset, setDatePreset] = useState<DatePresetKey | ''>('');
  const [customPeriodActive, setCustomPeriodActive] = useState(false);
  const [datePresetRefreshKey, setDatePresetRefreshKey] = useState(0);
  const [groupBy, setGroupBy] = useState<ReportSortState[]>([]);
  const [pivotBy, setPivotBy] = useState('');
  const [pivotAggregation, setPivotAggregation] = useState<ReportPivotAggregation>('sum');
  const [pivotRowMode, setPivotRowMode] = useState<'detail' | 'columnTotals'>('detail');
  const [filterStates, setFilterStates] = useState<ReportFilterState[]>([]);
  const [ranking, setRanking] = useState<ReportRanking>(DEFAULT_REPORT_RANKING);
  const [configuredHiddenColumnKeys, setHiddenColumnKeys] = useState<string[]>([]);
  const columnPreference = useColumnVisibilityPreference({
    viewType: 'report',
    externalDbId: selectedSourceId,
    viewKey: selectedReportKey,
  });
  const [rowVisibility, setRowVisibility] = useState<ReportRowVisibility>('all');
  const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false);
  const [isTemplatesListOpen, setIsTemplatesListOpen] = useState(false);
  const [saveAsNewTemplate, setSaveAsNewTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const {
    templates,
    loading: templatesLoading,
    error: templatesError,
    refresh: refreshTemplates,
    upsert: upsertTemplate,
    remove: removeTemplate,
  } = useReportTemplates(
    canReadTemplates ? templateScope : null,
    isTemplatesListOpen,
    companyId
  );
  const [loadedTemplateId, setLoadedTemplateId] = useState<string | null>(null);
  const [duplicateSaveAsNew, setDuplicateSaveAsNew] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<ReportTemplate | null>(null);
  const [isTemplateLoadOpen, setIsTemplateLoadOpen] = useState(false);
  const pendingTemplateLoadRef = useRef<string | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<ReportTemplate | null>(null);
  const [duplicateTemplateWarning, setDuplicateTemplateWarning] = useState<ReportTemplate | null>(
    null
  );
  const [snapshots, setSnapshots] = useState<ReportSnapshot[]>([]);
  const [snapshotsLoading, setSnapshotsLoading] = useState(false);
  const requestedSnapshots = useRef(new Set<string>());
  const snapshotRevision = useRef(0);
  const snapshotsScope = useRef<string | null>(null);
  const [isReportFilesOpen, setIsReportFilesOpen] = useState(false);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [pendingSnapshotFormat, setPendingSnapshotFormat] = useState<ReportSnapshotFormat | null>(
    null
  );
  const [snapshotName, setSnapshotName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [allRows, setAllRows] = useState<Record<string, unknown>[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [comparison, setComparison] = useState<ReportComparisonResponse | null>(null);
  const [comparisonYears, setComparisonYears] = useState<number[]>([]);
  const [activeComparisonYear, setActiveComparisonYear] = useState<number | null>(null);
  const [showAllComparisonYears, setShowAllComparisonYears] = useState(false);
  const [comparisonTab, setComparisonTab] = useState<'table' | 'totals'>('table');
  const [availableComparisonYears, setAvailableComparisonYears] = useState<number[]>([]);
  const [comparisonYearsKnown, setComparisonYearsKnown] = useState(false);
  const [currencyFilter, setCurrencyFilter] = useState(ALL_CURRENCIES_VALUE);
  const [availableCurrencies, setAvailableCurrencies] = useState<string[]>([]);
  const [fetching, setLoading] = useState(false);
  const [settledQueryKey, setSettledQueryKey] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const { searchQuery, setSearchQuery, debouncedSearch } = useDebouncedSearch('', 300);

  useEffect(() => {
    if (snapshotsScope.current !== templateScope) {
      snapshotsScope.current = templateScope;
      requestedSnapshots.current.clear();
      setSnapshots([]);
    }
    if (!templateScope || !permissionsReady || !canReadSnapshots) {
      setSnapshotsLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSnapshotsLoading(true);
    const load = async (): Promise<void> => {
      const revision = snapshotRevision.current;
      try {
        if (!companyId) return;
        const items = await fetchReportSnapshots(companyId, controller.signal);
        if (cancelled) return;
        if (revision !== snapshotRevision.current) return await load();
        setSnapshots(items);
      } catch (requestError: unknown) {
        if (!cancelled)
          toast.error(
            requestError instanceof ApiError ? requestError.message : labels.reportFileError
          );
      } finally {
        if (!cancelled) setSnapshotsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    companyId,
    templateScope,
    isReportFilesOpen,
    labels.reportFileError,
    permissionsReady,
    canReadSnapshots,
  ]);

  useEffect(() => {
    if (!canReadSnapshots || !snapshots.some((snapshot) => snapshot.status === 'pending')) return;
    let cancelled = false;
    const controller = new AbortController();
    let timer: number;
    const poll = async () => {
      const revision = snapshotRevision.current;
      try {
        if (!companyId) return;
        const items = await fetchReportSnapshots(companyId, controller.signal);
        if (cancelled || revision !== snapshotRevision.current) return;
        for (const item of items) {
          if (item.status === 'pending' || !requestedSnapshots.current.delete(item.id)) continue;
          if (item.status === 'completed') toast.success(labels.reportFileGenerated);
          else toast.error(item.errorMessage || labels.reportFileError);
        }
        setSnapshots((current) => {
          const currentSignature = current
            .map((snapshot) => `${snapshot.id}:${snapshot.status}`)
            .join('|');
          const nextSignature = items
            .map((snapshot) => `${snapshot.id}:${snapshot.status}`)
            .join('|');
          return currentSignature === nextSignature ? current : items;
        });
      } catch {
      } finally {
        if (!cancelled) timer = window.setTimeout(poll, 5000);
      }
    };
    timer = window.setTimeout(poll, 5000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    companyId,
    snapshots,
    labels.reportFileGenerated,
    labels.reportFileError,
    canReadSnapshots,
  ]);

  const selectedReport = useMemo(
    () =>
      catalogSourceId === selectedSourceId
        ? reports.find((report) => report.key === selectedReportKey)
        : undefined,
    [catalogSourceId, reports, selectedReportKey, selectedSourceId]
  );
  const selectedSource = dataSources.find((source) => source.id === selectedSourceId);
  const selectedSourceOrigin = selectedSource?.typeOfOrigin;
  const sourceSchemaKey = stableSerialize(
    selectedSource?.tables?.map((table) => ({
      name: table.name,
      params: table.params,
      virtualParamIds: table.virtualParamIds,
    })) ?? []
  );
  const validation = useMemo(
    () =>
      validator.validate({
        sourceId: selectedSourceId,
        reportKey: selectedReportKey,
        startDate,
        endDate,
      }),
    [validator, selectedSourceId, selectedReportKey, startDate, endDate]
  );
  const requestSignature = stableSerialize({
    externalDbId: selectedSourceId,
    filters: selectedReport?.filters.some((filter) => filter.type === 'date')
      ? {
          startDate: toBackendDate(startDate),
          endDate: toBackendDate(endDate),
        }
      : {},
    currency: currencyFilter,
    ...(comparisonYears.length > 0 &&
    isCurrentYearDateRange(toDisplayDate(startDate), toDisplayDate(endDate))
      ? { comparison: { enabled: true, years: comparisonYears } }
      : {}),
  });
  const reportRequest = useMemo(
    () => JSON.parse(requestSignature) as ReportRequest,
    [requestSignature]
  );
  const reportQueryKey = stableSerialize({
    requestSignature,
    reportKey: selectedReportKey,
    sourceSchemaKey,
    refreshKey: datePresetRefreshKey,
  });
  const error = catalogError ?? (settledQueryKey === reportQueryKey ? requestError : null);
  const loading = Boolean(
    selectedSourceId &&
    selectedReportKey &&
    validation.success &&
    !error &&
    (fetching ||
      reportsLoading ||
      catalogSourceId !== selectedSourceId ||
      settledQueryKey !== reportQueryKey)
  );
  const getTemplateReport = useCallback(
    (template: Pick<ReportTemplate, 'reportKey' | 'externalDbId'>) =>
      templateCatalogs[template.externalDbId]?.find((report) => report.key === template.reportKey),
    [templateCatalogs]
  );
  const reportActionsDisabled =
    loading || reportsLoading || dataSourcesLoading || !selectedReport || !selectedSourceId;
  const canSaveCurrentTemplate =
    saveAsNewTemplate || !loadedTemplateId ? canCreateTemplates : canUpdateTemplates;
  const dateFilters = useMemo(
    () => selectedReport?.filters.filter((filter) => filter.type === 'date') ?? [],
    [selectedReport]
  );
  const canComparePreviousYear = Boolean(
    dateFilters.length > 0 && selectedReport?.columns?.some((column) => column.type === 'number')
  );
  const shouldShowAllComparisonYears = showAllComparisonYears && comparisonYears.length > 0;
  const groupingOptions = useMemo(
    () => buildReportGroupingOptions(selectedReport, allRows, labels.currency),
    [selectedReport, allRows, labels.currency]
  );
  const pivotOptions = useMemo(
    () => (selectedReport?.parameters ?? []).filter((parameter) => parameter.pivotable),
    [selectedReport]
  );
  const activeGroupBy = useMemo(
    () =>
      getReportActiveGroups(groupBy, {
        key: pivotBy,
        aggregation: pivotAggregation,
        rowMode: pivotRowMode,
      }),
    [groupBy, pivotBy, pivotAggregation, pivotRowMode]
  );
  const getPivotRowDimensions = useCallback(
    (groups: ReportSortState[], rowMode: 'detail' | 'columnTotals'): ReportPivotDimension[] => {
      const reportDimensions = (selectedReport?.columns ?? [])
        .filter(
          (column) => column.key !== 'groupValue' && !isNumericParameterType(column.type ?? '')
        )
        .map((column) => ({
          key: column.key,
          label: column.label,
          type: column.type,
        }));
      const groupingDimensions = groups.flatMap((group) => {
        const parameter = groupingOptions.find((item) => item.key === group.key);
        return parameter
          ? [{ key: parameter.key, label: parameter.name, type: parameter.type }]
          : [];
      });
      const hasCurrency = allRows.some((row) =>
        Object.prototype.hasOwnProperty.call(row, 'currency')
      );
      const dimensions =
        rowMode === 'columnTotals' ? [] : [...groupingDimensions, ...reportDimensions];
      const nonCurrencyDimensions = dimensions.filter((dimension) => dimension.key !== 'currency');
      const orderedDimensions =
        hasCurrency && rowMode !== 'columnTotals'
          ? [{ key: 'currency', label: labels.currency, type: 'string' }, ...nonCurrencyDimensions]
          : hasCurrency
            ? [{ key: 'currency', label: labels.currency, type: 'string' }]
            : nonCurrencyDimensions;
      return orderedDimensions;
    },
    [allRows, groupingOptions, labels.currency, selectedReport]
  );
  const pivotRowDimensions = useMemo(
    () => getPivotRowDimensions(activeGroupBy, pivotRowMode),
    [getPivotRowDimensions, activeGroupBy, pivotRowMode]
  );
  const currencyFormatter = useMemo(
    () => createReportAmountFormatter(columnPreference.numberFormat),
    [columnPreference.numberFormat]
  );
  const normalFilterParameters = useMemo(
    () => [
      ...groupingOptions,
      ...(selectedReport?.columns ?? [])
        .filter((column) => !groupingOptions.some((parameter) => parameter.key === column.key))
        .map((column) => ({
          key: column.key,
          name: column.label,
          type: column.type ?? 'string',
          tableName: 'report',
        })),
    ],
    [groupingOptions, selectedReport]
  );
  const normalFilters = useMemo(
    () =>
      filterStates.filter((filter) =>
        normalFilterParameters.some((parameter) => parameter.key === filter.key)
      ),
    [filterStates, normalFilterParameters]
  );
  /** Obtiene las dimensiones disponibles para los filtros de la vista seleccionada. */
  const getFilterParameters = useCallback(
    (years: number[]) => {
      if (!years.length) return normalFilterParameters;
      const columns = buildComparisonColumns(
        selectedReport,
        comparison,
        {
          comparison: labels.comparison,
          currentPeriod: labels.currentPeriod,
          previousPeriod: labels.previousPeriod,
          change: labels.change,
          changePercent: labels.changePercent,
        },
        currencyFormatter,
        undefined,
        years
      );
      return [
        ...groupingOptions.filter(
          (parameter) => !columns.some((column) => column.key === parameter.key)
        ),
        ...columns.map((column) => ({
          key: column.key,
          name: column.label,
          type: column.type ?? 'string',
          tableName: 'report',
        })),
      ];
    },
    [
      comparison,
      currencyFormatter,
      groupingOptions,
      labels.change,
      labels.changePercent,
      labels.comparison,
      labels.currentPeriod,
      labels.previousPeriod,
      normalFilterParameters,
      selectedReport,
    ]
  );
  const baseReportColumns = useMemo(
    () =>
      buildReportColumns(
        selectedReport,
        groupBy,
        currencyFormatter,
        allRows.some((row) => Object.prototype.hasOwnProperty.call(row, 'currency'))
      ),
    [allRows, currencyFormatter, groupBy, selectedReport]
  );
  const filteredSourceRows = useMemo(
    () =>
      rankReportRows(
        applyLocalFilters(allRows, {
          filters: normalFilters,
          search: debouncedSearch,
          columns: normalFilterParameters.map((parameter) => ({
            key: parameter.key,
            label: parameter.name,
            type: parameter.type,
          })),
        }),
        ranking
      ),
    [allRows, debouncedSearch, normalFilters, normalFilterParameters, ranking]
  );
  const pivotResult = useMemo(() => {
    if (!pivotBy || !selectedReport) return null;
    const parameter = selectedReport.parameters?.find((item) => item.key === pivotBy);
    if (!parameter) return null;
    const pivotSourceRows = filteredSourceRows.filter((row) => row.rowType !== 'subtotal');
    return buildPivotReport(
      pivotSourceRows,
      { key: pivotBy, label: parameter.name } satisfies ReportPivotState,
      pivotRowDimensions,
      selectedReport.columns ?? [],
      labels.emptyGroup,
      labels.groupTotal,
      pivotAggregation,
      pivotRowMode === 'detail' && activeGroupBy.length === 0,
      currencyFormatter
    );
  }, [
    filteredSourceRows,
    currencyFormatter,
    activeGroupBy,
    labels.groupTotal,
    labels.emptyGroup,
    pivotBy,
    pivotAggregation,
    pivotRowDimensions,
    pivotRowMode,
    selectedReport,
  ]);
  const reportColumns = useMemo(
    () =>
      pivotResult
        ? [
            ...buildReportColumns(selectedReport, activeGroupBy, currencyFormatter, false).filter(
              (column) => column.key.startsWith(REPORT_GROUP_COLUMN_PREFIX)
            ),
            ...pivotResult.columns,
          ]
        : baseReportColumns,
    [pivotResult, selectedReport, activeGroupBy, currencyFormatter, baseReportColumns]
  );
  const activeSortStates = useMemo(
    () => [
      ...activeGroupBy.map((group, index) => ({
        key: getGroupColumnKey(index),
        direction: group.direction,
      })),
      ...(sortState ? [sortState] : []),
    ],
    [activeGroupBy, sortState]
  );
  const comparisonColumns = useMemo(
    () =>
      buildComparisonColumns(
        selectedReport,
        comparison,
        {
          comparison: labels.comparison,
          currentPeriod: labels.currentPeriod,
          previousPeriod: labels.previousPeriod,
          change: labels.change,
          changePercent: labels.changePercent,
        },
        currencyFormatter,
        shouldShowAllComparisonYears ? undefined : (activeComparisonYear ?? undefined)
      ),
    [
      comparison,
      currencyFormatter,
      labels.change,
      labels.changePercent,
      labels.comparison,
      labels.currentPeriod,
      labels.previousPeriod,
      selectedReport,
      activeComparisonYear,
      shouldShowAllComparisonYears,
    ]
  );

  const hiddenColumnKeys = useMemo(() => {
    return configuredHiddenColumnKeys;
  }, [configuredHiddenColumnKeys]);

  useEffect(() => {
    if (
      !selectedSourceId ||
      !selectedReportKey ||
      columnPreference.loading ||
      columnPreference.hiddenColumnKeys === null
    ) {
      return;
    }
    setHiddenColumnKeys(columnPreference.hiddenColumnKeys);
  }, [
    columnPreference.hiddenColumnKeys,
    columnPreference.loading,
    selectedReportKey,
    selectedSourceId,
  ]);

  useEffect(() => {
    if (!selectedSourceId || !permissionsReady || !canReadReports) {
      setReports([]);
      setReportsLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setReportsLoading(true);
    clearCatalogError();

    fetchReports(selectedSourceId, controller.signal)
      .then((catalog) => {
        if (!cancelled) {
          const localizedReports = catalog.reports.map((report) =>
            mapReportAliases(report, reportAliases[report.key], selectedSourceOrigin)
          );
          setReports(localizedReports);
          setCatalogSourceId(selectedSourceId);
          setSelectedReportKey((currentKey) =>
            localizedReports.some((report) => report.key === currentKey) ? currentKey : ''
          );
          setTemplateCatalogs((current) => ({ ...current, [selectedSourceId]: localizedReports }));
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          handleCatalogError(requestError);
        }
      })
      .finally(() => {
        if (!cancelled) setReportsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    clearCatalogError,
    handleCatalogError,
    reportAliases,
    selectedSourceId,
    selectedSourceOrigin,
    sourceSchemaKey,
    permissionsReady,
    canReadReports,
  ]);

  useEffect(() => {
    if (
      !canReadTemplates ||
      !canReadReports ||
      (!isTemplatesListOpen && !isTemplateLoadOpen)
    ) return;
    const sourceIds = [
      ...new Set([
        ...(isTemplatesListOpen ? templates.map((template) => template.externalDbId) : []),
        ...(isTemplateLoadOpen && pendingTemplate ? [pendingTemplate.externalDbId] : []),
      ]),
    ].filter((sourceId) => !templateCatalogs[sourceId]);
    if (!sourceIds.length) return;
    const controller = new AbortController();
    Promise.all(
      sourceIds.map(async (sourceId) => {
        try {
          const catalog = await fetchReports(sourceId, controller.signal);
          const origin = dataSources.find((source) => source.id === sourceId)?.typeOfOrigin;
          return [
            sourceId,
            catalog.reports.map((report) =>
              mapReportAliases(report, reportAliases[report.key], origin)
            ),
          ] as const;
        } catch (requestError: unknown) {
          if (!controller.signal.aborted)
            toast.error(
              requestError instanceof ApiError ? requestError.message : labels.templateListError
            );
          return null;
        }
      })
    ).then((results) => {
      const loaded = results.filter((result) => result !== null);
      if (!controller.signal.aborted && loaded.length) {
        setTemplateCatalogs((current) => ({ ...current, ...Object.fromEntries(loaded) }));
      }
    });
    return () => controller.abort();
  }, [
    isTemplatesListOpen,
    isTemplateLoadOpen,
    pendingTemplate,
    templates,
    templateCatalogs,
    dataSources,
    reportAliases,
    labels.templateListError,
    canReadTemplates,
    canReadReports,
  ]);

  useEffect(() => {
    if (selectedSourceId && !dataSources.some((source) => source.id === selectedSourceId)) {
      setSelectedSourceId('');
      setSelectedReportKey('');
      setAllRows([]);
      setPivotBy('');
      setPivotAggregation('sum');
      setPivotRowMode('detail');
      setSummary(null);
    }
  }, [dataSources, selectedSourceId]);

  useEffect(() => {
    if (!selectedReportKey || !selectedReport) return;

    setFieldErrors(validation.fieldErrors);
    if (!validation.success) {
      setLoading(false);
      return;
    }
    if (!permissionsReady || !canRunReports) {
      setAllRows([]);
      setSummary(null);
      setComparison(null);
      setLoading(false);
      setSettledQueryKey(reportQueryKey);
      clearError();
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setComparisonYearsKnown(false);
    setAvailableComparisonYears([]);
    clearError();

    const requestedYears = reportRequest.comparison?.years ?? [];
    runReport(selectedReport, reportRequest, controller.signal)
      .then((response) => {
        if (!cancelled) {
          const responseComparisonYears = response.comparisonOptions?.availableYears ?? [];
          setAllRows(response.data);
          setAvailableComparisonYears(responseComparisonYears);
          setComparisonYearsKnown(Boolean(response.comparisonOptions));
          if (reportRequest.currency === ALL_CURRENCIES_VALUE) {
            const responseCurrencies = [
              ...new Set(response.data.map((row) => String(row.currency ?? '')).filter(Boolean)),
            ].sort();
            if (responseCurrencies.length > 0) setAvailableCurrencies(responseCurrencies);
          }
          setSummary(response.summary ?? null);
          setComparison(
            response.comparisons?.length
              ? buildMultiComparisonResponse(response.comparisons)
              : (response.comparison ?? null)
          );
          if (pendingTemplateLoadRef.current) {
            toast.success(labels.templateLoaded);
            pendingTemplateLoadRef.current = null;
          }
          if (requestedYears.length > 0) {
            setActiveComparisonYear((currentYear) =>
              currentYear && requestedYears.includes(currentYear)
                ? currentYear
                : (requestedYears[0] ?? null)
            );
          }
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          pendingTemplateLoadRef.current = null;
          setAllRows([]);
          setSummary(null);
          setComparison(null);
          handleError(requestError);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSettledQueryKey(reportQueryKey);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    clearError,
    handleError,
    selectedReport,
    selectedReportKey,
    labels.templateLoaded,
    runReport,
    reportQueryKey,
    reportRequest,
    validation,
    permissionsReady,
    canRunReports,
  ]);

  const groupedRows = useMemo(
    () =>
      buildLocalReportRows(
        pivotResult?.rows ?? filteredSourceRows,
        {
          groupBy: activeGroupBy,
          sortState,
          groupTotalLabel: labels.groupTotal,
          emptyGroupLabel: labels.emptyGroup,
        },
        reportColumns
      ),
    [
      filteredSourceRows,
      activeGroupBy,
      labels.emptyGroup,
      labels.groupTotal,
      pivotResult,
      reportColumns,
      sortState,
    ]
  );
  const calculatedSummary = useMemo(() => {
    const result = pivotResult
      ? calculateLocalSummary(
          {
            label: labels.groupTotal,
            values: {},
            ...(pivotResult.rows.some((row) => row.currency != null)
              ? { valuesByCurrency: {} }
              : {}),
          },
          pivotResult.rows.filter((row) => row.rowType !== 'subtotal'),
          reportColumns
        )
      : calculateLocalSummary(
          summary,
          filteredSourceRows.filter((row) => row.rowType !== 'subtotal'),
          selectedReport?.columns ?? []
        );
    return selectedReport?.key === 'customer-list' && result
      ? { ...result, homeCurrency: undefined }
      : result;
  }, [filteredSourceRows, pivotResult, selectedReport, summary, reportColumns, labels.groupTotal]);
  const { visibleReportColumns, visibleComparisonColumns } = useMemo(() => {
    const hiddenKeys = new Set(hiddenColumnKeys);
    return {
      visibleReportColumns: reportColumns.filter((column) => !hiddenKeys.has(column.key)),
      visibleComparisonColumns: comparisonColumns.filter((column) => !hiddenKeys.has(column.key)),
    };
  }, [reportColumns, comparisonColumns, hiddenColumnKeys]);
  const filteredRows = useMemo(
    () =>
      rowVisibility === 'totals'
        ? filteredSourceRows.length
          ? buildSummaryRows(visibleReportColumns, calculatedSummary, visibleTotals)
          : []
        : getReportVisibleRows(groupedRows, rowVisibility),
    [
      rowVisibility,
      filteredSourceRows.length,
      visibleReportColumns,
      calculatedSummary,
      groupedRows,
      visibleTotals,
    ]
  );
  const displayedSummary = rowVisibility === 'all' && !pivotResult ? calculatedSummary : null;
  const totalLocalPages = Math.ceil(filteredRows.length / ITEMS_PER_PAGE);
  const visibleRows = useMemo(
    () => filteredRows.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
    [filteredRows, currentPage]
  );
  const reportColumnLayoutKey = useMemo(
    () =>
      stableSerialize({
        reportQueryKey,
        search: debouncedSearch,
        filters: filterStates,
        groupBy: activeGroupBy,
        pivotBy,
        pivotAggregation,
        pivotRowMode,
        ranking,
        rowVisibility,
        columns: visibleReportColumns.map(({ key, label, type }) => [key, label, type]),
      }),
    [
      reportQueryKey,
      debouncedSearch,
      filterStates,
      activeGroupBy,
      pivotBy,
      pivotAggregation,
      pivotRowMode,
      ranking,
      rowVisibility,
      visibleReportColumns,
    ]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filterStates, groupBy, pivotBy, ranking, rowVisibility]);

  const hasDateError = Boolean(
    fieldErrors.startDate || fieldErrors.endDate || (startDate && endDate && startDate > endDate)
  );

  const visibleComparison = useMemo(() => {
    const available = getFilterParameters(comparisonYears);
    const filters = filterStates.filter((filter) =>
      available.some((parameter) => parameter.key === filter.key)
    );
    const filtered = filterComparisonRows(
      comparison,
      filters,
      debouncedSearch,
      comparisonColumns,
      ranking,
      visibleComparisonColumns,
      selectedReport?.key !== 'customer-list'
    );
    return filtered
      ? {
          ...filtered,
          data: filterReportTotalRows(
            getReportVisibleRows(filtered.data, rowVisibility),
            visibleTotals
          ),
        }
      : null;
  }, [
    comparison,
    comparisonColumns,
    visibleComparisonColumns,
    comparisonYears,
    debouncedSearch,
    filterStates,
    getFilterParameters,
    ranking,
    rowVisibility,
    selectedReport,
    visibleTotals,
  ]);
  const exportSections = useMemo(
    () =>
      buildExportSections(
        filteredRows,
        displayedSummary,
        visibleComparison,
        visibleReportColumns,
        visibleComparisonColumns,
        { title: labels.title, comparison: labels.comparison },
        comparisonYears.length > 0,
        visibleTotals
      ),
    [
      filteredRows,
      displayedSummary,
      visibleComparison,
      visibleReportColumns,
      visibleComparisonColumns,
      labels.title,
      labels.comparison,
      comparisonYears.length,
      visibleTotals,
    ]
  );
  const renderedComparisonRows = visibleComparison?.data ?? [];
  const comparisonTotalRows = renderedComparisonRows.filter(
    (row) => row.comparisonType === 'total'
  );
  const comparisonDetailRows = renderedComparisonRows.filter((row) => row.comparisonType === 'row');
  const comparisonPeriods = comparison
    ? {
        current: {
          label: labels.currentPeriod,
          range: formatComparisonDateRange(
            comparison.periods.current.startDate,
            comparison.periods.current.endDate
          ),
        },
        previous: {
          label: labels.previousPeriod,
          range: formatComparisonDateRange(
            activeComparisonYear
              ? toBackendDate(shiftIsoDateYear(startDate, activeComparisonYear))
              : comparison.periods.previous.startDate,
            activeComparisonYear
              ? toBackendDate(shiftIsoDateYear(endDate, activeComparisonYear))
              : comparison.periods.previous.endDate
          ),
        },
      }
    : null;

  const snapshotFilters = sanitizeReportTemplateFilters(
    {
      startDate: toBackendDate(startDate),
      endDate: toBackendDate(endDate),
      datePreset,
      customPeriodActive,
      sortBy: sortState?.key ?? '',
      sortDirection: sortState?.direction ?? '',
      activeComparisonYear,
      showAllComparisonYears,
      currency: currencyFilter,
      search: searchQuery,
      groupBy,
      filterBy: filterStates,
      pivotBy,
      pivotAggregation,
      pivotRowMode,
      ranking,
      hiddenColumnKeys,
      rowVisibility,
      comparison:
        comparisonYears.length > 0 ? { enabled: true, years: comparisonYears } : { enabled: false },
    },
    selectedReport
  );
  const templateFilters = { ...snapshotFilters };
  delete templateFilters.hiddenColumnKeys;

  /** Prepara la confirmacion de generacion de un archivo en el formato solicitado. */
  const handleGenerateSnapshot = (format: ReportSnapshotFormat) => {
    if (!permissionsReady || !canRunReports || !canCreateSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    setSnapshotName(selectedReport?.name ?? '');
    setPendingSnapshotFormat(format);
  };

  const handleViewGeneratedReports = () => {
    if (!permissionsReady || !canReadSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    setIsReportFilesOpen(true);
  };

  const handleConfirmSnapshot = async () => {
    if (!pendingSnapshotFormat || !selectedReport || !selectedSourceId) return;
    if (!permissionsReady || !canRunReports || !canCreateSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    const trimmedSnapshotName = snapshotName.trim();
    if (!trimmedSnapshotName) {
      toast.error(labels.reportFileName);
      return;
    }
    setSnapshotBusy(true);
    try {
      const snapshot = await createReportSnapshot({
        format: pendingSnapshotFormat,
        reportName: trimmedSnapshotName,
        reportKey: selectedReport.key,
        externalDbId: selectedSourceId,
        filters: snapshotFilters,
        visibleColumns: (comparisonYears.length
          ? visibleComparisonColumns
          : visibleReportColumns
        ).map((column) => column.key),
        sections: exportSections,
        numberFormat: columnPreference.numberFormat,
      });
      if (snapshotsScope.current !== templateScope) return;
      snapshotRevision.current += 1;
      requestedSnapshots.current.add(snapshot.id);
      setSnapshots((items) => [snapshot, ...items.filter((item) => item.id !== snapshot.id)]);
      toast.success(labels.reportFileRequested);
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.reportFileError);
    } finally {
      setSnapshotBusy(false);
      setPendingSnapshotFormat(null);
    }
  };

  const handleDownloadSnapshot = async (snapshot: ReportSnapshot) => {
    if (!permissionsReady || !canDownloadSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      const blob = await downloadReportSnapshot(snapshot.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = snapshot.fileName ?? `${snapshot.reportName}.${snapshot.format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.downloadError);
    }
  };

  const handleDeleteSnapshot = async (snapshot: ReportSnapshot) => {
    if (!permissionsReady || !canDeleteSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      await deleteReportSnapshot(snapshot.id);
      snapshotRevision.current += 1;
      requestedSnapshots.current.delete(snapshot.id);
      setSnapshots((current) => current.filter((item) => item.id !== snapshot.id));
      toast.success(labels.reportFileDeleted);
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.reportFileError);
    }
  };

  const handleSaveTemplate = async ({
    saveAsNew = false,
    skipDuplicateWarning = false,
  }: { saveAsNew?: boolean; skipDuplicateWarning?: boolean } = {}) => {
    if (!selectedReport || !selectedSourceId || !templateName.trim()) return;
    const shouldCreateNew = saveAsNew || !loadedTemplateId;
    if (
      !permissionsReady ||
      (shouldCreateNew ? !canCreateTemplates : !canUpdateTemplates)
    ) {
      toast.error(labels.permissionDenied);
      return;
    }
    setSavingTemplate(true);
    try {
      const normalizedName = templateName.trim().toLocaleLowerCase();
      const duplicateName = templates.some(
        (template) =>
          template.name.trim().toLocaleLowerCase() === normalizedName &&
          (shouldCreateNew || template.id !== loadedTemplateId)
      );
      if (duplicateName) {
        toast.error(labels.templateNameAlreadyExists);
        return;
      }
      const payload: CreateReportTemplatePayload = {
        name: templateName.trim(),
        module: 'reports',
        reportKey: selectedReport.key,
        externalDbId: selectedSourceId,
        filters: templateFilters,
      };
      const duplicateConfiguration =
        !skipDuplicateWarning && shouldCreateNew
          ? templates.find(
              (template) =>
                template.reportKey === payload.reportKey &&
                template.externalDbId === payload.externalDbId &&
                stableSerialize(template.filters) === stableSerialize(payload.filters)
            )
          : undefined;
      if (duplicateConfiguration) {
        setDuplicateTemplateWarning(duplicateConfiguration);
        setDuplicateSaveAsNew(saveAsNew);
        return;
      }
      const saved =
        !shouldCreateNew && loadedTemplateId
          ? await updateReportTemplate(loadedTemplateId, payload)
          : await createReportTemplate(payload);
      upsertTemplate(saved);
      void refreshTemplates();
      setLoadedTemplateId(saved.id);
      toast.success(labels.templateSaved);
      setTemplateName(saved.name);
      setIsSaveTemplateOpen(false);
      setSaveAsNewTemplate(false);
      setDuplicateTemplateWarning(null);
      setDuplicateSaveAsNew(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : labels.downloadError);
    } finally {
      setSavingTemplate(false);
    }
  };

  /** Restaura una configuracion guardada y su seleccion de fuente y reporte. */
  const applyTemplate = (template: ReportTemplate) => {
    clearCatalogError();
    setSelectedSourceId(template.externalDbId);
    setSelectedReportKey(template.reportKey);
    const filters = sanitizeReportTemplateFilters(template.filters, getTemplateReport(template));
    const configuration = restoreReportTemplateConfiguration(filters, initialRange);
    setDatePreset(configuration.datePreset);
    setCustomPeriodActive(configuration.customPeriodActive);
    setStartDate(configuration.startDate);
    setEndDate(configuration.endDate);
    setCurrencyFilter(
      typeof filters.currency === 'string' ? filters.currency : ALL_CURRENCIES_VALUE
    );
    setSearchQuery(typeof filters.search === 'string' ? filters.search : '');
    setGroupBy(configuration.groupBy);
    setFilterStates(configuration.filterBy);
    setRanking(configuration.ranking);
    setRowVisibility(configuration.rowVisibility);
    setComparisonTab(configuration.rowVisibility === 'totals' ? 'totals' : 'table');
    setPivotBy(configuration.pivotBy);
    setPivotAggregation(configuration.pivotAggregation);
    setPivotRowMode(configuration.pivotRowMode);
    setComparisonYears(configuration.comparisonYears);
    setShowAllComparisonYears(configuration.showAllComparisonYears);
    setActiveComparisonYear(configuration.activeComparisonYear);
    setSortState(configuration.sortState);
    setCurrentPage(1);
    setAllRows([]);
    setSummary(null);
    setComparison(null);
    setAvailableCurrencies([]);
    setAvailableComparisonYears([]);
    setComparisonYearsKnown(false);
    setFieldErrors({});
    clearError();
    setDatePresetRefreshKey((key) => key + 1);
    setTemplateName(template.name);
    setLoadedTemplateId(template.id);
    pendingTemplateLoadRef.current = template.id;
    setIsTemplateLoadOpen(false);
    setIsTemplatesListOpen(false);
  };

  const handleDeleteTemplate = async () => {
    if (!templateToDelete) return false;
    if (!permissionsReady || !canDeleteTemplates) {
      toast.error(labels.permissionDenied);
      return false;
    }
    try {
      await deleteReportTemplate(templateToDelete.id);
      removeTemplate(templateToDelete.id);
      if (loadedTemplateId === templateToDelete.id) {
        setLoadedTemplateId(null);
        setTemplateName('');
      }
      toast.success(labels.templateDeleted);
      setTemplateToDelete(null);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : labels.templateDeleteError);
      return false;
    }
  };

  const handlePrint = async () => {
    if (!selectedReport || !selectedSourceId) return;
    if (!permissionsReady || !canExportReports) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      await printReport(
        selectedReport,
        {
          externalDbId: selectedSourceId,
          currency: currencyFilter,
          filters: dateFilters.length
            ? {
                startDate: toBackendDate(startDate),
                endDate: toBackendDate(endDate),
              }
            : {},
          ...(comparisonYears.length > 0
            ? { comparison: { enabled: true, years: comparisonYears } }
            : {}),
        },
        (comparisonYears.length ? visibleComparisonColumns : visibleReportColumns).map(
          (column) => column.key
        ),
        exportSections,
        columnPreference.numberFormat
      );
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.downloadError);
    }
  };

  const getTemplateReportName = useCallback(
    (reportKey: string) =>
      reportAliases[reportKey]?.name ??
      reports.find((report) => report.key === reportKey)?.name ??
      reportKey,
    [reportAliases, reports]
  );

  /** Resuelve la etiqueta visible de un campo al presentar la configuracion guardada. */
  const getTemplateFieldLabel = useCallback(
    (template: Pick<ReportTemplate, 'reportKey' | 'externalDbId'>, key: string) =>
      getReportSummaryFieldLabel(
        key,
        getTemplateReport(template),
        reportAliases[template.reportKey],
        dataSources.find((source) => source.id === template.externalDbId)?.typeOfOrigin
      ),
    [dataSources, reportAliases, getTemplateReport]
  );

  /** Presenta la configuracion de una plantilla sin ejecutar el reporte. */
  const renderConfigurationSummary = useCallback(
    (template: Pick<ReportTemplate, 'reportKey' | 'filters' | 'externalDbId'>) => {
      const fields = [
        {
          label: labels.savedReport,
          value: getTemplateReport(template)?.name ?? getTemplateReportName(template.reportKey),
        },
        ...buildReportConfigurationSummary(
          template.filters,
          [],
          labels,
          (key) => getTemplateFieldLabel(template, key),
          getTemplateReport(template)
        ),
      ];

      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields
            .filter((field) => field.value.trim())
            .map((field) => (
              <DetailField key={field.label} label={field.label} value={field.value} />
            ))}
        </div>
      );
    },
    [getTemplateFieldLabel, getTemplateReportName, getTemplateReport, labels]
  );

  /** Cambia la fuente y descarta selecciones y resultados que pertenecen a la anterior. */
  const handleSourceChange = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    handleReportChange('');
    setReports([]);
    setReportsLoading(false);
    setLoading(false);
    clearError();
    clearCatalogError();
  };

  /** Consulta historicos solo al abrir el selector; reutiliza los del periodo aplicado mientras no cambie. */
  const loadComparisonYears = useCallback(
    async (
      startDateInput: string,
      endDateInput: string,
      signal?: AbortSignal
    ): Promise<number[]> => {
      const start = toIsoDateFromDisplay(startDateInput);
      const end = toIsoDateFromDisplay(endDateInput);
      if (!selectedReport || !selectedSourceId || !start || !end) return [];
      const response = await fetchReportComparisonYears(
        selectedReport,
        {
          externalDbId: selectedSourceId,
          currency: currencyFilter,
          filters: { startDate: toBackendDate(start), endDate: toBackendDate(end) },
        },
        signal
      );
      const years = response.availableYears;
      if (!signal?.aborted && start === startDate && end === endDate) {
        setAvailableComparisonYears(years);
        setComparisonYearsKnown(true);
      }
      return years;
    },
    [currencyFilter, endDate, selectedReport, selectedSourceId, startDate]
  );

  // Si las fechas salen del año actual (se cambian fuera del modal, con un período predefinido o
  // al cargar una plantilla), la comparación ya no aplica: se descarta en vez de dejar años
  // seleccionados que el modal no puede mostrar ni aplicar.
  const comparisonYearsCount = comparisonYears.length;
  useEffect(() => {
    if (comparisonYearsCount === 0) return;
    if (isCurrentYearDateRange(toDisplayDate(startDate), toDisplayDate(endDate))) return;
    setComparisonYears([]);
    setComparison(null);
    setActiveComparisonYear(null);
    setShowAllComparisonYears(false);
  }, [startDate, endDate, comparisonYearsCount]);
  /** Cambia el reporte y reinicia sus opciones dependientes. */
  const handleReportChange = (reportKey: string) => {
    clearError();
    setLoading(false);
    setSelectedReportKey(reportKey);
    setAllRows([]);
    setLoadedTemplateId(null);
    setTemplateName('');
    pendingTemplateLoadRef.current = null;
    setComparisonYearsKnown(false);
    setComparisonTab('table');
    setSummary(null);
    setComparison(null);
    setActiveComparisonYear(null);
    setShowAllComparisonYears(false);
    setGroupBy([]);
    setPivotBy('');
    setPivotAggregation('sum');
    setPivotRowMode('detail');
    setDatePreset('');
    setCustomPeriodActive(false);
    setComparisonYears([]);
    setCurrencyFilter(ALL_CURRENCIES_VALUE);
    setAvailableComparisonYears([]);
    setAvailableCurrencies([]);
    setFilterStates([]);
    setRanking(DEFAULT_REPORT_RANKING);
    setHiddenColumnKeys([]);
    setRowVisibility('all');
    setCurrentPage(1);
    setSortState(null);
  };

  /** Aplica un periodo predefinido o vuelve a la seleccion manual. */
  const handleDatePresetChange = (value: string) => {
    if (value === '__none__') {
      setStartDate(initialRange.startDate);
      setEndDate(initialRange.endDate);
      setDatePreset('');
      setCustomPeriodActive(false);
      return;
    }

    const nextPreset = value as DatePresetKey;
    const nextRange = getDateRangeForPreset(nextPreset);
    setCustomPeriodActive(false);
    setDatePreset(nextPreset);
    setStartDate(nextRange.startDate);
    setEndDate(nextRange.endDate);
    setCurrentPage(1);
  };

  /** Actualiza una fecha y sincroniza el estado del periodo manual. */
  const handleDateInputChange = (field: 'start' | 'end', value: string) => {
    const nextStart = field === 'start' ? value : startDate;
    const nextEnd = field === 'end' ? value : endDate;

    if (!nextStart || !nextEnd || nextStart > nextEnd) return;

    setCustomPeriodActive(false);
    setDatePreset('');
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setCurrentPage(1);
  };

  /** Restablece la configuracion de filtros de la vista. */
  const handleClearFilters = () => {
    setStartDate(initialRange.startDate);
    setEndDate(initialRange.endDate);
    setDatePreset('');
    setCustomPeriodActive(false);
    setDatePresetRefreshKey((currentKey) => currentKey + 1);
    setGroupBy([]);
    setPivotBy('');
    setPivotAggregation('sum');
    setPivotRowMode('detail');
    setFilterStates([]);
    setRanking(DEFAULT_REPORT_RANKING);
    setHiddenColumnKeys([]);
    columnPreference.save([]);
    setRowVisibility('all');
    setSearchQuery('');
    setComparisonYears([]);
    setComparison(null);
    setActiveComparisonYear(null);
    setShowAllComparisonYears(false);
    setCurrencyFilter(ALL_CURRENCIES_VALUE);
    setSortState(null);
    setCurrentPage(1);
  };

  /** Confirma de forma conjunta fechas, agrupaciones y filtros del editor avanzado. */
  const handleAdvancedFiltersApply = (value: ReportAdvancedFiltersValue) => {
    if (value.customPeriodActive) {
      setCustomPeriodActive(true);
      setDatePreset('');
      setStartDate(toIsoDateFromDisplay(value.startDateInput));
      setEndDate(toIsoDateFromDisplay(value.endDateInput));
    } else if (value.datePreset) {
      handleDatePresetChange(value.datePreset);
    } else {
      handleDatePresetChange('__none__');
    }
    setGroupBy(value.groupBy);
    setFilterStates(value.filters);
    setRanking(value.ranking ?? DEFAULT_REPORT_RANKING);
    setHiddenColumnKeys(value.hiddenColumnKeys ?? []);
    columnPreference.save(value.hiddenColumnKeys ?? []);
    setPivotBy(value.pivot.key);
    setPivotAggregation(value.pivot.aggregation);
    setPivotRowMode(value.pivot.rowMode);
    setComparisonYears(value.comparisonYears);
    const hasComparisonYears = value.comparisonYears.length > 0;
    setComparisonTab(rowVisibility === 'totals' ? 'totals' : 'table');
    if (hasComparisonYears && rowVisibility === 'subtotals') setRowVisibility('all');
    setShowAllComparisonYears(hasComparisonYears);
    if (hasComparisonYears) setActiveComparisonYear(null);
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    datePreset ||
    customPeriodActive ||
    groupBy.length > 0 ||
    pivotBy ||
    filterStates.length > 0 ||
    ranking.mode !== 'none' ||
    hiddenColumnKeys.length > 0 ||
    rowVisibility !== 'all' ||
    comparisonYears.length > 0 ||
    sortState
  );

  const getDraftColumns = useCallback(
    (groups: ReportSortState[], pivot: ReportPivotFilterValue, years: number[]) => {
      if (years.length)
        return buildComparisonColumns(
          selectedReport,
          comparison,
          {
            comparison: labels.comparison,
            currentPeriod: labels.currentPeriod,
            previousPeriod: labels.previousPeriod,
            change: labels.change,
            changePercent: labels.changePercent,
          },
          currencyFormatter,
          undefined,
          years
        );
      const activeGroups = getReportActiveGroups(groups, pivot);
      const columns = buildReportColumns(
        selectedReport,
        activeGroups,
        currencyFormatter,
        allRows.some((row) => row.currency != null)
      );
      if (!pivot.key || !selectedReport) return columns;
      const parameter = selectedReport.parameters?.find((item) => item.key === pivot.key);
      if (!parameter) return columns;
      const result = buildPivotReport(
        allRows.filter((row) => row.rowType !== 'subtotal'),
        { key: pivot.key, label: parameter.name },
        getPivotRowDimensions(activeGroups, pivot.rowMode),
        selectedReport.columns ?? [],
        labels.emptyGroup,
        labels.groupTotal,
        pivot.aggregation,
        false,
        currencyFormatter
      );
      return [
        ...columns.filter((column) => column.key.startsWith(REPORT_GROUP_COLUMN_PREFIX)),
        ...result.columns,
      ];
    },
    [
      selectedReport,
      comparison,
      currencyFormatter,
      allRows,
      getPivotRowDimensions,
      labels.comparison,
      labels.currentPeriod,
      labels.previousPeriod,
      labels.change,
      labels.changePercent,
      labels.emptyGroup,
      labels.groupTotal,
    ]
  );

  const filterActions = (
    <div className="flex items-center gap-2">
      <ReportAdvancedFilters
        value={{
          startDateInput: toDisplayDate(startDate),
          endDateInput: toDisplayDate(endDate),
          datePreset,
          customPeriodActive,
          groupBy,
          filters: filterStates,
          ranking,
          hiddenColumnKeys,
          comparisonYears,
          pivot: { key: pivotBy, aggregation: pivotAggregation, rowMode: pivotRowMode },
        }}
        triggerLabel={labels.advancedFilters}
        onApply={handleAdvancedFiltersApply}
        dateFilters={dateFilters}
        canComparePreviousYear={canComparePreviousYear}
        availableComparisonYears={availableComparisonYears}
        comparisonYearsKnown={comparisonYearsKnown}
        defaultRange={{
          start: toDisplayDate(initialRange.startDate),
          end: toDisplayDate(initialRange.endDate),
        }}
        loadComparisonYears={loadComparisonYears}
        parameters={groupingOptions}
        pivotOptions={pivotOptions}
        columns={reportColumns}
        getColumns={getDraftColumns}
        getFilterParameters={getFilterParameters}
        getFilterValues={(key, years) => {
          return getReportFilterValues(
            years.length ? [...allRows, ...(comparison?.data ?? [])] : allRows,
            key
          );
        }}
        datePresetOptions={getAvailableDatePresetKeys().map((preset) => ({
          value: preset,
          label: labels.datePresets[preset],
        }))}
        datePresetPlaceholder={labels.datePresetPlaceholder}
        datePresetClear={labels.datePresetClear}
        dateLabels={{
          start: labels.startDate,
          end: labels.endDate,
          period: labels.datePreset,
        }}
        labels={{
          title: labels.advancedFilters,
          description: labels.advancedFiltersDescription,
          timeTitle: labels.timeFiltersTitle,
          timeDescription: labels.timeFiltersDescription,
          groupingTitle: labels.groupingTitle,
          groupingDescription: labels.groupingDescription,
          filtersTitle: labels.filtersTitle,
          filtersDescription: labels.filtersDescription,
          groupBy: labels.groupBy,
          filterBy: labels.filterBy,
          boolTrue: commonLabels.boolTrue,
          boolFalse: commonLabels.boolFalse,
          filterValuePlaceholder: labels.filterValuePlaceholder,
          filterValueUndefined: labels.filterValueUndefined,
          filterOperatorLabel: labels.filterOperatorLabel,
          filterValueLabel: labels.filterValueLabel,
          filterValueStartLabel: labels.filterValueStartLabel,
          filterValueEndLabel: labels.filterValueEndLabel,
          dateInputPlaceholder: labels.dateInputPlaceholder,
          groupingLevel: labels.groupingLevel,
          moveGroupingUp: labels.moveGroupingUp,
          moveGroupingDown: labels.moveGroupingDown,
          groupingDisabledByPivot: labels.groupingDisabledByPivot,
          groupingPivotDimension: labels.groupingPivotDimension,
          addGrouping: labels.addGrouping,
          addFilter: labels.addFilter,
          remove: labels.remove,
          applyFilters: labels.applyFilters,
          cancel: commonLabels.cancel,
          pivotBy: labels.pivotBy,
          pivotDescription: labels.pivotDescription,
          columnVisibilityDescription: labels.columnVisibilityDescription,
          pivotNone: labels.pivotNone,
          pivotAggregation: labels.pivotAggregation,
          pivotAggregations: labels.pivotAggregations,
          pivotRowMode: labels.pivotRowMode,
          pivotRowModes: labels.pivotRowModes,
          comparisonYearsLoading: labels.comparisonYearsLoading,
          comparisonYearsNone: labels.comparisonYearsNone,
          comparisonYearsSelect: labels.comparisonYearsSelect,
          comparisonYearsSelectAll: labels.comparisonYearsSelectAll,
          comparisonYearsClear: labels.comparisonYearsClear,
          selectionSearchLabel: labels.selectionSearchLabel,
          comparisonYearsSearchPlaceholder: labels.comparisonYearsSearchPlaceholder,
          columnVisibilitySearchPlaceholder: labels.columnVisibilitySearchPlaceholder,
          selectionSearchNoResults: labels.selectionSearchNoResults,
          selectionSearchClearLabel: commonLabels.ariaLabels.clearSearch,
          operators: labels.filterOperators,
        }}
        disabled={!selectedSourceId || !selectedReportKey || loading}
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <ActionButton
            variant="outline"
            color="danger"
            icon={<FilterX />}
            onClick={handleClearFilters}
            disabled={loading || !hasActiveFilters}
            aria-label={labels.clearFilters}
          />
        </TooltipTrigger>
        <TooltipContent side="top">{labels.clearFilters}</TooltipContent>
      </Tooltip>
    </div>
  );

  return (
    <div className="flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup
        title={labels.title}
        description={labels.description}
        Icon={Icon}
        action={
          <DropdownMenu open={isActionsMenuOpen} onOpenChange={setIsActionsMenuOpen}>
            <DropdownMenuTrigger asChild onPointerDownCapture={(event) => event.stopPropagation()}>
              <ActionButton
                responsive
                variant="primary"
                icon={<ListPlus />}
                aria-label={labels.actionsMenu}
                onClick={() => setIsActionsMenuOpen((open) => !open)}
              >
                {labels.actionsMenu}
              </ActionButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="bottom"
              align="end"
              sideOffset={8}
              className="w-64 text-[13px]"
            >
              <DropdownMenuLabel>{labels.reportsMenu}</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={!permissionsReady || !canReadSnapshots}
                onSelect={handleViewGeneratedReports}
              >
                <Archive className="size-4 stroke-[1.5]" />
                {labels.viewGeneratedReports}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  className="gap-2 text-[13px]"
                  disabled={
                    reportActionsDisabled ||
                    snapshotBusy ||
                    !permissionsReady ||
                    !canRunReports ||
                    !canCreateSnapshots
                  }
                >
                  <FileDown className="size-4 stroke-[1.5]" />
                  {labels.saveAs}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40 text-[13px]">
                  <DropdownMenuLabel>{labels.reportFileFormat}</DropdownMenuLabel>
                  <DropdownMenuItem
                    disabled={!permissionsReady || !canRunReports || !canCreateSnapshots}
                    onSelect={() => handleGenerateSnapshot('pdf')}
                  >
                    <FileText className="size-4 stroke-[1.5]" />
                    {labels.reportFileFormatPdf}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!permissionsReady || !canRunReports || !canCreateSnapshots}
                    onSelect={() => handleGenerateSnapshot('xlsx')}
                  >
                    <FileSpreadsheet className="size-4 stroke-[1.5]" />
                    {labels.reportFileFormatExcel}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem
                disabled={reportActionsDisabled || !permissionsReady || !canExportReports}
                onSelect={() => void handlePrint()}
              >
                <Printer className="size-4 stroke-[1.5]" />
                {labels.printReport}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <ColumnSizingMenu labels={commonLabels} disabled={!visibleReportColumns.length} />
              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  className="gap-2 text-[13px]"
                  disabled={columnPreference.numberFormatDisabled}
                >
                  {labels.numberFormat}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-56 text-[13px]">
                  <DropdownMenuRadioGroup value={columnPreference.numberFormat}>
                    {reportNumberFormats.map((format) => (
                      <DropdownMenuRadioItem
                        key={format}
                        value={format}
                        onSelect={() => void columnPreference.saveNumberFormat(format)}
                      >
                        {labels.numberFormats[format]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2 text-[13px]">
                  <Sigma className="size-4 stroke-[1.5]" />
                  {labels.totalsMenu}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48 text-[13px]">
                  <DropdownMenuLabel>{labels.showTotals}</DropdownMenuLabel>
                  {Object.entries(labels.totalOptions).map(([key, label]) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      className="text-[13px]"
                      indicatorPosition="right"
                      checked={visibleTotals.includes(key as ReportTotalKind)}
                      onSelect={(event) => event.preventDefault()}
                      onCheckedChange={(checked) => {
                        setVisibleTotals((current) =>
                          checked
                            ? [...current, key as ReportTotalKind]
                            : current.filter((kind) => kind !== key)
                        );
                        setComparisonTab('table');
                      }}
                    >
                      <span className="w-4 shrink-0 text-center" aria-hidden="true">
                        {getCurrencySymbol(key === 'consolidated' ? 'CRC' : key)}
                      </span>
                      {label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem
                disabled={
                  rowVisibility !== 'subtotals' &&
                  (loading ||
                    comparisonYears.length > 0 ||
                    !groupedRows.some((row) => row.rowType === 'subtotal'))
                }
                onSelect={() => {
                  setRowVisibility(rowVisibility === 'subtotals' ? 'all' : 'subtotals');
                  setComparisonTab('table');
                  setCurrentPage(1);
                }}
              >
                {rowVisibility === 'subtotals' ? (
                  <Rows3 className="size-4 stroke-[1.5]" />
                ) : (
                  <ListCollapse className="size-4 stroke-[1.5]" />
                )}
                {rowVisibility === 'subtotals'
                  ? labels.rowVisibilityDetailed
                  : labels.rowVisibilitySummary}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{labels.templates}</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={!permissionsReady || !canReadTemplates}
                onSelect={() => setIsTemplatesListOpen(true)}
              >
                <Files className="size-4 stroke-[1.5]" />
                {labels.viewSavedTemplates}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={
                  reportActionsDisabled || !permissionsReady || !canCreateTemplates
                }
                onSelect={() => {
                  setTemplateName('');
                  setSaveAsNewTemplate(true);
                  setIsSaveTemplateOpen(true);
                }}
              >
                <FilePlus2 className="size-4 stroke-[1.5]" />
                {labels.createTemplateFromCurrent}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      {selectedReport && permissionsReady && !canRunReports ? (
        <p role="alert" className="text-sm text-destructive">
          {labels.reportRunPermissionRequired}
        </p>
      ) : null}

      <Dialog open={isReportFilesOpen} onOpenChange={setIsReportFilesOpen}>
        <ReportDialogContent
          title={labels.reportFiles}
          description={labels.viewGeneratedReports}
          icon={Archive}
        >
          <div className="overflow-x-auto">
            <ReportFilesList
              snapshots={snapshots}
              loading={snapshotsLoading}
              onDownload={(snapshot) => void handleDownloadSnapshot(snapshot)}
              onDelete={(snapshot) => void handleDeleteSnapshot(snapshot)}
              canDownload={canDownloadSnapshots}
              canDelete={canDeleteSnapshots}
              labels={{
                loading: labels.loading,
                empty: labels.noReportFiles,
                name: labels.savedReport,
                format: labels.reportFileFormat,
                date: labels.reportFileDate,
                status: labels.reportFileStatus,
                actions: labels.reportFileActions,
                formatExcel: labels.reportFileFormatExcel,
                formatPdf: labels.reportFileFormatPdf,
                pending: labels.reportFilePending,
                completed: labels.reportFileCompleted,
                failed: labels.reportFileFailed,
                failureDetails: labels.reportFileFailureDetails,
                download: labels.reportFileDownload,
                preview: labels.reportFilePreview,
                remove: labels.reportFileDelete,
                pagination: {
                  ariaLabel: labels.reportFilesPagination,
                  previousText: commonLabels.previous,
                  nextText: commonLabels.next,
                  goToPageText: commonLabels.ariaLabels.goToPage,
                },
                previewDialog: {
                  title: labels.reportFilePreviewTitle,
                  loading: labels.reportFilePreviewLoading,
                  error: labels.reportFilePreviewError,
                  empty: labels.reportFilePreviewEmpty,
                  truncated: labels.reportFilePreviewTruncated,
                  download: labels.reportFileDownload,
                  close: labels.reportFilePreviewClose,
                },
              }}
            />
          </div>
          <ModalFooter primaryText={labels.close} onPrimary={() => setIsReportFilesOpen(false)} />
        </ReportDialogContent>
      </Dialog>

      <ReportTemplateDialog
        open={pendingSnapshotFormat !== null}
        onOpenChange={(open) => {
          if (!open && !snapshotBusy) setPendingSnapshotFormat(null);
        }}
        title={labels.generateFileTitle}
        description={labels.generateFileDescription}
        icon={FileDown}
        configurationTitle={labels.savedConfiguration}
        configuration={renderConfigurationSummary({
          externalDbId: selectedSourceId,
          reportKey: selectedReportKey,
          filters: templateFilters,
        })}
        footer={{
          secondaryText: commonLabels.cancel,
          onSecondary: () => setPendingSnapshotFormat(null),
          secondaryDisabled: snapshotBusy,
          primaryText: labels.confirmGenerateFile,
          onPrimary: () => void handleConfirmSnapshot(),
          primaryDisabled:
            snapshotBusy ||
            !snapshotName.trim() ||
            !permissionsReady ||
            !canRunReports ||
            !canCreateSnapshots,
          primaryLoading: snapshotBusy,
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-snapshot-name`}>{labels.reportFileName}</Label>
            <Input
              id={`${idPrefix}-snapshot-name`}
              value={snapshotName}
              onChange={(event) => setSnapshotName(event.target.value)}
              placeholder={labels.reportFileName}
              maxLength={120}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium leading-none">{labels.reportFileFormat}</p>
            <p className="text-sm">
              {pendingSnapshotFormat === 'xlsx'
                ? labels.reportFileFormatExcel
                : labels.reportFileFormatPdf}
            </p>
          </div>
        </div>
      </ReportTemplateDialog>

      <ReportTemplatesList
        open={isTemplatesListOpen}
        onOpenChange={setIsTemplatesListOpen}
        templates={templates}
        loading={templatesLoading}
        error={templatesError}
        onRetry={() => void refreshTemplates()}
        idPrefix={idPrefix}
        clearSearchLabel={commonLabels.ariaLabels.clearSearch}
        labels={labels}
        getReportName={getTemplateReportName}
        renderSummary={renderConfigurationSummary}
        onLoad={(template) => {
          setPendingTemplate(template);
          setIsTemplateLoadOpen(true);
        }}
        onDelete={setTemplateToDelete}
        canDelete={canDeleteTemplates}
      />

      <ReportTemplateDialog
        open={isSaveTemplateOpen}
        onOpenChange={(open) => {
          setIsSaveTemplateOpen(open);
          if (!open) setSaveAsNewTemplate(false);
        }}
        title={labels.saveTemplateTitle}
        description={labels.saveTemplateDescription}
        icon={FilePlus2}
        configurationTitle={labels.savedConfiguration}
        configuration={renderConfigurationSummary({
          externalDbId: selectedSourceId,
          reportKey: selectedReportKey,
          filters: templateFilters,
        })}
        footer={{
          secondaryText: commonLabels.cancel,
          onSecondary: () => setIsSaveTemplateOpen(false),
          primaryText:
            loadedTemplateId && !saveAsNewTemplate ? labels.overwriteTemplate : labels.saveTemplate,
          onPrimary: () => void handleSaveTemplate({ saveAsNew: saveAsNewTemplate }),
          primaryDisabled:
            savingTemplate ||
            !templateName.trim() ||
            !permissionsReady ||
            !canSaveCurrentTemplate,
          primaryLoading: savingTemplate,
          extraButton:
            loadedTemplateId && !saveAsNewTemplate
              ? {
                  text: labels.saveAsNewTemplate,
                  onClick: () => void handleSaveTemplate({ saveAsNew: true }),
                  disabled:
                    savingTemplate ||
                    !templateName.trim() ||
                    !permissionsReady ||
                    !canCreateTemplates,
                }
              : undefined,
        }}
      >
        <Label htmlFor={`${idPrefix}-template-name`}>{labels.templateName}</Label>
        <Input
          id={`${idPrefix}-template-name`}
          value={templateName}
          onChange={(event) => setTemplateName(event.target.value)}
          placeholder={labels.templateNamePlaceholder}
          autoFocus
        />
      </ReportTemplateDialog>

      <Dialog
        open={duplicateTemplateWarning !== null}
        onOpenChange={(open) => {
          if (!open) setDuplicateTemplateWarning(null);
        }}
      >
        <ReportDialogContent
          title={labels.duplicateTemplateTitle}
          description={labels.duplicateTemplateDescription}
          icon={FilePlus2}
        >
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm font-medium">
            {duplicateTemplateWarning?.name}
          </p>
          <ModalFooter
            secondaryText={commonLabels.cancel}
            onSecondary={() => setDuplicateTemplateWarning(null)}
            primaryText={labels.saveWithDifferentName}
            onPrimary={() =>
              void handleSaveTemplate({
                saveAsNew: duplicateSaveAsNew,
                skipDuplicateWarning: true,
              })
            }
            primaryLoading={savingTemplate}
            primaryDisabled={
              savingTemplate || !permissionsReady || !canCreateTemplates
            }
          />
        </ReportDialogContent>
      </Dialog>

      <ReportTemplateDialog
        open={isTemplateLoadOpen}
        onOpenChange={setIsTemplateLoadOpen}
        title={labels.loadTemplate}
        description={pendingTemplate?.name ?? ''}
        icon={FileInput}
        configurationTitle={labels.savedConfiguration}
        configuration={pendingTemplate ? renderConfigurationSummary(pendingTemplate) : null}
        footer={{
          secondaryText: commonLabels.cancel,
          onSecondary: () => setIsTemplateLoadOpen(false),
          primaryText: labels.confirmLoadTemplate,
          onPrimary: () => {
            if (pendingTemplate) applyTemplate(pendingTemplate);
          },
          primaryDisabled: !pendingTemplate || !getTemplateReport(pendingTemplate),
        }}
      />

      <ConfirmModal
        open={templateToDelete !== null && permissionsReady && canDeleteTemplates}
        onOpenChange={(open) => {
          if (!open) setTemplateToDelete(null);
        }}
        title={
          templateToDelete
            ? `${labels.deleteTemplateTitle}: ${templateToDelete.name}`
            : labels.deleteTemplateTitle
        }
        intent={ConfirmModalIntent.Delete}
        confirmText={labels.confirmDeleteTemplate}
        cancelText={commonLabels.cancel}
        onConfirm={handleDeleteTemplate}
      />

      <Card
        className={`flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-x-hidden p-4 ${comparisonYears.length > 0 ? 'overflow-y-auto' : 'overflow-hidden'}`}
      >
        <ReportControls
          id={`${idPrefix}-controls`}
          title={selectedReport?.name}
          showText={labels.showControls}
          hideText={labels.hideControls}
        >
          <div className="flex flex-col gap-4">
            <ReportSelector
              dataSources={dataSources}
              selectedSourceId={selectedSourceId}
              selectedReportKey={selectedReportKey}
              reports={reports}
              labels={{
                ...labels,
                sourcePlaceholder:
                  !dataSourcesLoading && dataSources.length === 0
                    ? labels.noEligibleSources
                    : labels.sourcePlaceholder,
              }}
              onSourceChange={handleSourceChange}
              onReportChange={handleReportChange}
              disabled={
                dataSourcesLoading ||
                reportsLoading ||
                dataSources.length === 0 ||
                !permissionsReady ||
                !canReadReports
              }
            />

            {(fieldErrors.sourceId || fieldErrors.reportKey) && (
              <p className="text-sm text-destructive">
                {fieldErrors.sourceId ?? fieldErrors.reportKey}
              </p>
            )}

            <div className="space-y-1">
              <SubseccionTitleGroup
                title={labels.selectFilters}
                ordinal={3}
                action={filterActions}
              />
              <div
                className={`grid items-end gap-3 ${
                  dateFilters.length > 0
                    ? 'min-[1281px]:grid-cols-[minmax(11rem,0.8fr)_minmax(11rem,1fr)_minmax(11rem,1fr)_minmax(16rem,4fr)]'
                    : ''
                }`}
              >
                {dateFilters.length > 0 && (
                  <div className="min-w-0 space-y-2 min-[1281px]:col-span-3">
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                      <div className="col-span-2 min-w-0 space-y-1 md:col-span-1">
                        <Label htmlFor={`${idPrefix}-date-preset`}>{labels.datePreset}</Label>
                        <Select
                          value={datePreset || '__none__'}
                          onValueChange={handleDatePresetChange}
                          disabled={!selectedSourceId || !selectedReportKey || loading}
                        >
                          <SelectTrigger id={`${idPrefix}-date-preset`}>
                            <SelectValue placeholder={labels.datePresetPlaceholder} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">{labels.datePresetClear}</SelectItem>
                            {getAvailableDatePresetKeys().map((preset) => (
                              <SelectItem key={preset} value={preset}>
                                {labels.datePresets[preset]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <ReportDateField
                        id={`${idPrefix}-start-date`}
                        label={labels.startDate}
                        value={startDate}
                        placeholder={labels.dateInputPlaceholder}
                        onChange={value => handleDateInputChange('start', value)}
                        disabled={!selectedSourceId || !selectedReportKey || loading || Boolean(datePreset)}
                      />
                      <ReportDateField
                        id={`${idPrefix}-end-date`}
                        label={labels.endDate}
                        value={endDate}
                        placeholder={labels.dateInputPlaceholder}
                        onChange={value => handleDateInputChange('end', value)}
                        disabled={!selectedSourceId || !selectedReportKey || loading || Boolean(datePreset)}
                      />
                    </div>
                  </div>
                )}
                <div
                  className={`grid min-w-0 items-end gap-3 ${
                    availableCurrencies.length > 0
                      ? 'min-[480px]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]'
                      : ''
                  } ${
                    dateFilters.length > 0
                      ? 'min-[1281px]:col-start-4 min-[1281px]:row-start-1'
                      : ''
                  }`}
                >
                  {availableCurrencies.length > 0 && (
                    <CurrencySelector
                      options={availableCurrencies}
                      value={currencyFilter}
                      label={labels.currency}
                      allLabel={labels.allCurrencies}
                      className="w-full"
                      disabled={loading || !selectedSourceId || !selectedReportKey}
                      onChange={(value) => {
                        setCurrencyFilter(value);
                        setCurrentPage(1);
                      }}
                    />
                  )}
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${idPrefix}-search`}>{commonLabels.search}</Label>
                    <SearchInput
                      id={`${idPrefix}-search`}
                      placeholder={labels.searchPlaceholder}
                      ariaLabel={commonLabels.search}
                      clearAriaLabel={commonLabels.ariaLabels.clearSearch}
                      value={searchQuery}
                      onChange={setSearchQuery}
                      disabled={loading || allRows.length === 0}
                      className="w-full min-w-0"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ReportControls>

        {comparisonYears.length > 0 &&
          (comparisonTotalRows.length > 0 || loading) &&
          comparisonPeriods && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                <div>
                  <p className="text-sm font-medium">{labels.comparisonYear}</p>
                  <p className="text-xs text-muted-foreground">
                    {labels.comparisonYearDescription}
                  </p>
                </div>
                <div className="flex max-w-full items-center gap-1 overflow-x-auto">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={labels.comparisonPreviousYear}
                    disabled={
                      activeComparisonYear === null ||
                      comparisonYears.indexOf(activeComparisonYear) <= 0
                    }
                    onClick={() => {
                      if (activeComparisonYear === null) return;
                      const index = comparisonYears.indexOf(activeComparisonYear);
                      if (index > 0) setActiveComparisonYear(comparisonYears[index - 1]);
                    }}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Select
                    value={
                      shouldShowAllComparisonYears
                        ? 'all'
                        : activeComparisonYear
                          ? String(activeComparisonYear)
                          : ''
                    }
                    onValueChange={(value) => {
                      if (value === 'all') {
                        setShowAllComparisonYears(true);
                        setActiveComparisonYear(null);
                      } else {
                        setShowAllComparisonYears(false);
                        setActiveComparisonYear(Number(value));
                      }
                    }}
                  >
                    <SelectTrigger
                      className="h-9 w-64 max-w-full sm:w-72"
                      aria-label={labels.comparisonYear}
                    >
                      <SelectValue placeholder={labels.comparisonYearPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{labels.comparisonAllYears}</SelectItem>
                      {comparisonYears.map((year) => (
                        <SelectItem key={year} value={String(year)}>
                          {labels.comparisonSamePeriod(year)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={labels.comparisonNextYear}
                    disabled={
                      activeComparisonYear === null ||
                      comparisonYears.indexOf(activeComparisonYear) >= comparisonYears.length - 1
                    }
                    onClick={() => {
                      if (activeComparisonYear === null) return;
                      const index = comparisonYears.indexOf(activeComparisonYear);
                      if (index < comparisonYears.length - 1)
                        setActiveComparisonYear(comparisonYears[index + 1]);
                    }}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="flex gap-1 rounded-lg border bg-muted/30 p-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={comparisonTab === 'table'}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    comparisonTab === 'table'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  onClick={() => setComparisonTab('table')}
                >
                  {labels.comparisonByRows}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={comparisonTab === 'totals'}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    comparisonTab === 'totals'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  onClick={() => setComparisonTab('totals')}
                >
                  {labels.comparisonTotals}
                </button>
              </div>
              {comparisonTab === 'totals' && (
                <div className="min-w-0">
                  <ReportComparisonTotals
                    title={labels.comparison}
                    columns={visibleComparisonColumns}
                    rows={comparisonTotalRows}
                    currencyLabel={labels.currency}
                    periods={comparisonPeriods}
                    loading={loading}
                    loadingText={labels.loading}
                  />
                </div>
              )}
            </div>
          )}

        {comparisonYears.length === 0 && (
          <div className="report-print-area flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden">
            <div className="report-print-header">
              <h1>{selectedReport?.name ?? labels.title}</h1>
              <p>{labels.description}</p>
            </div>
            <div className="report-print-meta">
              <p>
                <strong>{labels.startDate}:</strong> {toDisplayDate(startDate) || '-'}{' '}
                <strong>{labels.endDate}:</strong> {toDisplayDate(endDate) || '-'}
              </p>
              <p>
                <strong>{labels.currency}:</strong>{' '}
                {currencyFilter === ALL_CURRENCIES_VALUE
                  ? labels.allCurrencies
                  : currencyFilter || labels.allCurrencies}
              </p>
              {groupBy.length > 0 && (
                <p>
                  <strong>{labels.groupBy}:</strong>{' '}
                  {groupBy
                    .map(
                      (group) =>
                        groupingOptions.find((option) => option.key === group.key)?.name ??
                        group.key
                    )
                    .join(', ')}
                </p>
              )}
              {pivotBy && (
                <p>
                  <strong>{labels.pivotBy}:</strong>{' '}
                  {groupingOptions.find((option) => option.key === pivotBy)?.name ?? pivotBy}
                </p>
              )}
              {filterStates.length > 0 && (
                <p>
                  <strong>{labels.filtersTitle}:</strong>{' '}
                  {filterStates
                    .map(
                      (filter) =>
                        `${filter.key} ${labels.filterOperators[filter.operator]}${isEmptyFilterOperator(filter.operator) ? '' : ` ${filter.value}`}`
                    )
                    .join('; ')}
                </p>
              )}
            </div>
            <div className="report-table-scroll flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="report-screen-only flex min-h-0 flex-1 flex-col">
                <ReportResults
                  error={error}
                  selected={Boolean(selectedSourceId && selectedReportKey)}
                  hasDateError={hasDateError}
                  rowCount={allRows.length}
                  filteredRowCount={filteredRows.length}
                  columns={visibleReportColumns}
                  layoutKey={reportColumnLayoutKey}
                  rows={visibleRows}
                  summary={displayedSummary}
                  visibleTotals={visibleTotals}
                  loading={loading}
                  emptyText={labels.noResults}
                  initialStateText={labels.initialState}
                  loadingText={labels.loading}
                  resultsCountText={labels.resultsCount}
                  boolLabels={{ true: commonLabels.boolTrue, false: commonLabels.boolFalse }}
                  sortLabels={{
                    ascending: commonLabels.ariaLabels.sortAscending,
                    descending: commonLabels.ariaLabels.sortDescending,
                    unsorted: commonLabels.ariaLabels.sortUnsorted,
                  }}
                  sortStates={activeSortStates}
                  persistentSortKeys={groupBy.map((_, index) => getGroupColumnKey(index))}
                  onSortColumnChange={(key, direction) => {
                    if (key.startsWith(REPORT_GROUP_COLUMN_PREFIX)) {
                      const groupIndex = Number(key.slice(REPORT_GROUP_COLUMN_PREFIX.length));
                      setGroupBy((current) =>
                        current.map((group, index) =>
                          index === groupIndex ? { ...group, direction: direction ?? 'asc' } : group
                        )
                      );
                    } else {
                      setSortState(direction ? { key, direction } : null);
                    }
                    setCurrentPage(1);
                  }}
                  currentPage={currentPage}
                  totalPages={totalLocalPages}
                  pageSize={ITEMS_PER_PAGE}
                  onPageChange={setCurrentPage}
                  pagination={{
                    ariaLabel: labels.pagination.ariaLabel,
                    previousText: commonLabels.previous,
                    nextText: commonLabels.next,
                    goToPageText: commonLabels.ariaLabels.goToPage,
                  }}
                />
              </div>
            </div>
            <div className="report-print-only report-print-table-area">
              <ReportPrintTable
                columns={visibleReportColumns}
                rows={filteredRows}
                summary={displayedSummary}
                visibleTotals={visibleTotals}
                boolLabels={{ true: commonLabels.boolTrue, false: commonLabels.boolFalse }}
              />
            </div>
            {comparison && comparisonPeriods && (
              <div className="report-print-only">
                <ReportComparisonTotals
                  title={labels.comparison}
                  columns={visibleComparisonColumns}
                  rows={comparisonTotalRows}
                  currencyLabel={labels.currency}
                  periods={comparisonPeriods}
                />
                <ReportComparisonTable
                  columns={visibleComparisonColumns}
                  rows={comparisonDetailRows}
                  loading={false}
                  printMode
                  boolLabels={{ true: commonLabels.boolTrue, false: commonLabels.boolFalse }}
                  pagination={{
                    ariaLabel: labels.pagination.ariaLabel,
                    previousText: commonLabels.previous,
                    nextText: commonLabels.next,
                    goToPageText: commonLabels.ariaLabels.goToPage,
                  }}
                />
              </div>
            )}
          </div>
        )}
        {comparisonYears.length > 0 &&
          !loading &&
          comparison &&
          rowVisibility !== 'totals' &&
          comparisonDetailRows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">{labels.noResults}</p>
          )}
        {comparisonTab === 'table' &&
          (comparisonDetailRows.length > 0 || (loading && comparisonYears.length > 0)) && (
            <ReportComparisonTable
              columns={visibleComparisonColumns}
              rows={comparisonDetailRows}
              loading={loading}
              loadingText={labels.loading}
              boolLabels={{ true: commonLabels.boolTrue, false: commonLabels.boolFalse }}
              pagination={{
                ariaLabel: labels.pagination.ariaLabel,
                previousText: commonLabels.previous,
                nextText: commonLabels.next,
                goToPageText: commonLabels.ariaLabels.goToPage,
              }}
            />
          )}
      </Card>
    </div>
  );
}

export default function ReportViewer(props: ReportViewerProps) {
  return (
    <DataViewerProvider>
      <ReportViewerContent {...props} />
    </DataViewerProvider>
  );
}

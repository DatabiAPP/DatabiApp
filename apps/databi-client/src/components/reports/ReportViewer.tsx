'use client';

import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import type { ReportAliasDefinition } from '@ikxvxn/databi-sharedtypes';
import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  formatBaseCurrencyAmountLabel,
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
  Coins,
  Columns3,
  DecimalsArrowLeft,
  DecimalsArrowRight,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Files,
  FilterX,
  ListPlus,
  ListCollapse,
  Rows3,
  Mail,
  NotepadText,
  Printer,
  Parentheses,
  Sigma,
  SlidersHorizontal,
  Scaling,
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
import { DatePicker } from '@/components/ui/date-picker';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import ReportDialogContent from '@/components/reports/ReportDialogContent';
import { ConfigurationSummaryGrid } from '@/components/appModals/ConfigurationSummaryGrid';
import { ExpandableListItem } from '@/components/expandableListItem';
import ReportTemplateDialog from '@/components/reports/ReportTemplateDialog';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import ReportComparisonTable from '@/components/reports/ReportComparisonTable';
import ReportComparisonTotals from '@/components/reports/ReportComparisonTotals';
const ReportFilesList = lazy(() => import('@/components/reports/ReportFilesList'));
const ReportTemplatesList = lazy(() => import('@/components/reports/ReportTemplatesList'));
import ReportPrintTable from '@/components/reports/ReportPrintTable';
import {
  ReportAdvancedFilters,
  type ReportAdvancedFiltersValue,
} from '@/components/reports/ReportAdvancedFiltersModal';
import ReportResults from '@/components/reports/ReportResults';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentUser } from '@/store/authSlice';
import { useCompanyPermissions } from '@/hooks/useCompanyPermissions';
import { ColumnVisibilityModal } from '@/components/columnVisibility/ColumnVisibilityModal';
import { applyColumnOrder, EMPTY_COLUMN_ORDER, mergeColumnOrder } from '@/components/columnVisibility/columnLayout';
import { useReportTemplates } from '@/hooks/useReportTemplates';
import { useColumnVisibilityPreference } from '@/hooks/useColumnVisibilityPreference';
import { ApiError } from '@/api/apiClient';
import { getScopedCached } from '@/api/scopedCache';
import {
  REPORT_RESULT_CACHE_PREFIX,
  getObservedReportRevision,
} from '@/api/reportDataObserver';
import {
  fetchReports,
  fetchReportComparisonYears,
  downloadReportFile,
  printReport,
  createReportTemplate,
  deleteReportTemplate,
  createReportSnapshot,
  fetchReportSnapshots,
  downloadReportSnapshot,
  downloadReportSnapshots,
  deleteReportSnapshots,
  emailReportSnapshots,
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
  compareReportRows,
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
  filterReportCatalog,
  sanitizeReportTemplateFilters,
} from '@/components/reports/reportCatalogUtils';
import {
  attachReportHomeCurrencyColumnValues,
  buildComparisonColumns,
  buildMultiComparisonResponse,
  buildPivotReport,
  buildReportColumns,
  buildReportGroupingOptions,
  getDefaultHiddenReportColumnKeys,
  getReportHomeCurrencyColumnConfig,
  type ReportPivotDimension,
  type ReportPivotState,
} from '@/components/reports/reportColumnUtils';
import { buildExportSections } from '@/components/reports/reportExportSections';
import {
  createReportAmountFormatter,
  hasReportNegativeParentheses,
  isWholeReportNumberFormat,
  reportAmountScales,
  reportNumberFormatFor,
} from './reportNumberFormat';
import { filterComparisonRows } from '@/components/reports/reportComparisonUtils';
import CurrencySelector, { ALL_CURRENCIES_VALUE } from '@/components/CurrencySelector';
import { ColumnSizingMenu } from '@/components/tableViewer/ColumnSizingMenu';
import { DataViewerProvider } from '@/components/tableViewer/DataViewerContext';
import { CustomerTreeSubmenu, useCustomerTreeDisplay } from '@/components/tableViewer/CustomerTreeControls';
import { renderCustomerHierarchyCell } from '@/components/tableViewer/customerHierarchyCell';
import { buildCustomerTree, CUSTOMER_TREE_COLUMN_KEY, getCustomerTreeMaxDepth, sortCustomerTree } from '@/components/tableViewer/customerTree';
import { ReportControls } from '@/components/reports/ReportControls';
import { getLocaleTexts } from '@/i18n';

const ITEMS_PER_PAGE = 50;
const EMPTY_REPORT_TOTALS: ReportTotalKind[] = [];
const DEFAULT_VISIBLE_TOTALS: ReportTotalKind[] = ['CRC', 'USD', 'consolidated'];
const SALES_CUSTOMER_MODES = ['customerCurrency', 'consolidated'] as const;
const DEFAULT_SALES_CUSTOMER_MODE = SALES_CUSTOMER_MODES[0];
type SalesCustomerMode = (typeof SALES_CUSTOMER_MODES)[number];

function isSalesCustomerMode(value: unknown): value is SalesCustomerMode {
  return SALES_CUSTOMER_MODES.some(mode => mode === value);
}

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
  allowedReportKeys?: readonly string[];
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
  allowedReportKeys,
  idPrefix = 'report',
  createValidator,
  runReport,
}: ReportViewerProps) {
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesById = useMemo(
    () => new Map(dataSources.map((source) => [source.id, source])),
    [dataSources]
  );
  const getDataSourceName = useCallback(
    (sourceId: string) => dataSourcesById.get(sourceId)?.name,
    [dataSourcesById]
  );
  const currentUser = useAppSelector(selectCurrentUser);
  const sessionExpiresAt = useAppSelector((state) => state.auth.session?.expiresAt ?? null);
  const dataSourcesLoadingFlag = useAppSelector((state) => state.dataSources.loading);
  const dataSourcesLoadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);
  const dataSourcesHasActiveRequest = useAppSelector((state) => Boolean(state.dataSources.activeRequestId));
  const dataSourcesHasError = useAppSelector((state) => Boolean(state.dataSources.error));
  const {
    companyId,
    userId,
    status: permissionsStatus,
    hasPermission,
  } = useCompanyPermissions();
  const dataSourcesLoading =
    dataSourcesLoadingFlag ||
    (Boolean(companyId) &&
      dataSourcesLoadedCompanyId !== companyId &&
      dataSourcesHasActiveRequest) ||
    (Boolean(companyId) &&
      !dataSourcesHasError &&
      dataSources.length === 0 &&
      dataSourcesLoadedCompanyId !== companyId);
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
  const appliedContextId = useId();
  const [appliedContextExpanded, setAppliedContextExpanded] = useState(false);
  const [visibleTotals, setVisibleTotals] = useState<ReportTotalKind[]>(DEFAULT_VISIBLE_TOTALS);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [salesCustomerMode, setSalesCustomerMode] = useState<SalesCustomerMode>(
    DEFAULT_SALES_CUSTOMER_MODE
  );
  const [customerTreeSelection, setCustomerTreeSelection] = useState('');
  const [customerDepth, setCustomerDepth] = useState(0);
  const [customerTreeSort, setCustomerTreeSort] = useState<{ scope: string; sort: ReportSortState } | null>(null);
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
  const [columnLayoutOpen, setColumnLayoutOpen] = useState(false);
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
  const [browserPrinting, setBrowserPrinting] = useState(false);
  const [settledQueryKey, setSettledQueryKey] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const { searchQuery, setSearchQuery, debouncedSearch } = useDebouncedSearch('', 300);

  useEffect(() => {
    const beforePrint = () => flushSync(() => setBrowserPrinting(true));
    const afterPrint = () => setBrowserPrinting(false);
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    return () => {
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
    };
  }, []);

  useEffect(() => {
    if (snapshotsScope.current !== templateScope) {
      snapshotsScope.current = templateScope;
      requestedSnapshots.current.clear();
      setSnapshots([]);
    }
    if (!templateScope || !permissionsReady || !canReadSnapshots || !isReportFilesOpen) {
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
  const hasSelectedSource = Boolean(selectedSource);
  const selectedSourceOrigin = selectedSource?.typeOfOrigin;
  const isSalesReport = selectedReport?.key === 'sales';
  const supportsTotals = selectedReport?.viewFeatures?.totals !== false;
  const supportsPivot = selectedReport?.viewFeatures?.pivot !== false;
  const supportsRanking = selectedReport?.viewFeatures?.ranking !== false;
  const activePivotBy = supportsPivot ? pivotBy : '';
  const activeRanking = supportsRanking ? ranking : DEFAULT_REPORT_RANKING;
  const activeVisibleTotals = supportsTotals ? visibleTotals : EMPTY_REPORT_TOTALS;
  const activeRowVisibility = supportsTotals ? rowVisibility : 'all';
  const activeComparisonTab = supportsTotals ? comparisonTab : 'table';
  const defaultHiddenColumnKeys = useMemo(
    () => getDefaultHiddenReportColumnKeys(selectedReport, selectedSourceOrigin),
    [selectedReport, selectedSourceOrigin]
  );
  const getSourceSchemaKey = useCallback(
    (sourceId: string) =>
      stableSerialize(
        dataSourcesById.get(sourceId)?.tables?.map((table) => ({
          name: table.name,
          params: table.params,
          virtualParamIds: table.virtualParamIds,
        })) ?? []
      ),
    [dataSourcesById]
  );
  const sourceSchemaKey = getSourceSchemaKey(selectedSourceId);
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
    filters: {
      ...(selectedReport?.filters.some((filter) => filter.type === 'date')
        ? {
          startDate: toBackendDate(startDate),
          endDate: toBackendDate(endDate),
        }
        : {}),
      ...(isSalesReport ? { salesCustomerMode } : {}),
    },
    currency: currencyFilter,
    ...(comparisonYears.length > 0 &&
    isCurrentYearDateRange(toDisplayDate(startDate), toDisplayDate(endDate))
      ? { comparison: { enabled: true, years: comparisonYears } }
      : {}),
    pageSize: 200,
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
  const autoSelecting =
    !catalogError &&
    (!permissionsReady ||
      dataSourcesLoading ||
      reportsLoading ||
      (!selectedSourceId && dataSources.length > 0) ||
      (Boolean(selectedSourceId) &&
        !selectedReportKey &&
        (catalogSourceId !== selectedSourceId || reports.length > 0)));
  const loading = Boolean(
    selectedSourceId &&
    selectedReportKey &&
    validation.success &&
    !error &&
    (fetching ||
      reportsLoading ||
      catalogSourceId !== selectedSourceId ||
      settledQueryKey !== reportQueryKey ||
      columnPreference.loading ||
      columnPreference.hiddenColumnKeys === null ||
      columnPreference.hasColumnVisibilityPreference === null)
  );
  const getTemplateReport = useCallback(
    (template: Pick<ReportTemplate, 'reportKey' | 'externalDbId'>) =>
      templateCatalogs[template.externalDbId]?.find((report) => report.key === template.reportKey),
    [templateCatalogs]
  );
  const activityLabels = getLocaleTexts().pages.activityRecords;
  const sectionTemplates = useMemo(
    () =>
      !allowedReportKeys?.length
        ? templates
        : templates.filter((template) => allowedReportKeys.includes(template.reportKey)),
    [allowedReportKeys, templates]
  );

  const sectionSnapshots = useMemo(
    () =>
      !allowedReportKeys?.length
        ? snapshots
        : snapshots.filter((snapshot) => allowedReportKeys.includes(snapshot.reportKey)),
    [allowedReportKeys, snapshots]
  );

  const reportSectionSubtitle = (
    <span className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <NotepadText className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{labels.title}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">{activityLabels.report}</TooltipContent>
      </Tooltip>
    </span>
  );

  const reportFilesSubtitle = (
    <span className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <NotepadText className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{labels.title}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top">{activityLabels.report}</TooltipContent>
      </Tooltip>
      {currentUser?.email ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Mail className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">{currentUser.email}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent side="top">{labels.reportFileEmailTooltip}</TooltipContent>
        </Tooltip>
      ) : null}
    </span>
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
        key: activePivotBy,
        aggregation: pivotAggregation,
        rowMode: pivotRowMode,
      }),
    [groupBy, activePivotBy, pivotAggregation, pivotRowMode]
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
    () => createReportAmountFormatter(columnPreference.numberFormat, columnPreference.amountScale),
    [columnPreference.numberFormat, columnPreference.amountScale]
  );
  const homeCurrencyColumn = useMemo(
    () =>
      getReportHomeCurrencyColumnConfig(
        selectedReport?.key,
        allRows,
        summary,
        isSalesReport ? salesCustomerMode : undefined
      ),
    [selectedReport?.key, allRows, summary, isSalesReport, salesCustomerMode]
  );
  const normalFilterParameters = useMemo(() => {
    const parameters = [
      ...groupingOptions,
      ...(selectedReport?.columns ?? [])
        .filter((column) => !groupingOptions.some((parameter) => parameter.key === column.key))
        .map((column) => ({
          key: column.key,
          name: column.label,
          type: column.type ?? 'string',
          tableName: 'report',
        })),
    ];
    if (
      homeCurrencyColumn &&
      !parameters.some((parameter) => parameter.key === AMOUNT_IN_BASE_CURRENCY_FIELD)
    ) {
      const baseCurrencyParameter = {
        key: AMOUNT_IN_BASE_CURRENCY_FIELD,
        name: formatBaseCurrencyAmountLabel(homeCurrencyColumn.currency),
        type: 'number',
        tableName: 'report',
      };
      const metricIndex = parameters.findIndex(
        (parameter) => parameter.key === homeCurrencyColumn.metricKey
      );
      if (metricIndex >= 0) {
        parameters.splice(metricIndex + 1, 0, baseCurrencyParameter);
      } else {
        parameters.push(baseCurrencyParameter);
      }
    }
    return parameters;
  }, [groupingOptions, homeCurrencyColumn, selectedReport]);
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
  const enrichedRows = useMemo(
    () => attachReportHomeCurrencyColumnValues(allRows, homeCurrencyColumn?.metricKey),
    [allRows, homeCurrencyColumn?.metricKey]
  );
  const baseReportColumns = useMemo(
    () =>
      buildReportColumns(
        selectedReport,
        groupBy,
        currencyFormatter,
        allRows.some((row) => Object.prototype.hasOwnProperty.call(row, 'currency')),
        homeCurrencyColumn
      ),
    [allRows, currencyFormatter, groupBy, homeCurrencyColumn, selectedReport]
  );
  const filteredSourceRows = useMemo(
    () =>
      rankReportRows(
        applyLocalFilters(enrichedRows, {
          filters: normalFilters,
          search: debouncedSearch,
          columns: normalFilterParameters.map((parameter) => ({
            key: parameter.key,
            label: parameter.name,
            type: parameter.type,
          })),
        }),
        activeRanking
      ),
    [enrichedRows, activeRanking, debouncedSearch, normalFilters, normalFilterParameters]
  );
  const pivotResult = useMemo(() => {
    if (!activePivotBy || !selectedReport) return null;
    const parameter = selectedReport.parameters?.find((item) => item.key === activePivotBy);
    if (!parameter) return null;
    const pivotSourceRows = filteredSourceRows.filter((row) => row.rowType !== 'subtotal');
    return buildPivotReport(
      pivotSourceRows,
      { key: activePivotBy, label: parameter.name } satisfies ReportPivotState,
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
    activePivotBy,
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
      columnPreference.hiddenColumnKeys === null ||
      columnPreference.hasColumnVisibilityPreference === null
    ) {
      return;
    }
    setHiddenColumnKeys(
      columnPreference.hasColumnVisibilityPreference
        ? columnPreference.hiddenColumnKeys
        : defaultHiddenColumnKeys
    );
  }, [
    columnPreference.hiddenColumnKeys,
    columnPreference.hasColumnVisibilityPreference,
    columnPreference.loading,
    defaultHiddenColumnKeys,
    selectedReportKey,
    selectedSourceId,
  ]);

  useEffect(() => {
    if (
      !selectedSourceId ||
      !hasSelectedSource ||
      !permissionsReady ||
      !canReadReports
    ) {
      setReports([]);
      setReportsLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setReportsLoading(true);
    clearCatalogError();

    const catalogCacheKey = `reports-catalog:${JSON.stringify([
      userId ?? '',
      sessionExpiresAt ?? '',
      companyId ?? '',
      selectedSourceId,
      sourceSchemaKey,
    ])}`;
    getScopedCached(
      catalogCacheKey,
      (signal) => fetchReports(selectedSourceId, signal),
      { signal: controller.signal, ttlMs: 60_000 }
    )
      .then((catalog) => {
        if (!cancelled) {
          const localizedReports = catalog.reports.map((report) =>
            mapReportAliases(report, reportAliases[report.key], selectedSourceOrigin)
          );
          const visibleReports = filterReportCatalog(localizedReports, allowedReportKeys);
          setReports(visibleReports);
          setCatalogSourceId(selectedSourceId);
          setSelectedReportKey((currentKey) =>
            visibleReports.some((report) => report.key === currentKey)
              ? currentKey
              : visibleReports[0]?.key ?? ''
          );
          setTemplateCatalogs((current) => ({
            ...current,
            [selectedSourceId]: visibleReports,
          }));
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
    companyId,
    handleCatalogError,
    reportAliases,
    allowedReportKeys,
    selectedSourceId,
    selectedSourceOrigin,
    sessionExpiresAt,
    sourceSchemaKey,
    permissionsReady,
    canReadReports,
    hasSelectedSource,
    userId,
  ]);

  useEffect(() => {
    if (
      !canReadTemplates ||
      !canReadReports ||
      !isTemplatesListOpen
    ) return;
    const sourceIds = [
      ...new Set(templates.map((template) => template.externalDbId)),
    ].filter((sourceId) => !templateCatalogs[sourceId]);
    if (!sourceIds.length) return;
    const controller = new AbortController();
    Promise.all(
      sourceIds.map(async (sourceId) => {
        try {
          const catalogCacheKey = `reports-catalog:${JSON.stringify([
            userId ?? '',
            sessionExpiresAt ?? '',
            companyId ?? '',
            sourceId,
            getSourceSchemaKey(sourceId),
          ])}`;
          const catalog = await getScopedCached(
            catalogCacheKey,
            (signal) => fetchReports(sourceId, signal),
            { signal: controller.signal, ttlMs: 60_000 }
          );
          const origin = dataSourcesById.get(sourceId)?.typeOfOrigin;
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
    templates,
    templateCatalogs,
    dataSourcesById,
    getSourceSchemaKey,
    reportAliases,
    labels.templateListError,
    canReadTemplates,
    canReadReports,
    companyId,
    sessionExpiresAt,
    userId,
  ]);

  useEffect(() => {
    if (dataSourcesLoading || !permissionsReady || !canReadReports) return;
    if (!dataSources.some((source) => source.id === selectedSourceId)) {
      setSelectedSourceId(dataSources[0]?.id ?? '');
      setSelectedReportKey('');
      setAllRows([]);
      setPivotBy('');
      setPivotAggregation('sum');
      setPivotRowMode('detail');
      setSummary(null);
    }
  }, [dataSources, dataSourcesLoading, selectedSourceId, permissionsReady, canReadReports]);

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
    const continuationRequest: ReportRequest = { ...reportRequest };
    delete continuationRequest.comparison;
    const resultCacheKey = `${REPORT_RESULT_CACHE_PREFIX}${JSON.stringify([
      userId ?? '',
      sessionExpiresAt ?? '',
      companyId ?? '',
      getObservedReportRevision(companyId),
      selectedSourceId,
      selectedReportKey,
      sourceSchemaKey,
      requestSignature,
      datePresetRefreshKey,
    ])}`;
    const REPORT_PAGE_CONCURRENCY = 4;

    getScopedCached(
      resultCacheKey,
      async (signal) => {
        const firstResponse = await runReport(selectedReport, reportRequest, signal);
        let combinedRows = firstResponse.data;
        const pagination = firstResponse.pagination;
        if (pagination && pagination.totalPages > pagination.page && !signal.aborted) {
          const pageSlots: Array<typeof firstResponse.data | undefined> = [];
          pageSlots[0] = firstResponse.data;
          const remainingPages: number[] = [];
          for (let nextPage = pagination.page + 1; nextPage <= pagination.totalPages; nextPage += 1) {
            remainingPages.push(nextPage);
          }
          for (
            let batchStart = 0;
            batchStart < remainingPages.length && !signal.aborted;
            batchStart += REPORT_PAGE_CONCURRENCY
          ) {
            const batch = remainingPages.slice(batchStart, batchStart + REPORT_PAGE_CONCURRENCY);
            const batchResponses = await Promise.all(
              batch.map((pageNumber) =>
                runReport(
                  selectedReport,
                  { ...continuationRequest, page: pageNumber, pageSize: pagination.pageSize },
                  signal
                )
              )
            );
            if (signal.aborted) break;
            for (let offset = 0; offset < batch.length; offset += 1) {
              pageSlots[batch[offset]! - pagination.page] = batchResponses[offset]!.data;
            }
          }
          combinedRows = pageSlots.flatMap((pageRows) => pageRows ?? []);
        }
        if (signal.aborted) {
          const abortError = new Error('The operation was aborted.');
          abortError.name = 'AbortError';
          throw abortError;
        }
        return { response: firstResponse, rows: combinedRows };
      },
      {
        signal: controller.signal,
        ttlMs: 60_000,
        namespace: REPORT_RESULT_CACHE_PREFIX,
        maxEntries: 12,
      }
    )
      .then(({ response, rows }) => {
        if (!cancelled) {
          const responseComparisonYears = response.comparisonOptions?.availableYears ?? [];
          setAllRows(rows);
          setAvailableComparisonYears(responseComparisonYears);
          setComparisonYearsKnown(Boolean(response.comparisonOptions));
          if (reportRequest.currency === ALL_CURRENCIES_VALUE) {
            const responseCurrencies = [
              ...new Set(rows.map((row) => String(row.currency ?? '')).filter(Boolean)),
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
    requestSignature,
    selectedSourceId,
    sourceSchemaKey,
    companyId,
    userId,
    sessionExpiresAt,
    validation,
    permissionsReady,
    canRunReports,
  ]);

  const groupedRows = useMemo(
    () => {
      const rows = buildLocalReportRows(
        pivotResult?.rows ?? filteredSourceRows,
        {
          groupBy: activeGroupBy,
          sortState,
          groupTotalLabel: labels.groupTotal,
          emptyGroupLabel: labels.emptyGroup,
        },
        reportColumns
      );
      return supportsTotals ? rows : rows.filter((row) => row.rowType !== 'subtotal');
    },
    [
      filteredSourceRows,
      activeGroupBy,
      labels.emptyGroup,
      labels.groupTotal,
      pivotResult,
      reportColumns,
      supportsTotals,
      sortState,
    ]
  );
  const calculatedSummary = useMemo(() => {
    if (!supportsTotals) return null;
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
          [
            ...(selectedReport?.columns ?? []),
            ...(homeCurrencyColumn
              ? [
                  {
                    key: AMOUNT_IN_BASE_CURRENCY_FIELD,
                    label: formatBaseCurrencyAmountLabel(homeCurrencyColumn.currency),
                    type: 'number',
                  },
                ]
              : []),
          ]
        );
    return selectedReport?.key === 'customer-list' && result
      ? { ...result, homeCurrency: undefined }
      : result;
  }, [filteredSourceRows, homeCurrencyColumn, pivotResult, selectedReport, summary, reportColumns, labels.groupTotal, supportsTotals]);
  const { visibleReportColumns, visibleComparisonColumns } = useMemo(() => {
    const hiddenKeys = new Set(hiddenColumnKeys);
    const scale = columnPreference.amountScale;
    const withScaleIndicator = (columns: typeof reportColumns) => columns
      .filter((column) => !hiddenKeys.has(column.key))
      .map((column) => {
        if (
          scale === 'units' ||
          (column.exportFormat !== 'currency' && column.key !== AMOUNT_IN_BASE_CURRENCY_FIELD)
        ) {
          return column;
        }
        return {
          ...column,
          headerAdornment: `[${labels.amountScaleSymbols[scale]}]`,
        };
      });
    return {
      visibleReportColumns: withScaleIndicator(reportColumns),
      visibleComparisonColumns: withScaleIndicator(comparisonColumns),
    };
  }, [reportColumns, comparisonColumns, hiddenColumnKeys, columnPreference.amountScale, labels.amountScaleSymbols]);
  const columnOrder = columnPreference.columnOrder ?? EMPTY_COLUMN_ORDER;
  const layoutColumns = comparisonYears.length ? comparisonColumns : reportColumns;
  const columnLayoutOptions = useMemo(
    () => layoutColumns.filter(column => !column.key.startsWith(REPORT_GROUP_COLUMN_PREFIX))
      .map(column => ({ value: column.key, label: column.label })),
    [layoutColumns],
  );
  const layoutSelection = useMemo(() => {
    const hidden = new Set(hiddenColumnKeys);
    const selected = columnLayoutOptions.filter(option => !hidden.has(option.value)).map(option => option.value);
    return selected.length ? selected : columnLayoutOptions.slice(0, 1).map(option => option.value);
  }, [columnLayoutOptions, hiddenColumnKeys]);
  const defaultLayoutSelection = useMemo(() => {
    const hidden = new Set(defaultHiddenColumnKeys);
    const selected = columnLayoutOptions.filter(option => !hidden.has(option.value)).map(option => option.value);
    return selected.length ? selected : columnLayoutOptions.slice(0, 1).map(option => option.value);
  }, [columnLayoutOptions, defaultHiddenColumnKeys]);
  const screenReportColumns = useMemo(() => {
    const fixed = visibleReportColumns.filter(column => column.key.startsWith(REPORT_GROUP_COLUMN_PREFIX));
    const ordered = applyColumnOrder(
      visibleReportColumns.filter(column => !column.key.startsWith(REPORT_GROUP_COLUMN_PREFIX)),
      column => column.key,
      columnOrder,
    );
    return [...fixed, ...ordered];
  }, [columnOrder, visibleReportColumns]);
  const screenComparisonColumns = useMemo(
    () => applyColumnOrder(visibleComparisonColumns, column => column.key, columnOrder),
    [columnOrder, visibleComparisonColumns],
  );
  const filteredRows = useMemo(
    () =>
      activeRowVisibility === 'totals'
        ? filteredSourceRows.length
          ? buildSummaryRows(visibleReportColumns, calculatedSummary, activeVisibleTotals)
          : []
        : getReportVisibleRows(groupedRows, activeRowVisibility),
    [
      activeRowVisibility,
      filteredSourceRows.length,
      visibleReportColumns,
      calculatedSummary,
      groupedRows,
      activeVisibleTotals,
    ]
  );
  const displayedSummary =
    supportsTotals && activeRowVisibility === 'all' && !pivotResult ? calculatedSummary : null;
  const supportsCustomerTree = selectedReport?.columns?.some(column => column.key === 'customerHierarchy') ?? false;
  const customerTreeBlocked = Boolean(
    activeGroupBy.length || activePivotBy || comparisonYears.length ||
    activeRowVisibility !== 'all' || (isSalesReport && salesCustomerMode === 'consolidated') ||
    allRows.some(row => row.customerFamilyGrouped === true)
  );
  const customerTreeScope = JSON.stringify([selectedSourceId, selectedReportKey]);
  const customerTreeActive = supportsCustomerTree && !customerTreeBlocked && customerTreeSelection === customerTreeScope;
  const treeSort = customerTreeSort?.scope === customerTreeScope ? customerTreeSort.sort : null;
  const treeSortStates = useMemo(() => treeSort ? [treeSort] : [], [treeSort]);
  const customerTreeMaxDepth = useMemo(
    () => supportsCustomerTree ? getCustomerTreeMaxDepth(allRows) : 0,
    [allRows, supportsCustomerTree],
  );
  const customerTree = useMemo(
    () => buildCustomerTree(
      customerTreeActive ? (supportsTotals ? filteredSourceRows : filteredSourceRows.filter(row => row.rowType !== 'subtotal')) : [],
      isSalesReport,
    ),
    [customerTreeActive, filteredSourceRows, isSalesReport, supportsTotals],
  );
  const treeRoots = useMemo(
    () => treeSort && customerTreeActive
      ? sortCustomerTree(customerTree.roots, isSalesReport, (left, right) =>
          compareReportRows(left, right, treeSort, reportColumns))
      : customerTree.roots,
    [customerTree.roots, customerTreeActive, isSalesReport, reportColumns, treeSort],
  );
  const treePage = useMemo(() =>
    treeRoots.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
    [treeRoots, currentPage],
  );
  const customerTreeDisplay = useCustomerTreeDisplay(
    treePage, screenReportColumns, customerTreeActive, Math.min(customerDepth, customerTreeMaxDepth),
    JSON.stringify([customerTreeScope, debouncedSearch, filterStates, customerTreeActive]),
    isSalesReport,
  );
  const reportDisplayColumns = useMemo(
    () => (customerTreeDisplay?.columns ?? screenReportColumns).map(column => {
      if (column.key === CUSTOMER_TREE_COLUMN_KEY) return { ...column, type: 'string' };
      if (column.key === 'customerHierarchy') return { ...column, render: renderCustomerHierarchyCell };
      return column;
    }),
    [customerTreeDisplay?.columns, screenReportColumns],
  );
  const displayedRowCount = customerTreeActive ? customerTree.roots.length : filteredRows.length;
  const totalLocalPages = Math.ceil(displayedRowCount / ITEMS_PER_PAGE);
  const visibleRows = useMemo(
    () => filteredRows.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
    [filteredRows, currentPage]
  );
  const reportColumnLayoutKey = useMemo(
    () =>
      stableSerialize({
        sourceId: selectedSourceId,
        reportKey: selectedReportKey,
      }),
    [selectedSourceId, selectedReportKey]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filterStates, groupBy, activePivotBy, activeRanking, activeRowVisibility, customerTreeActive]);

  useEffect(() => {
    if (customerTreeBlocked) setCustomerTreeSelection('');
  }, [customerTreeBlocked]);

  const hasDateError = Boolean(
    fieldErrors.startDate || fieldErrors.endDate || (startDate && endDate && startDate > endDate)
  );
  const reportResultTextProps = useMemo(
    () => ({
      boolLabels: { true: commonLabels.boolTrue, false: commonLabels.boolFalse },
      sortLabels: {
        ascending: commonLabels.ariaLabels.sortAscending,
        descending: commonLabels.ariaLabels.sortDescending,
        unsorted: commonLabels.ariaLabels.sortUnsorted,
      },
      pagination: {
        ariaLabel: labels.pagination.ariaLabel,
        previousText: commonLabels.previous,
        nextText: commonLabels.next,
        goToPageText: commonLabels.ariaLabels.goToPage,
      },
    }),
    [
      commonLabels.ariaLabels.goToPage,
      commonLabels.ariaLabels.sortAscending,
      commonLabels.ariaLabels.sortDescending,
      commonLabels.ariaLabels.sortUnsorted,
      commonLabels.boolFalse,
      commonLabels.boolTrue,
      commonLabels.next,
      commonLabels.previous,
      labels.pagination.ariaLabel,
    ]
  );
  const persistentSortKeys = useMemo(
    () => groupBy.map((_, index) => getGroupColumnKey(index)),
    [groupBy]
  );
  const handleReportSortColumnChange = useCallback(
    (key: string, direction: 'asc' | 'desc' | null) => {
      if (customerTreeActive) {
        setCustomerTreeSort(direction ? { scope: customerTreeScope, sort: { key, direction } } : null);
      } else if (key.startsWith(REPORT_GROUP_COLUMN_PREFIX)) {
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
    },
    [customerTreeActive, customerTreeScope, setCurrentPage, setGroupBy, setSortState]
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
      activeRanking,
      visibleComparisonColumns,
      selectedReport?.key !== 'customer-list'
    );
    return filtered
      ? {
          ...filtered,
          data: filterReportTotalRows(
            getReportVisibleRows(filtered.data, activeRowVisibility),
            activeVisibleTotals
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
    activeRanking,
    activeRowVisibility,
    selectedReport,
    activeVisibleTotals,
  ]);
  const getExportSections = useCallback(
    () =>
      buildExportSections(
        filteredRows,
        displayedSummary,
        visibleComparison,
        visibleReportColumns,
        visibleComparisonColumns,
        { title: labels.title, comparison: labels.comparison },
        comparisonYears.length > 0,
        activeVisibleTotals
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
      activeVisibleTotals,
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
      pivotBy: activePivotBy,
      pivotAggregation,
      pivotRowMode,
      ranking: activeRanking,
      hiddenColumnKeys,
      rowVisibility: activeRowVisibility,
      ...(isSalesReport ? { salesCustomerMode } : {}),
      comparison:
        comparisonYears.length > 0 ? { enabled: true, years: comparisonYears } : { enabled: false },
    },
    selectedReport
  );
  const appliedContext = !loading && !error && permissionsReady && canRunReports &&
    selectedReport && validation.success && settledQueryKey === reportQueryKey
    ? buildReportConfigurationSummary({
        startDate: reportRequest.filters.startDate,
        endDate: reportRequest.filters.endDate,
        currency: reportRequest.currency === ALL_CURRENCIES_VALUE ? undefined : reportRequest.currency,
        search: debouncedSearch,
        groupBy: comparisonYears.length ? [] : activeGroupBy,
        filterBy: comparisonYears.length
          ? filterStates.filter(filter => getFilterParameters(comparisonYears).some(option => option.key === filter.key))
          : normalFilters,
        ranking: activeRanking,
      }, [], labels, key =>
        groupingOptions.find(option => option.key === key)?.name ??
        comparisonColumns.find(column => column.key === key)?.label ??
        selectedReport.columns?.find(column => column.key === key)?.label ?? labels.filterValueUndefined,
      selectedReport, { omitDefaultRowVisibility: true, omitHiddenColumns: true })
    : [];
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
        sections: getExportSections(),
        numberFormat: columnPreference.numberFormat,
        amountScale: columnPreference.amountScale,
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

  const handleBulkDownloadSnapshots = async (items: ReportSnapshot[]) => {
    if (!permissionsReady || !canDownloadSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      const blob = await downloadReportSnapshots(items.map((item) => item.id));
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'reportes.zip';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(labels.reportFilesBulkDownloaded);
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.reportFileError);
    }
  };

  const handleBulkDeleteSnapshots = async (items: ReportSnapshot[]) => {
    if (!permissionsReady || !canDeleteSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      const result = await deleteReportSnapshots(items.map((item) => item.id));
      const processedIds = new Set(result.processed.map((item) => item.id));
      snapshotRevision.current += 1;
      processedIds.forEach((id) => requestedSnapshots.current.delete(id));
      setSnapshots((current) => current.filter((item) => !processedIds.has(item.id)));
      toast.success(
        result.failed.length || result.skipped.length
          ? labels.reportFilesBulkPartial
          : labels.reportFilesBulkDeleted
      );
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.reportFileError);
    }
  };

  const handleBulkEmailSnapshots = async (items: ReportSnapshot[]) => {
    if (!permissionsReady || !canDownloadSnapshots) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      const result = await emailReportSnapshots(items.map((item) => item.id));
      toast.success(
        result.failed.length || result.skipped.length
          ? labels.reportFilesBulkPartial
          : labels.reportFilesBulkEmailed
      );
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
    const templateReport = getTemplateReport(template);
    const filters = sanitizeReportTemplateFilters(template.filters, templateReport);
    const configuration = restoreReportTemplateConfiguration(filters, initialRange);
    const templateSupportsTotals = templateReport?.viewFeatures?.totals !== false;
    const templateSupportsPivot = templateReport?.viewFeatures?.pivot !== false;
    const templateSupportsRanking = templateReport?.viewFeatures?.ranking !== false;
    setDatePreset(configuration.datePreset);
    setCustomPeriodActive(configuration.customPeriodActive);
    setStartDate(configuration.startDate);
    setEndDate(configuration.endDate);
    setSalesCustomerMode(
      isSalesCustomerMode(filters.salesCustomerMode)
        ? filters.salesCustomerMode
        : DEFAULT_SALES_CUSTOMER_MODE
    );
    setCurrencyFilter(
      typeof filters.currency === 'string' ? filters.currency : ALL_CURRENCIES_VALUE
    );
    setSearchQuery(typeof filters.search === 'string' ? filters.search : '');
    setGroupBy(configuration.groupBy);
    setFilterStates(configuration.filterBy);
    setRanking(templateSupportsRanking ? configuration.ranking : DEFAULT_REPORT_RANKING);
    setRowVisibility(templateSupportsTotals ? configuration.rowVisibility : 'all');
    setComparisonTab(
      templateSupportsTotals && configuration.rowVisibility === 'totals' ? 'totals' : 'table'
    );
    setPivotBy(templateSupportsPivot ? configuration.pivotBy : '');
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

  const handleBulkDeleteTemplates = async (items: ReportTemplate[]) => {
    if (!items.length) return;
    if (!permissionsReady || !canDeleteTemplates) {
      toast.error(labels.permissionDenied);
      return;
    }
    let deletedCount = 0;
    let firstError: string | null = null;
    for (const item of items) {
      try {
        await deleteReportTemplate(item.id);
        removeTemplate(item.id);
        deletedCount += 1;
        if (loadedTemplateId === item.id) {
          setLoadedTemplateId(null);
          setTemplateName('');
        }
      } catch (error) {
        if (!firstError) {
          firstError = error instanceof Error ? error.message : labels.templateDeleteError;
        }
      }
    }
    if (deletedCount > 0) {
      toast.success(labels.templateDeleted);
    }
    if (firstError) {
      toast.error(firstError);
    }
  };

  const buildExportRequest = (): ReportRequest => ({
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
  });

  const exportVisibleColumns = (
    comparisonYears.length ? visibleComparisonColumns : visibleReportColumns
  ).map((column) => column.key);

  const handlePrint = async () => {
    if (!selectedReport || !selectedSourceId) return;
    if (!permissionsReady || !canExportReports) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      await printReport(
        selectedReport,
        buildExportRequest(),
        exportVisibleColumns,
        getExportSections(),
        columnPreference.numberFormat,
        columnPreference.amountScale
      );
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.downloadError);
    }
  };

  const handleExportExcel = async () => {
    if (!selectedReport || !selectedSourceId) return;
    if (!permissionsReady || !canExportReports) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      await downloadReportFile(
        selectedReport,
        buildExportRequest(),
        'xlsx',
        exportVisibleColumns,
        getExportSections(),
        columnPreference.numberFormat,
        columnPreference.amountScale,
        `${selectedReport.name}.xlsx`
      );
    } catch (requestError: unknown) {
      toast.error(requestError instanceof ApiError ? requestError.message : labels.downloadError);
    }
  };

  const handleExportPdf = async () => {
    if (!selectedReport || !selectedSourceId) return;
    if (!permissionsReady || !canExportReports) {
      toast.error(labels.permissionDenied);
      return;
    }
    try {
      await downloadReportFile(
        selectedReport,
        buildExportRequest(),
        'pdf',
        exportVisibleColumns,
        getExportSections(),
        columnPreference.numberFormat,
        columnPreference.amountScale,
        `${selectedReport.name}.pdf`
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
        dataSourcesById.get(template.externalDbId)?.typeOfOrigin
      ),
    [dataSourcesById, reportAliases, getTemplateReport]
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
        <ConfigurationSummaryGrid
          fields={fields.filter((field) => field.value.trim())}
        />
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
    setSalesCustomerMode(DEFAULT_SALES_CUSTOMER_MODE);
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
    setRanking(supportsRanking ? value.ranking ?? DEFAULT_REPORT_RANKING : DEFAULT_REPORT_RANKING);
    setHiddenColumnKeys(value.hiddenColumnKeys ?? []);
    columnPreference.save(value.hiddenColumnKeys ?? []);
    setPivotBy(supportsPivot ? value.pivot.key : '');
    setPivotAggregation(value.pivot.aggregation);
    setPivotRowMode(value.pivot.rowMode);
    setComparisonYears(value.comparisonYears);
    const hasComparisonYears = value.comparisonYears.length > 0;
    setComparisonTab(
      supportsTotals && activeRowVisibility === 'totals' ? 'totals' : 'table'
    );
    if (!supportsTotals || (hasComparisonYears && activeRowVisibility === 'subtotals')) {
      setRowVisibility('all');
    }
    setShowAllComparisonYears(hasComparisonYears);
    if (hasComparisonYears) setActiveComparisonYear(null);
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    datePreset ||
    customPeriodActive ||
    groupBy.length > 0 ||
    activePivotBy ||
    filterStates.length > 0 ||
    activeRanking.mode !== 'none' ||
    hiddenColumnKeys.length > 0 ||
    activeRowVisibility !== 'all' ||
    comparisonYears.length > 0 ||
    sortState ||
    (isSalesReport && salesCustomerMode !== DEFAULT_SALES_CUSTOMER_MODE)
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

  const getFilterValues = useMemo(() => {
    const cache = new Map<string, string[]>();
    let comparisonRows: Record<string, unknown>[] | undefined;
    return (key: string, years: number[]) => {
      const withComparison = years.length > 0;
      const cacheKey = JSON.stringify([key, withComparison]);
      let values = cache.get(cacheKey);
      if (!values) {
        if (withComparison && !comparisonRows) {
          comparisonRows = [...allRows, ...(comparison?.data ?? [])];
        }
        values = getReportFilterValues(withComparison ? comparisonRows! : allRows, key);
        cache.set(cacheKey, values);
      }
      return values;
    };
  }, [allRows, comparison]);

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
          ranking: activeRanking,
          hiddenColumnKeys,
          comparisonYears,
          pivot: { key: activePivotBy, aggregation: pivotAggregation, rowMode: pivotRowMode },
        }}
        showPivot={supportsPivot}
        showRanking={supportsRanking}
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
        getFilterValues={getFilterValues}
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

  const templateListLabels = useMemo(
    () => ({
      ...labels,
      templates: labels.templates,
      close: labels.close,
      dataSourceTooltip: activityLabels.dataSource,
      reportTooltip: activityLabels.report,
    }),
    [activityLabels.dataSource, activityLabels.report, labels]
  );
  const sharedBoolLabels = useMemo(
    () => ({ true: commonLabels.boolTrue, false: commonLabels.boolFalse }),
    [commonLabels.boolFalse, commonLabels.boolTrue]
  );
  const sharedPaginationLabels = useMemo(
    () => ({
      ariaLabel: labels.pagination.ariaLabel,
      previousText: commonLabels.previous,
      nextText: commonLabels.next,
      goToPageText: commonLabels.ariaLabels.goToPage,
    }),
    [commonLabels.ariaLabels.goToPage, commonLabels.next, commonLabels.previous, labels.pagination.ariaLabel]
  );
  const closeReportFiles = useCallback(() => setIsReportFilesOpen(false), []);
  const canLoadTemplate = useCallback(
    (template: ReportTemplate) => Boolean(getTemplateReport(template)),
    [getTemplateReport]
  );
  const handleLoadTemplate = useCallback(
    (template: ReportTemplate) => {
      applyTemplate(template);
    },
    [applyTemplate]
  );
  const reportFilesLabels = useMemo(
    () => ({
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
      remove: getLocaleTexts().common.delete,
      select: labels.reportFileSelect,
      selectAll: labels.reportFileSelectAll,
      bulkActions: labels.reportFileBulkActions,
      bulkDownload: labels.reportFileBulkDownload,
      bulkDelete: labels.reportFileBulkDelete,
      bulkEmail: labels.reportFileBulkEmail,
      deleteTitle: labels.reportFileDeleteTitle,
      bulkDeleteDescription: labels.reportFileBulkDeleteDescription,
      selectedCount: labels.reportFileSelectedCount,
      emailRecipient: labels.reportFileEmailRecipient,
      close: labels.close,
      previewDialog: {
        title: labels.reportFilePreviewTitle,
        loading: labels.reportFilePreviewLoading,
        error: labels.reportFilePreviewError,
        empty: labels.reportFilePreviewEmpty,
        truncated: labels.reportFilePreviewTruncated,
        download: labels.reportFileDownload,
        close: labels.reportFilePreviewClose,
      },
    }),
    [labels]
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
              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  className="gap-2 text-[13px]"
                  disabled={reportActionsDisabled || !permissionsReady || !canExportReports}
                >
                  <FileSpreadsheet className="size-4 stroke-[1.5]" />
                  {labels.export}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40 text-[13px]">
                  <DropdownMenuItem
                    disabled={reportActionsDisabled || !permissionsReady || !canExportReports}
                    onSelect={() => void handleExportExcel()}
                  >
                    <FileSpreadsheet className="size-4 stroke-[1.5]" />
                    {labels.downloadExcel}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={reportActionsDisabled || !permissionsReady || !canExportReports}
                    onSelect={() => void handleExportPdf()}
                  >
                    <FileDown className="size-4 stroke-[1.5]" />
                    {labels.downloadPdf}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={reportActionsDisabled || !permissionsReady || !canExportReports}
                    onSelect={() => void handlePrint()}
                  >
                    <Printer className="size-4 stroke-[1.5]" />
                    {labels.printReport}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{commonLabels.viewerMenu}</DropdownMenuLabel>
              {supportsCustomerTree && (
                <CustomerTreeSubmenu
                  depth={customerTreeActive ? customerDepth : null}
                  maxDepth={customerTreeMaxDepth}
                  blocked={customerTreeBlocked}
                  loading={loading}
                  onSelect={(depth) => {
                    if ((depth !== null) !== customerTreeActive) setCurrentPage(1);
                    setCustomerDepth(depth ?? 0);
                    setCustomerTreeSelection(depth !== null ? customerTreeScope : '');
                  }}
                />
              )}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2 text-[13px]">
                  <SlidersHorizontal className="size-4 stroke-[1.5]" />
                  {labels.viewerFormatting}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-56 text-[13px]">
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="gap-2 text-[13px]" disabled={columnPreference.numberFormatUnavailable}>
                      <DecimalsArrowRight className="size-4 stroke-[1.5]" />
                      {labels.numberFormat}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-56 text-[13px]">
                      <DropdownMenuRadioGroup value={isWholeReportNumberFormat(columnPreference.numberFormat) ? 'whole' : 'standard'}>
                        {(['standard', 'whole'] as const).map((format) => {
                          const FormatIcon = format === 'standard' ? DecimalsArrowRight : DecimalsArrowLeft;
                          return (
                            <DropdownMenuRadioItem
                              key={format}
                              value={format}
                              indicatorPosition="right"
                              disabled={columnPreference.numberFormatUnavailable}
                              onSelect={(event) => {
                                event.preventDefault();
                                void columnPreference.saveNumberFormat(reportNumberFormatFor(
                                  format === 'whole',
                                  hasReportNegativeParentheses(columnPreference.numberFormat)
                                ));
                              }}
                            >
                              <FormatIcon className="size-4 stroke-[1.5]" />
                              {labels.numberFormats[format]}
                            </DropdownMenuRadioItem>
                          );
                        })}
                      </DropdownMenuRadioGroup>
                      <DropdownMenuCheckboxItem
                        indicatorPosition="right"
                        checked={hasReportNegativeParentheses(columnPreference.numberFormat)}
                        disabled={columnPreference.numberFormatUnavailable}
                        onSelect={(event) => event.preventDefault()}
                        onCheckedChange={(checked) => void columnPreference.saveNumberFormat(
                          reportNumberFormatFor(isWholeReportNumberFormat(columnPreference.numberFormat), checked === true)
                        )}
                      >
                        <Parentheses className="size-4 stroke-[1.5]" />
                        {labels.numberFormats.accounting}
                      </DropdownMenuCheckboxItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="gap-2 text-[13px]" disabled={columnPreference.amountScaleUnavailable}>
                      <Scaling className="size-4 stroke-[1.5]" />
                      {labels.amountScale}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-48 text-[13px]">
                      <DropdownMenuRadioGroup value={columnPreference.amountScale}>
                        {reportAmountScales.map((scale) => (
                          <DropdownMenuRadioItem
                            key={scale}
                            value={scale}
                            indicatorPosition="right"
                            disabled={columnPreference.amountScaleUnavailable}
                            onSelect={(event) => {
                              event.preventDefault();
                              void columnPreference.saveAmountScale(scale);
                            }}
                          >
                            <span aria-hidden="true" className="inline-flex size-4 shrink-0 items-center justify-center text-xs font-semibold text-muted-foreground">
                              {labels.amountScaleSymbols[scale]}
                            </span>
                            {labels.amountScales[scale]}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2 text-[13px]">
                  <Columns3 className="size-4 stroke-[1.5]" />
                  {labels.viewerColumnsRows}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-56 text-[13px]">
                  <DropdownMenuItem
                    disabled={!canReadReports || !columnLayoutOptions.length || columnPreference.loading}
                    onSelect={() => setColumnLayoutOpen(true)}
                  >
                    <Columns3 className="size-4 stroke-[1.5]" />
                    {getLocaleTexts().common.columnVisibility.layoutTitle}
                  </DropdownMenuItem>
                  <ColumnSizingMenu labels={commonLabels} disabled={!visibleReportColumns.length} showLabel={false} />
                  {supportsTotals && (
                    <>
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
                              checked={activeVisibleTotals.includes(key as ReportTotalKind)}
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
                              {key === 'consolidated'
                                ? <Sigma className="size-4 stroke-[1.5]" />
                                : <Coins className="size-4 stroke-[1.5]" />}
                              {label}
                            </DropdownMenuCheckboxItem>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      <DropdownMenuItem
                        disabled={
                          activeRowVisibility !== 'subtotals' &&
                          (loading ||
                            comparisonYears.length > 0 ||
                            !groupedRows.some((row) => row.rowType === 'subtotal'))
                        }
                        onSelect={(event) => {
                          event.preventDefault();
                          setRowVisibility(activeRowVisibility === 'subtotals' ? 'all' : 'subtotals');
                          setComparisonTab('table');
                          setCurrentPage(1);
                        }}
                      >
                        {activeRowVisibility === 'subtotals' ? (
                          <Rows3 className="size-4 stroke-[1.5]" />
                        ) : (
                          <ListCollapse className="size-4 stroke-[1.5]" />
                        )}
                        {activeRowVisibility === 'subtotals'
                          ? labels.rowVisibilityDetailed
                          : labels.rowVisibilitySummary}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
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

      {isReportFilesOpen && (
        <Dialog open={isReportFilesOpen} onOpenChange={setIsReportFilesOpen}>
          <ReportDialogContent
            title={labels.reportFiles}
            description={reportFilesSubtitle}
            icon={Archive}
            className="h-[90vh]"
          >
            <Suspense fallback={null}>
              <ReportFilesList
                snapshots={sectionSnapshots}
                loading={snapshotsLoading}
                searchPlaceholder={labels.templateSearchPlaceholder}
                searchAriaLabel={commonLabels.search}
                clearSearchLabel={commonLabels.ariaLabels.clearSearch}
                getReportName={getTemplateReportName}
                getDataSourceName={getDataSourceName}
                renderSummary={renderConfigurationSummary}
                dataSourceTooltip={activityLabels.dataSource}
                reportTooltip={activityLabels.report}
                onDownload={handleDownloadSnapshot}
                onBulkDownload={handleBulkDownloadSnapshots}
                onBulkDelete={handleBulkDeleteSnapshots}
                onBulkEmail={handleBulkEmailSnapshots}
                onClose={closeReportFiles}
                email={currentUser?.email}
                selectionScope={companyId}
                canDownload={canDownloadSnapshots}
                canDelete={canDeleteSnapshots}
                labels={reportFilesLabels}
              />
            </Suspense>
          </ReportDialogContent>
        </Dialog>
      )}

      <ReportTemplateDialog
        open={pendingSnapshotFormat !== null}
        onOpenChange={(open) => {
          if (!open && !snapshotBusy) setPendingSnapshotFormat(null);
        }}
        title={labels.generateFileTitle}
        description={reportSectionSubtitle}
        icon={FileDown}
        configurationTitle={labels.savedConfiguration}
        childrenTitle={labels.fileDetailsTitle}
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
          <div className="min-w-0">
            <Input
              id={`${idPrefix}-snapshot-name`}
              aria-label={labels.reportFileName}
              value={snapshotName}
              onChange={(event) => setSnapshotName(event.target.value)}
              placeholder={labels.reportFileName}
              maxLength={120}
              autoFocus
            />
          </div>
          <div className="flex h-9 items-center gap-2 text-sm text-muted-foreground">
            <span>{labels.reportFileFormat}:</span>
            <span className="text-foreground">
              {pendingSnapshotFormat === 'xlsx'
                ? labels.reportFileFormatExcel
                : labels.reportFileFormatPdf}
            </span>
          </div>
        </div>
      </ReportTemplateDialog>

      {isTemplatesListOpen && (
        <Suspense fallback={null}>
          <ReportTemplatesList
            open={isTemplatesListOpen}
            onOpenChange={setIsTemplatesListOpen}
            templates={sectionTemplates}
            loading={templatesLoading}
            error={templatesError}
            onRetry={() => void refreshTemplates()}
            idPrefix={idPrefix}
            clearSearchLabel={commonLabels.ariaLabels.clearSearch}
            description={reportSectionSubtitle}
            labels={templateListLabels}
            getReportName={getTemplateReportName}
            getDataSourceName={getDataSourceName}
            canLoadTemplate={canLoadTemplate}
            renderSummary={renderConfigurationSummary}
            onLoad={handleLoadTemplate}
            onDelete={setTemplateToDelete}
            onBulkDelete={handleBulkDeleteTemplates}
            canDelete={canDeleteTemplates}
          />
        </Suspense>
      )}

      <ReportTemplateDialog
        open={isSaveTemplateOpen}
        onOpenChange={(open) => {
          setIsSaveTemplateOpen(open);
          if (!open) setSaveAsNewTemplate(false);
        }}
        title={labels.saveTemplateTitle}
        description={reportSectionSubtitle}
        icon={FilePlus2}
        configurationTitle={labels.savedConfiguration}
        childrenTitle={labels.templateName}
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
        <Input
          id={`${idPrefix}-template-name`}
          aria-label={labels.templateName}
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

      {appliedContext.length > 0 && (
        <div className="databi-reveal min-w-0 shrink-0 print:hidden">
          <ExpandableListItem
            id={appliedContextId}
            title={labels.appliedReportContext}
            expanded={appliedContextExpanded}
            onExpandedChange={setAppliedContextExpanded}
          >
            <div className="max-h-[25vh] overflow-y-auto">
              <ConfigurationSummaryGrid fields={appliedContext} />
            </div>
          </ExpandableListItem>
        </div>
      )}
      <Card
        className={`flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-x-hidden p-4 ${comparisonYears.length > 0 || customerTreeActive ? 'overflow-y-auto' : 'overflow-hidden'}`}
      >
        <ReportControls
          id={`${idPrefix}-controls`}
          title={selectedReport?.name}
          titleLoading={
            !selectedReport &&
            (!permissionsReady ||
              (canReadReports &&
                (dataSourcesLoading ||
                  reportsLoading ||
                  (Boolean(selectedSourceId) && catalogSourceId !== selectedSourceId && !catalogError))))
          }
          showText={labels.showControls}
          hideText={labels.hideControls}
        >
          <div className="flex flex-col gap-4">
            <ReportSelector
              dataSources={dataSources}
              selectedSourceId={selectedSourceId}
              selectedReportKey={selectedReportKey}
              reports={catalogSourceId === selectedSourceId ? reports : []}
              labels={{
                ...labels,
                sourcePlaceholder:
                  !dataSourcesLoading && dataSources.length === 0
                    ? labels.noEligibleSources
                    : labels.sourcePlaceholder,
              }}
              onSourceChange={handleSourceChange}
              onReportChange={handleReportChange}
              loadingSources={!permissionsReady || (canReadReports && dataSourcesLoading && dataSources.length === 0)}
              loadingReports={
                canReadReports &&
                (reportsLoading ||
                  (Boolean(selectedSourceId) && catalogSourceId !== selectedSourceId && !catalogError))
              }
              disabled={
                (dataSourcesLoading && dataSources.length === 0) ||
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

            <search className="flex min-w-0 flex-col gap-3 [&>[data-slot=subsection-title]]:mb-2" aria-label={labels.selectFilters}>
              <SubseccionTitleGroup
                title={labels.selectFilters}
                ordinal={3}
              />
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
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
                {filterActions}
              </div>
              <div
                className={`grid min-w-0 items-end gap-3 ${
                  dateFilters.length > 0
                    ? isSalesReport
                      ? 'min-[1281px]:grid-cols-[minmax(11rem,0.8fr)_minmax(11rem,1fr)_minmax(11rem,1fr)_minmax(12rem,1fr)_minmax(16rem,4fr)]'
                      : 'min-[1281px]:grid-cols-[minmax(11rem,0.8fr)_minmax(11rem,1fr)_minmax(11rem,1fr)_minmax(16rem,4fr)]'
                    : ''
                }`}
              >
                {dateFilters.length > 0 && (
                  <div
                    className={`min-w-0 space-y-2 ${
                      isSalesReport || availableCurrencies.length > 0
                        ? 'min-[1281px]:col-span-3'
                        : 'min-[1281px]:col-span-4'
                    }`}
                  >
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                      <div className="col-span-2 min-w-0 flex flex-col gap-1.5 md:col-span-1">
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
                      <div className="min-w-0 flex flex-col gap-1.5">
                        <Label htmlFor={`${idPrefix}-start-date`}>{labels.startDate}</Label>
                        <DatePicker
                          id={`${idPrefix}-start-date`}
                          ariaLabel={`${labels.startDate} ${toDisplayDate(startDate) || labels.dateInputPlaceholder}`}
                          value={startDate}
                          placeholder={labels.dateInputPlaceholder}
                          onChange={(value) => handleDateInputChange('start', value)}
                          disabled={!selectedSourceId || !selectedReportKey || loading || Boolean(datePreset)}
                        />
                      </div>
                      <div className="min-w-0 flex flex-col gap-1.5">
                        <Label htmlFor={`${idPrefix}-end-date`}>{labels.endDate}</Label>
                        <DatePicker
                          id={`${idPrefix}-end-date`}
                          ariaLabel={`${labels.endDate} ${toDisplayDate(endDate) || labels.dateInputPlaceholder}`}
                          value={endDate}
                          placeholder={labels.dateInputPlaceholder}
                          onChange={(value) => handleDateInputChange('end', value)}
                          disabled={!selectedSourceId || !selectedReportKey || loading || Boolean(datePreset)}
                        />
                      </div>
                    </div>
                  </div>
                )}
                {isSalesReport && (
                  <div className="min-w-0 flex flex-col gap-1.5 min-[1281px]:col-start-4 min-[1281px]:row-start-1">
                    <Label htmlFor={`${idPrefix}-sales-customer-mode`}>
                      {labels.salesCustomerMode}
                    </Label>
                    <Select
                      value={salesCustomerMode}
                      onValueChange={(value) => {
                        if (!isSalesCustomerMode(value)) return;
                        setSalesCustomerMode(value);
                        setCurrencyFilter(ALL_CURRENCIES_VALUE);
                        setCurrentPage(1);
                      }}
                      disabled={loading || !selectedSourceId || !selectedReportKey}
                    >
                      <SelectTrigger id={`${idPrefix}-sales-customer-mode`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={DEFAULT_SALES_CUSTOMER_MODE}>
                          {labels.salesCustomerModes.customerCurrency}
                        </SelectItem>
                        <SelectItem value={SALES_CUSTOMER_MODES[1]}>
                          {labels.salesCustomerModes.consolidated}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {availableCurrencies.length > 0 && (
                  <div
                    className={`min-w-0 ${
                      dateFilters.length > 0
                        ? isSalesReport
                          ? 'min-[1281px]:col-start-5 min-[1281px]:row-start-1'
                          : 'min-[1281px]:col-start-4 min-[1281px]:row-start-1'
                        : ''
                    }`}
                  >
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
                  </div>
                )}
              </div>
            </search>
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
              <ToggleGroup
                value={activeComparisonTab}
                onValueChange={(value) => {
                  if (value === 'table' || value === 'totals') {
                    setComparisonTab(value);
                  }
                }}
                aria-label={labels.comparison}
              >
                <ToggleGroupItem value="table">{labels.comparisonByRows}</ToggleGroupItem>
                {supportsTotals && (
                  <ToggleGroupItem value="totals">{labels.comparisonTotals}</ToggleGroupItem>
                )}
              </ToggleGroup>
              {supportsTotals && activeComparisonTab === 'totals' && (
                <div className="min-w-0">
                  <ReportComparisonTotals
                    title={labels.comparison}
                    columns={screenComparisonColumns}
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
          <div className={`report-print-area flex w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden ${customerTreeActive ? 'min-h-72 print:min-h-0' : 'min-h-0'}`}>
            <div className="report-print-header">
              <h1>{selectedReport?.name ?? labels.title}</h1>
              <p>{labels.description}</p>
            </div>
            <div className="report-print-meta">
              {columnPreference.amountScale !== 'units' && (
                <p>{labels.amountScaleLegend[columnPreference.amountScale]}</p>
              )}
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
              {activePivotBy && (
                <p>
                  <strong>{labels.pivotBy}:</strong>{' '}
                  {groupingOptions.find((option) => option.key === activePivotBy)?.name ?? activePivotBy}
                </p>
              )}
              {filterStates.length > 0 && (
                <p>
                  <strong>{labels.filtersTitle}:</strong>{' '}
                  {filterStates
                    .map(
                      (filter) =>
                        `${filter.key} ${labels.filterOperators[filter.operator]}${isEmptyFilterOperator(filter.operator) ? '' : ` ${filter.values?.join(', ') ?? filter.value}`}`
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
                  filteredRowCount={displayedRowCount}
                  columns={reportDisplayColumns}
                  layoutKey={reportColumnLayoutKey}
                  rows={customerTreeDisplay?.rows ?? visibleRows}
                  summary={displayedSummary}
                  visibleTotals={activeVisibleTotals}
                  loading={loading || autoSelecting}
                  emptyText={labels.noResults}
                  initialStateText={labels.initialState}
                  loadingText={labels.loading}
                  resultsCountText={labels.resultsCount}
                  boolLabels={reportResultTextProps.boolLabels}
                  sortLabels={reportResultTextProps.sortLabels}
                  sortStates={customerTreeActive ? treeSortStates : activeSortStates}
                  persistentSortKeys={persistentSortKeys}
                  onSortColumnChange={handleReportSortColumnChange}
                  currentPage={currentPage}
                  totalPages={totalLocalPages}
                  pageSize={ITEMS_PER_PAGE}
                  onPageChange={setCurrentPage}
                  pagination={reportResultTextProps.pagination}
                />
              </div>
            </div>
            {browserPrinting && (
              <div className="report-print-only report-print-table-area">
                <ReportPrintTable
                  columns={visibleReportColumns}
                  rows={filteredRows}
                  summary={displayedSummary}
                  visibleTotals={activeVisibleTotals}
                  boolLabels={sharedBoolLabels}
                />
              </div>
            )}
            {browserPrinting && supportsTotals && comparison && comparisonPeriods && (
              <div className="report-print-only">
                <ReportComparisonTotals
                  title={labels.comparison}
                  columns={visibleComparisonColumns}
                  rows={comparisonTotalRows}
                  currencyLabel={labels.currency}
                  periods={comparisonPeriods}
                />
                <ReportComparisonTable
                  columns={screenComparisonColumns}
                  rows={comparisonDetailRows}
                  loading={false}
                  printMode
                  boolLabels={sharedBoolLabels}
                  pagination={sharedPaginationLabels}
                />
              </div>
            )}
          </div>
        )}
        {comparisonYears.length > 0 &&
          !loading &&
          comparison &&
          activeRowVisibility !== 'totals' &&
          comparisonDetailRows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">{labels.noResults}</p>
          )}
        {activeComparisonTab === 'table' &&
          (comparisonDetailRows.length > 0 || (loading && comparisonYears.length > 0)) && (
            <ReportComparisonTable
              columns={visibleComparisonColumns}
              rows={comparisonDetailRows}
              loading={loading}
              loadingText={labels.loading}
              boolLabels={sharedBoolLabels}
              pagination={sharedPaginationLabels}
            />
          )}
      </Card>
      {columnLayoutOpen && (
        <ColumnVisibilityModal
          open={columnLayoutOpen}
          onOpenChange={setColumnLayoutOpen}
          options={columnLayoutOptions}
          selectedValues={layoutSelection}
          defaultValues={defaultLayoutSelection}
          columnOrder={columnOrder}
          onApply={(selected, order) => {
            const activeKeys = new Set(columnLayoutOptions.map(option => option.value));
            const selectedKeys = new Set(selected);
            columnPreference.save([
              ...hiddenColumnKeys.filter(key => !activeKeys.has(key)),
              ...columnLayoutOptions.filter(option => !selectedKeys.has(option.value)).map(option => option.value),
            ], order && mergeColumnOrder(columnOrder, order));
          }}
          onReset={() => { void columnPreference.reset().catch(() => undefined); }}
          labels={{
            ...getLocaleTexts().common.columnVisibility,
            title: getLocaleTexts().common.columnVisibility.layoutTitle,
            description: getLocaleTexts().common.columnVisibility.layoutDescription,
          }}
          loading={columnPreference.loading}
        />
      )}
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

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ReportAliasDefinition } from '@ikxvxn/databi-sharedtypes';
import { isNumericParameterType, stableSerializeQuery as stableSerialize } from '@ikxvxn/databi-sharedtypes';
import {
  ChevronLeft,
  ChevronRight,
  Archive,
  Eye,
  FileDown,
  FileInput,
  FilePlus2,
  FileSpreadsheet,
  FilterX,
  ListPlus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
} from '@/components/ui/dialog';
import ModalFooter from '@/components/appModals/ModalFooter';
import ConfirmModal from '@/components/appModals/ConfirmModal';
import { ExpandableListItem } from '@/components/expandableListItem';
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
import { ResponsivePageAction } from '@/components/floatingActionButton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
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
import ReportPrintTable from '@/components/reports/ReportPrintTable';
import {
  ReportAdvancedFilters,
  type ReportAdvancedFiltersValue,
  type ReportFilterOperator,
  type ReportFilterState,
} from '@/components/reports/ReportAdvancedFiltersModal';
import ReportResults from '@/components/reports/ReportResults';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import {
  fetchReports,
  fetchReportComparisonYears,
  printReport,
  createReportTemplate,
  deleteReportTemplate,
  fetchReportTemplates,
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
  REPORT_GROUP_COLUMN_PREFIX,
  type ReportSortState,
} from '@/components/reports/reportViewUtils';
import { mapReportAliases } from '@/components/reports/reportCatalogUtils';
import {
  buildComparisonColumns,
  buildMultiComparisonResponse,
  buildPivotReport,
  buildReportColumns,
  buildReportGroupingOptions,
  type ReportPivotAggregation,
  type ReportPivotDimension,
  type ReportPivotState,
} from '@/components/reports/reportColumnUtils';
import { buildExportSections } from '@/components/reports/reportExportSections';
import { filterComparisonRows } from '@/components/reports/reportComparisonUtils';
import CurrencySelector, { ALL_CURRENCIES_VALUE } from '@/components/CurrencySelector';

const ITEMS_PER_PAGE = 50;

interface ReportViewerLabels {
  title: string;
  description: string;
  selectSource: string;
  sourcePlaceholder: string;
  selectReport: string;
  reportPlaceholder: string;
  selectFilters: string;
  searchPlaceholder: string;
  startDate: string;
  endDate: string;
  datePreset: string;
  datePresetPlaceholder: string;
  datePresetClear: string;
  customPeriod: string;
  datePresets: Record<DatePresetKey, string>;
  advancedFilters: string;
  advancedFiltersDescription: string;
  timeFiltersTitle: string;
  timeFiltersDescription: string;
  groupingTitle: string;
  groupingDescription: string;
  filtersTitle: string;
  filtersDescription: string;
  filterOperatorPlaceholder: string;
  dateInputPlaceholder: string;
  secondFilterValuePlaceholder: string;
  sortAscending: string;
  sortDescending: string;
  addGrouping: string;
  addFilter: string;
  filterOperators: Record<ReportFilterOperator, string>;
  remove: string;
  close: string;
  applyFilters: string;
  clearFilters: string;
  export: string;
  comparison: string;
  comparisonByRows: string;
  comparisonTotals: string;
  comparePreviousYear: string;
  comparePreviousYearDescription: string;
  currentPeriod: string;
  previousPeriod: string;
  change: string;
  changePercent: string;
  downloadExcel: string;
  downloadPdf: string;
  printReport: string;
  downloadError: string;
  groupBy: string;
  groupTotal: string;
  emptyGroup: string;
  noGrouping: string;
  pivotBy: string;
  pivotDescription: string;
  pivotNone: string;
  pivotAggregation: string;
  pivotAggregations: { sum: string };
  pivotRowMode: string;
  pivotRowModes: { detail: string; columnTotals: string };
  filterValuePlaceholder: string;
  loading: string;
  noResults: string;
  initialState: string;
  noEligibleSources: string;
  pagination: { ariaLabel: string };
  currency: string;
  allCurrencies: string;
  saveTemplate: string;
  createTemplateFromCurrent: string;
  saveAs: string;
  saveTemplateTitle: string;
  saveTemplateDescription: string;
  templateName: string;
  templateNamePlaceholder: string;
  templateSaved: string;
  saveAsNewTemplate: string;
  saveWithDifferentName: string;
  templateNameAlreadyExists: string;
  savedConfiguration: string;
  savedReport: string;
  savedDateRange: string;
  savedCurrency: string;
  savedSearch: string;
  savedGrouping: string;
  savedPivot: string;
  savedComparison: string;
  savedAdvancedFilters: string;
  templates: string;
  viewSavedTemplates: string;
  viewSavedTemplatesDescription: string;
  reportsMenu: string;
  viewGeneratedReports: string;
  actionsMenu: string;
  noTemplates: string;
  loadTemplate: string;
  deleteTemplate: string;
  templateLoaded: string;
  templateDeleted: string;
  templateDeleteError: string;
  overwriteTemplate: string;
  loadTemplateTitle: string;
  loadTemplateDescription: string;
  confirmLoadTemplate: string;
  deleteTemplateTitle: string;
  confirmDeleteTemplate: string;
  duplicateTemplateTitle: string;
  duplicateTemplateDescription: string;
  generateFile: string;
  reportFiles: string;
  noReportFiles: string;
  reportFileStatus: string;
  reportFilePending: string;
  reportFileCompleted: string;
  reportFileFailed: string;
  reportFileFailureDetails: string;
  reportFileDownload: string;
  reportFileActions: string;
  reportFileFormatExcel: string;
  reportFileFormatPdf: string;
  reportFilePreview: string;
  reportFilePreviewTitle: string;
  reportFilePreviewLoading: string;
  reportFilePreviewError: string;
  reportFilePreviewEmpty: string;
  reportFilePreviewClose: string;
  reportFilePreviewTruncated: (shown: number, total: number) => string;
  reportFilesPagination: string;
  comparisonYearsLoading: string;
  comparisonYearsNone: string;
  reportFileDelete: string;
  reportFileGenerated: string;
  reportFileDeleted: string;
  reportFileError: string;
  reportFileFormat: string;
  reportFileDate: string;
  reportFileName: string;
  generateFileTitle: string;
  generateFileDescription: string;
  confirmGenerateFile: string;
}

interface ReportViewerCommonLabels {
  search: string;
  previous: string;
  next: string;
  cancel: string;
  boolTrue: string;
  boolFalse: string;
  ariaLabels: {
    clearSearch: string;
    goToPage: string;
    sortAscending: string;
    sortDescending: string;
    sortUnsorted: string;
  };
}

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
  reportLabels?: Record<string, string>;
  reportAliases?: Record<string, ReportAliasDefinition>;
  idPrefix?: string;
  createValidator: () => ReportValidator;
  exportReport: (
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

/** Restaura una fecha valida del servidor en el control ISO. */
function fromBackendDate(value: unknown): string {
  if (typeof value !== 'string') return '';
  return toIsoDateFromDisplay(value.replaceAll('-', '/'));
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
export default function ReportViewer({
  labels,
  commonLabels,
  icon: Icon,
  reportLabels = {},
  reportAliases = {},
  idPrefix = 'report',
  createValidator,
  exportReport,
}: ReportViewerProps) {
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const { error, handleError, clearError } = useErrorHandler();
  const initialRange = useMemo(getInitialDateRange, []);
  const validator = useMemo(createValidator, [createValidator]);

  const [reports, setReports] = useState<ClientReportDefinition[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [selectedReportKey, setSelectedReportKey] = useState('');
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
  const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false);
  const [isTemplatesListOpen, setIsTemplatesListOpen] = useState(false);
  const [saveAsNewTemplate, setSaveAsNewTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [loadedTemplateId, setLoadedTemplateId] = useState<string | null>(null);
  const [duplicateSaveAsNew, setDuplicateSaveAsNew] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<ReportTemplate | null>(null);
  const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);
  const pendingTemplateLoadRef = useRef<string | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<ReportTemplate | null>(null);
  const [duplicateTemplateWarning, setDuplicateTemplateWarning] = useState<ReportTemplate | null>(
    null
  );
  const [snapshots, setSnapshots] = useState<ReportSnapshot[]>([]);
  const [snapshotsLoading, setSnapshotsLoading] = useState(false);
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
  const [printRows, setPrintRows] = useState<Record<string, unknown>[] | null>(null);
  const [printComparisonRows, setPrintComparisonRows] = useState<Record<string, unknown>[] | null>(
    null
  );
  const [pendingPrint, setPendingPrint] = useState(false);
  const [comparisonYears, setComparisonYears] = useState<number[]>([]);
  const [activeComparisonYear, setActiveComparisonYear] = useState<number | null>(null);
  const [showAllComparisonYears, setShowAllComparisonYears] = useState(false);
  const [comparisonTab, setComparisonTab] = useState<'table' | 'totals'>('table');
  const [availableComparisonYears, setAvailableComparisonYears] = useState<number[]>([]);
  const [comparisonYearsKnown, setComparisonYearsKnown] = useState(false);
  const [currencyFilter, setCurrencyFilter] = useState(ALL_CURRENCIES_VALUE);
  const [availableCurrencies, setAvailableCurrencies] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const { searchQuery, setSearchQuery, debouncedSearch } = useDebouncedSearch('', 300);

  useEffect(() => {
    let cancelled = false;
    setTemplatesLoading(true);
    fetchReportTemplates()
      .then((items) => {
        if (!cancelled) setTemplates(items);
      })
      .catch(() => {
        if (!cancelled) setTemplates([]);
      })
      .finally(() => {
        if (!cancelled) setTemplatesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSnapshotsLoading(true);
    fetchReportSnapshots()
      .then((items) => {
        if (!cancelled) setSnapshots(items);
      })
      .catch(() => {
        if (!cancelled) setSnapshots([]);
      })
      .finally(() => {
        if (!cancelled) setSnapshotsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!snapshots.some((snapshot) => snapshot.status === 'pending')) return;
    let cancelled = false;
    const interval = window.setInterval(async () => {
      try {
        const items = await fetchReportSnapshots();
        if (cancelled) return;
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
        // Preserve the current history while a transient polling request fails.
      }
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [snapshots]);

  const selectedReport = useMemo(
    () => reports.find((report) => report.key === selectedReportKey),
    [reports, selectedReportKey]
  );
  const reportActionsDisabled =
    loading || reportsLoading || dataSourcesLoading || !selectedReport || !selectedSourceId;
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
  const pivotRowDimensions = useMemo<ReportPivotDimension[]>(() => {
    const reportDimensions = (selectedReport?.columns ?? [])
      .filter(
        (column) =>
          column.key !== 'groupValue' &&
          !isNumericParameterType(column.type ?? '')
      )
      .map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type,
      }));
    const groupingDimensions = groupBy.flatMap((group) => {
      const parameter = groupingOptions.find((item) => item.key === group.key);
      return parameter ? [{ key: parameter.key, label: parameter.name, type: parameter.type }] : [];
    });
    const hasCurrency = allRows.some((row) =>
      Object.prototype.hasOwnProperty.call(row, 'currency')
    );
    const dimensions =
      pivotRowMode === 'columnTotals' ? [] : [...reportDimensions, ...groupingDimensions];
    const nonCurrencyDimensions = dimensions.filter((dimension) => dimension.key !== 'currency');
    const orderedDimensions =
      hasCurrency && pivotRowMode !== 'columnTotals'
        ? [{ key: 'currency', label: 'Moneda', type: 'string' }, ...nonCurrencyDimensions]
        : hasCurrency
          ? [{ key: 'currency', label: 'Moneda', type: 'string' }]
          : nonCurrencyDimensions;
    return orderedDimensions;
  }, [allRows, groupBy, groupingOptions, pivotRowMode, selectedReport]);
  const currencyFormatter = useMemo(
    () => new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    []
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
  const pivotResult = useMemo(() => {
    if (!pivotBy || !selectedReport) return null;
    const parameter = selectedReport.parameters?.find((item) => item.key === pivotBy);
    if (!parameter) return null;
    const pivotSourceRows = applyLocalFilters(
      allRows.filter((row) => row.rowType !== 'subtotal'),
      {
        filters: normalFilters,
        search: debouncedSearch,
        columns: selectedReport.columns,
      }
    );
    return buildPivotReport(
      pivotSourceRows,
      { key: pivotBy, label: parameter.name } satisfies ReportPivotState,
      pivotRowDimensions,
      selectedReport.columns ?? [],
      labels.emptyGroup,
      labels.groupTotal,
      pivotAggregation,
      pivotRowMode === 'detail',
      currencyFormatter
    );
  }, [
    allRows,
    currencyFormatter,
    debouncedSearch,
    normalFilters,
    labels.groupTotal,
    labels.emptyGroup,
    pivotBy,
    pivotAggregation,
    pivotRowDimensions,
    pivotRowMode,
    selectedReport,
  ]);
  const reportColumns = pivotResult?.columns ?? baseReportColumns;
  const activeSortStates = useMemo(
    () => [
      ...groupBy.map((group, index) => ({
        key: getGroupColumnKey(index),
        direction: group.direction,
      })),
      ...(sortState ? [sortState] : []),
    ],
    [groupBy, sortState]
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

  useEffect(() => {
    if (!selectedSourceId) {
      setReports([]);
      setReportsLoading(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setReportsLoading(true);
    setReports([]);

    fetchReports(selectedSourceId, controller.signal)
      .then((catalog) => {
        if (!cancelled) {
          setReports(
            catalog.reports.map((report) => mapReportAliases(report, reportAliases[report.key]))
          );
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setReports([]);
          handleError(requestError);
        }
      })
      .finally(() => {
        if (!cancelled) setReportsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [handleError, reportAliases, selectedSourceId]);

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

    const validation = validator.validate({
      sourceId: selectedSourceId,
      reportKey: selectedReportKey,
      startDate,
      endDate,
    });
    setFieldErrors(validation.fieldErrors);
    if (!validation.success) return;

    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setComparisonYearsKnown(false);
    setAvailableComparisonYears([]);
    clearError();

    const request: ReportRequest = {
      externalDbId: selectedSourceId,
      currency: currencyFilter,
      filters: {
        startDate: toBackendDate(startDate),
        endDate: toBackendDate(endDate),
      },
      ...(comparisonYears.length > 0 &&
      isCurrentYearDateRange(toDisplayDate(startDate), toDisplayDate(endDate))
        ? { comparison: { enabled: true, years: comparisonYears } }
        : {}),
    };

    exportReport(selectedReport, request, controller.signal)
      .then((response) => {
        if (!cancelled) {
          const responseComparisonYears = response.comparisonOptions?.availableYears ?? [];
          setAllRows(response.data);
          setAvailableComparisonYears(responseComparisonYears);
          setComparisonYearsKnown(Boolean(response.comparisonOptions));
          if (currencyFilter === ALL_CURRENCIES_VALUE) {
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
          if (comparisonYears.length > 0) {
            setActiveComparisonYear((currentYear) =>
              currentYear && responseComparisonYears.includes(currentYear)
                ? currentYear
                : (responseComparisonYears[0] ?? null)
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
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    clearError,
    currencyFilter,
    endDate,
    handleError,
    selectedReport,
    selectedReportKey,
    selectedSourceId,
    startDate,
    labels.templateLoaded,
    validator,
    datePresetRefreshKey,
    comparisonYears,
    exportReport,
  ]);

  const filteredSourceRows = useMemo(
    () =>
      applyLocalFilters(allRows, {
        filters: normalFilters,
        search: debouncedSearch,
        columns: selectedReport?.columns,
      }),
    [allRows, debouncedSearch, normalFilters, selectedReport]
  );
  const filteredRows = useMemo(
    () =>
      pivotResult
        ? pivotResult.rows
        : buildLocalReportRows(
            filteredSourceRows,
            {
              groupBy,
              sortState,
              groupTotalLabel: labels.groupTotal,
              emptyGroupLabel: labels.emptyGroup,
            },
            reportColumns
          ),
    [
      filteredSourceRows,
      groupBy,
      labels.emptyGroup,
      labels.groupTotal,
      pivotResult,
      reportColumns,
      sortState,
    ]
  );
  const displayedSummary = useMemo(
    () =>
      pivotResult
        ? null
        : calculateLocalSummary(summary, filteredSourceRows, selectedReport?.columns ?? []),
    [filteredSourceRows, pivotResult, selectedReport, summary]
  );
  const totalLocalPages = Math.ceil(filteredRows.length / ITEMS_PER_PAGE);
  const visibleRows = filteredRows.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filterStates, groupBy, pivotBy]);

  useEffect(() => {
    if (!pendingPrint) return;

    const finishPrint = () => {
      setPendingPrint(false);
      setPrintRows(null);
      setPrintComparisonRows(null);
    };
    window.addEventListener('afterprint', finishPrint);
    const frame = window.requestAnimationFrame(() => window.print());

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', finishPrint);
    };
  }, [pendingPrint]);
  const hasDateError = Boolean(
    fieldErrors.startDate || fieldErrors.endDate || (startDate && endDate && startDate > endDate)
  );

  const visibleComparison = useMemo(() => {
    const available = getFilterParameters(comparisonYears);
    const filters = filterStates.filter((filter) =>
      available.some((parameter) => parameter.key === filter.key)
    );
    return filterComparisonRows(comparison, filters, debouncedSearch, comparisonColumns);
  }, [
    comparison,
    comparisonColumns,
    comparisonYears,
    debouncedSearch,
    filterStates,
    getFilterParameters,
  ]);
  const exportSections = buildExportSections(
    filteredRows,
    displayedSummary,
    visibleComparison,
    reportColumns,
    comparisonColumns,
    { title: labels.title, comparison: labels.comparison },
    comparisonYears.length > 0
  );
  const renderedComparisonRows = printComparisonRows ?? visibleComparison?.data ?? [];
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

  const snapshotFilters = {
    startDate: toBackendDate(startDate),
    endDate: toBackendDate(endDate),
    currency: currencyFilter,
    search: searchQuery,
    groupBy,
    filterBy: filterStates,
    pivotBy,
    pivotAggregation,
    pivotRowMode,
    comparison:
      comparisonYears.length > 0 ? { enabled: true, years: comparisonYears } : { enabled: false },
  };

  /** Prepara la confirmacion de generacion de un archivo en el formato solicitado. */
  const handleGenerateSnapshot = (format: ReportSnapshotFormat) => {
    setSnapshotName(selectedReport?.name ?? '');
    setPendingSnapshotFormat(format);
  };

  const handleViewGeneratedReports = () => {
    setIsReportFilesOpen(true);
  };

  const handleConfirmSnapshot = async () => {
    if (!pendingSnapshotFormat || !selectedReport || !selectedSourceId) return;
    const trimmedSnapshotName = snapshotName.trim();
    if (!trimmedSnapshotName) {
      toast.error(labels.reportFileName);
      return;
    }
    setSnapshotBusy(true);
    try {
      await createReportSnapshot({
        format: pendingSnapshotFormat,
        reportName: trimmedSnapshotName,
        reportKey: selectedReport.key,
        externalDbId: selectedSourceId,
        filters: snapshotFilters,
        visibleColumns: reportColumns.map((column) => column.key),
        rows: filteredRows,
        columns: reportColumns.map((column) => ({
          key: column.key,
          label: column.label,
          format: column.exportFormat,
        })),
        sections: exportSections,
      });
      toast.success(labels.reportFileGenerated);
      const items = await fetchReportSnapshots();
      setSnapshots(items);
    } catch (requestError: unknown) {
      handleError(requestError);
    } finally {
      setSnapshotBusy(false);
      setPendingSnapshotFormat(null);
    }
  };

  const handleDownloadSnapshot = async (snapshot: ReportSnapshot) => {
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
      handleError(requestError);
    }
  };

  const handleDeleteSnapshot = async (snapshot: ReportSnapshot) => {
    try {
      await deleteReportSnapshot(snapshot.id);
      setSnapshots((current) => current.filter((item) => item.id !== snapshot.id));
      toast.success(labels.reportFileDeleted);
    } catch (requestError: unknown) {
      handleError(requestError);
    }
  };

  const handleSaveTemplate = async ({
    saveAsNew = false,
    skipDuplicateWarning = false,
  }: { saveAsNew?: boolean; skipDuplicateWarning?: boolean } = {}) => {
    if (!selectedReport || !selectedSourceId || !templateName.trim()) return;
    setSavingTemplate(true);
    try {
      const shouldCreateNew = saveAsNew || !loadedTemplateId;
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
        filters: snapshotFilters,
        visibleColumns: reportColumns.map((column) => column.key),
      };
      const duplicateConfiguration = !skipDuplicateWarning && shouldCreateNew
        ? templates.find(
          (template) =>
            template.reportKey === payload.reportKey &&
            template.externalDbId === payload.externalDbId &&
            stableSerialize(template.filters) === stableSerialize(payload.filters) &&
            [...template.visibleColumns].sort().join('|') ===
              [...payload.visibleColumns].sort().join('|')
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
      setTemplates((items) => {
        const withoutSaved = items.filter((item) => item.id !== saved.id);
        return [saved, ...withoutSaved];
      });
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
    setSelectedSourceId(template.externalDbId);
    setSelectedReportKey(template.reportKey);
    const filters = template.filters;
    setStartDate(fromBackendDate(filters.startDate) || initialRange.startDate);
    setEndDate(fromBackendDate(filters.endDate) || initialRange.endDate);
    setCurrencyFilter(
      typeof filters.currency === 'string' ? filters.currency : ALL_CURRENCIES_VALUE
    );
    setSearchQuery(typeof filters.search === 'string' ? filters.search : '');
    setGroupBy(Array.isArray(filters.groupBy) ? (filters.groupBy as ReportSortState[]) : []);
    setFilterStates(
      Array.isArray(filters.filterBy) ? (filters.filterBy as ReportFilterState[]) : []
    );
    setPivotBy(typeof filters.pivotBy === 'string' ? filters.pivotBy : '');
    setPivotAggregation('sum');
    setPivotRowMode(filters.pivotRowMode === 'columnTotals' ? 'columnTotals' : 'detail');
    const comparison = filters.comparison;
    const savedComparisonYears =
      comparison && typeof comparison === 'object'
        ? (comparison as { years?: unknown }).years
        : undefined;
    setComparisonYears(
      Array.isArray(savedComparisonYears)
        ? savedComparisonYears.filter((year): year is number => typeof year === 'number')
        : []
    );
    setTemplateName(template.name);
    setLoadedTemplateId(template.id);
    pendingTemplateLoadRef.current = template.id;
    setPendingTemplate(null);
  };

  const handleDeleteTemplate = async () => {
    if (!templateToDelete) return false;
    try {
      await deleteReportTemplate(templateToDelete.id);
      setTemplates((items) => items.filter((item) => item.id !== templateToDelete.id));
      if (loadedTemplateId === templateToDelete.id) {
        setLoadedTemplateId(null);
        setTemplateName('');
      }
      toast.success(labels.templateDeleted);
      setTemplateToDelete(null);
      if (expandedTemplateId === templateToDelete.id) setExpandedTemplateId(null);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : labels.templateDeleteError);
      return false;
    }
  };

  const handlePrint = async () => {
    if (!selectedReport || !selectedSourceId) return;
    await printReport(
      selectedReport,
      {
        externalDbId: selectedSourceId,
        currency: currencyFilter,
        filters: {
          startDate: toBackendDate(startDate),
          endDate: toBackendDate(endDate),
        },
        ...(comparisonYears.length > 0
          ? { comparison: { enabled: true, years: comparisonYears } }
          : {}),
      },
      reportColumns.map((column) => column.key),
      exportSections
    );
  };

  const getTemplateReportName = (reportKey: string) =>
    reportAliases[reportKey]?.name ??
    reports.find((report) => report.key === reportKey)?.name ??
    reportLabels[reportKey] ?? reportKey;

  /** Resuelve la etiqueta visible de un campo al presentar la configuracion guardada. */
  const getTemplateFieldLabel = (reportKey: string, key: string) =>
    reportAliases[reportKey]?.columns?.[key] ??
    reportAliases[reportKey]?.parameters?.[key] ??
    reports
      .find((report) => report.key === reportKey)
      ?.columns?.find((column) => column.key === key)?.label ??
    reports
      .find((report) => report.key === reportKey)
      ?.parameters?.find((parameter) => parameter.key === key)?.name ??
    key;

  /** Presenta la configuracion de una plantilla sin ejecutar el reporte. */
  const renderConfigurationSummary = (
    template: Pick<ReportTemplate, 'reportKey' | 'filters'>
  ) => {
    const comparison = template.filters.comparison;
    const comparisonYears =
      comparison && typeof comparison === 'object' && 'years' in comparison
        ? comparison.years
        : undefined;
    const groupBy = Array.isArray(template.filters.groupBy) ? template.filters.groupBy : [];
    const filterBy = Array.isArray(template.filters.filterBy) ? template.filters.filterBy : [];
    const fields = [
      {
        label: labels.savedReport,
        value: getTemplateReportName(template.reportKey),
      },
      {
        label: labels.savedDateRange,
        value: [template.filters.startDate, template.filters.endDate].filter(Boolean).join(' - '),
      },
      {
        label: labels.savedCurrency,
        value: template.filters.currency === ALL_CURRENCIES_VALUE
          ? labels.allCurrencies : String(template.filters.currency ?? ''),
      },
      { label: labels.savedSearch, value: String(template.filters.search ?? '') },
      {
        label: labels.savedGrouping,
        value: groupBy.map((group) => {
          const key = typeof group === 'object' && group && 'key' in group
            ? String(group.key) : String(group);
          return getTemplateFieldLabel(template.reportKey, key);
        }).join(', '),
      },
      {
        label: labels.savedPivot,
        value: typeof template.filters.pivotBy === 'string' && template.filters.pivotBy
          ? getTemplateFieldLabel(template.reportKey, template.filters.pivotBy) : '',
      },
      {
        label: labels.savedComparison,
        value: Array.isArray(comparisonYears) ? comparisonYears.join(', ') : '',
      },
      {
        label: labels.savedAdvancedFilters,
        value: filterBy.map((filter) => {
          if (typeof filter !== 'object' || !filter) return String(filter);
          const item = filter as {
            key?: unknown;
            operator?: unknown;
            value?: unknown;
            secondValue?: unknown;
          };
          const operator = labels.filterOperators[item.operator as ReportFilterOperator] ?? '';
          return `${getTemplateFieldLabel(template.reportKey, String(item.key ?? ''))}: ${operator} ${String(item.value ?? '')}${item.secondValue !== undefined && item.secondValue !== '' ? ` - ${String(item.secondValue)}` : ''}`;
        }).join('; '),
      },
    ];

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.filter((field) => field.value.trim()).map((field) => (
            <DetailField key={field.label} label={field.label} value={field.value} />
          ))}
        </div>
    );
  };

  /** Cambia la fuente y descarta selecciones y resultados que pertenecen a la anterior. */
  const handleSourceChange = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    setSelectedReportKey('');
    setReports([]);
    setReportsLoading(false);
    setAllRows([]);
    setAvailableCurrencies([]);
    setCurrencyFilter(ALL_CURRENCIES_VALUE);
    setSummary(null);
    setComparison(null);
    setActiveComparisonYear(null);
    setShowAllComparisonYears(false);
    setLoading(false);
    setDatePreset('');
    setCustomPeriodActive(false);
    setCurrentPage(1);
    setSortState(null);
    setCurrencyFilter(ALL_CURRENCIES_VALUE);
    clearError();
  };

  /** Consulta historicos solo al abrir el selector; reutiliza los del periodo aplicado mientras no cambie. */
  const loadComparisonYears = useCallback(
    async (startDateInput: string, endDateInput: string, signal?: AbortSignal): Promise<number[]> => {
      const start = toIsoDateFromDisplay(startDateInput);
      const end = toIsoDateFromDisplay(endDateInput);
      if (!selectedReport || !selectedSourceId || !start || !end) return [];
      const response = await fetchReportComparisonYears(selectedReport, {
        externalDbId: selectedSourceId,
        currency: currencyFilter,
        filters: { startDate: toBackendDate(start), endDate: toBackendDate(end) },
      }, signal);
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
    setPrintComparisonRows(null);
    setActiveComparisonYear(null);
    setShowAllComparisonYears(false);
  }, [startDate, endDate, comparisonYearsCount]);
  /** Cambia el reporte y reinicia sus opciones dependientes. */
  const handleReportChange = (reportKey: string) => {
    setSelectedReportKey(reportKey);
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
      setDatePresetRefreshKey((currentKey) => currentKey + 1);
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
    setFilterStates([]);
    setSearchQuery('');
    setComparisonYears([]);
    setComparison(null);
    setPrintComparisonRows(null);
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
    setPivotBy(value.pivot.key);
    setPivotAggregation(value.pivot.aggregation);
    setPivotRowMode(value.pivot.rowMode);
    setComparisonYears(value.comparisonYears);
    const hasComparisonYears = value.comparisonYears.length > 0;
    setComparisonTab('table');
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
    comparisonYears.length > 0 ||
    sortState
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
        getFilterParameters={getFilterParameters}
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
          customPeriod: labels.customPeriod,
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
          noGrouping: labels.noGrouping,
          filterValuePlaceholder: labels.filterValuePlaceholder,
          filterOperatorPlaceholder: labels.filterOperatorPlaceholder,
          dateInputPlaceholder: labels.dateInputPlaceholder,
          secondFilterValuePlaceholder: labels.secondFilterValuePlaceholder,
          sortAscending: labels.sortAscending,
          sortDescending: labels.sortDescending,
          addGrouping: labels.addGrouping,
          addFilter: labels.addFilter,
          remove: labels.remove,
          close: labels.applyFilters,
          cancel: commonLabels.cancel,
          pivotBy: labels.pivotBy,
          pivotDescription: labels.pivotDescription,
          pivotNone: labels.pivotNone,
          pivotAggregation: labels.pivotAggregation,
          pivotAggregations: labels.pivotAggregations,
          pivotRowMode: labels.pivotRowMode,
          pivotRowModes: labels.pivotRowModes,
          comparePreviousYear: labels.comparePreviousYear,
          comparePreviousYearDescription: labels.comparePreviousYearDescription,
          comparisonYearsLoading: labels.comparisonYearsLoading,
          comparisonYearsNone: labels.comparisonYearsNone,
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ResponsivePageAction
                icon={ListPlus}
                ariaLabel={labels.actionsMenu}
              >
                {labels.actionsMenu}
              </ResponsivePageAction>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="bottom" align="end" sideOffset={8} className="w-64 text-[13px]">
              <DropdownMenuLabel>{labels.reportsMenu}</DropdownMenuLabel>
              <DropdownMenuItem onSelect={handleViewGeneratedReports}>
                <Archive className="size-4 stroke-[1.5]" />
                {labels.viewGeneratedReports}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  className="gap-2 text-[13px]"
                  disabled={reportActionsDisabled || snapshotBusy}
                >
                  <FileDown className="size-4 stroke-[1.5]" />
                  {labels.saveAs}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-40 text-[13px]">
                  <DropdownMenuItem onSelect={() => handleGenerateSnapshot('pdf')}>
                    <FileDown className="size-4 stroke-[1.5]" />
                    {labels.reportFileFormatPdf}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleGenerateSnapshot('xlsx')}>
                    <FileSpreadsheet className="size-4 stroke-[1.5]" />
                    {labels.reportFileFormatExcel}
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem
                disabled={reportActionsDisabled}
                onSelect={() => void handlePrint()}
              >
                <Printer className="size-4 stroke-[1.5]" />
                {labels.printReport}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{labels.templates}</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setIsTemplatesListOpen(true)}>
                <Eye className="size-4 stroke-[1.5]" />
                {labels.viewSavedTemplates}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={reportActionsDisabled}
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

      <Dialog
        open={isReportFilesOpen}
        onOpenChange={setIsReportFilesOpen}
      >
        <ReportDialogContent title={labels.reportFiles} description={labels.viewGeneratedReports} icon={Archive}>
          <div className="overflow-x-auto">
            <ReportFilesList
              snapshots={snapshots}
              loading={snapshotsLoading}
              onDownload={(snapshot) => void handleDownloadSnapshot(snapshot)}
              onDelete={(snapshot) => void handleDeleteSnapshot(snapshot)}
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
          reportKey: selectedReportKey,
          filters: snapshotFilters,
        })}
        footer={{
          secondaryText: commonLabels.cancel,
          onSecondary: () => setPendingSnapshotFormat(null),
          secondaryDisabled: snapshotBusy,
          primaryText: labels.confirmGenerateFile,
          onPrimary: () => void handleConfirmSnapshot(),
          primaryDisabled: snapshotBusy || !snapshotName.trim(),
          primaryLoading: snapshotBusy,
        }}
      >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-snapshot-name`}>{labels.reportFileName}</Label>
              <Input id={`${idPrefix}-snapshot-name`} value={snapshotName}
                onChange={(event) => setSnapshotName(event.target.value)}
                placeholder={labels.reportFileName} maxLength={120} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label>{labels.reportFileFormat}</Label>
              <p className="text-sm">{pendingSnapshotFormat === 'xlsx' ? labels.reportFileFormatExcel : labels.reportFileFormatPdf}</p>
            </div>
          </div>
      </ReportTemplateDialog>

      <Dialog open={isTemplatesListOpen} onOpenChange={(open) => {
        setIsTemplatesListOpen(open);
        if (!open) setExpandedTemplateId(null);
      }}>
        <ReportDialogContent title={labels.viewSavedTemplates} description={labels.viewSavedTemplatesDescription} icon={Archive}>
          <div className="max-h-[60vh] overflow-y-auto">
            {templatesLoading && templates.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">{labels.loading}</p>
            ) : templates.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">{labels.noTemplates}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {templates.map((template) => (
                  <ExpandableListItem
                    key={template.id}
                    id={`${idPrefix}-template-${template.id}`}
                    title={template.name}
                    description={<span className="text-xs text-muted-foreground">{getTemplateReportName(template.reportKey)}</span>}
                    icon={<span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[var(--databi-primary)]"><FilePlus2 className="size-4" aria-hidden="true" /></span>}
                    expanded={expandedTemplateId === template.id}
                    onExpandedChange={(expanded) => setExpandedTemplateId(expanded ? template.id : null)}
                    actions={
                      <>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon"
                              aria-label={`${labels.loadTemplate}: ${template.name}`}
                              onClick={() => {
                                setIsTemplatesListOpen(false);
                                setExpandedTemplateId(null);
                                setPendingTemplate(template);
                              }}>
                              <FileInput className="size-4 text-[var(--databi-primary)]" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">{labels.loadTemplate}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon"
                              aria-label={`${labels.deleteTemplate}: ${template.name}`}
                              onClick={() => setTemplateToDelete(template)}>
                              <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">{labels.deleteTemplate}</TooltipContent>
                        </Tooltip>
                      </>
                    }
                  >
                    <section className="space-y-3 border-t border-border py-3">
                      <h3 className="text-sm font-semibold">{labels.savedConfiguration}</h3>
                      <div className="rounded-md bg-muted/40 p-3">
                        {renderConfigurationSummary(template)}
                      </div>
                    </section>
                  </ExpandableListItem>
                ))}
              </div>
            )}
          </div>
          <ModalFooter primaryText={labels.close} onPrimary={() => setIsTemplatesListOpen(false)} />
        </ReportDialogContent>
      </Dialog>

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
          reportKey: selectedReportKey,
          filters: snapshotFilters,
        })}
        footer={{
          secondaryText: commonLabels.cancel,
          onSecondary: () => setIsSaveTemplateOpen(false),
          primaryText: loadedTemplateId && !saveAsNewTemplate ? labels.overwriteTemplate : labels.saveTemplate,
          onPrimary: () => void handleSaveTemplate({ saveAsNew: saveAsNewTemplate }),
          primaryDisabled: savingTemplate || !templateName.trim(),
          primaryLoading: savingTemplate,
          extraButton: loadedTemplateId && !saveAsNewTemplate ? {
            text: labels.saveAsNewTemplate,
            onClick: () => void handleSaveTemplate({ saveAsNew: true }),
            disabled: savingTemplate || !templateName.trim(),
          } : undefined,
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
        <ReportDialogContent title={labels.duplicateTemplateTitle} description={labels.duplicateTemplateDescription} icon={FilePlus2}>
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm font-medium">
            {duplicateTemplateWarning?.name}
          </p>
          <ModalFooter
            secondaryText={commonLabels.cancel}
            onSecondary={() => setDuplicateTemplateWarning(null)}
            primaryText={labels.saveWithDifferentName}
            onPrimary={() => void handleSaveTemplate({
              saveAsNew: duplicateSaveAsNew,
              skipDuplicateWarning: true,
            })}
            primaryLoading={savingTemplate}
          />
        </ReportDialogContent>
      </Dialog>

      <ReportTemplateDialog
        open={pendingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTemplate(null);
        }}
        title={labels.loadTemplateTitle}
        description={labels.loadTemplateDescription}
        icon={FileInput}
        configurationTitle={labels.savedConfiguration}
        configuration={pendingTemplate && renderConfigurationSummary(pendingTemplate)}
        footer={{
          secondaryText: commonLabels.cancel,
          onSecondary: () => setPendingTemplate(null),
          primaryText: labels.confirmLoadTemplate,
          onPrimary: () => {
            if (pendingTemplate) applyTemplate(pendingTemplate);
          },
        }}
      />

      <ConfirmModal
        open={templateToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setTemplateToDelete(null);
        }}
        title={templateToDelete ? `${labels.deleteTemplateTitle}: ${templateToDelete.name}` : labels.deleteTemplateTitle}
        intent="delete"
        confirmText={labels.confirmDeleteTemplate}
        cancelText={commonLabels.cancel}
        onConfirm={handleDeleteTemplate}
      />

      <Card
        className={`flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col gap-4 overflow-x-hidden p-4 ${
          comparisonYears.length > 0 ? 'overflow-y-auto' : 'overflow-hidden'
        }`}
      >
        <ReportSelector
          dataSources={dataSources}
          selectedSourceId={selectedSourceId}
          selectedReportKey={selectedReportKey}
          reports={reports}
          reportLabels={reportLabels}
          labels={{
            ...labels,
            sourcePlaceholder:
              !dataSourcesLoading && dataSources.length === 0
                ? labels.noEligibleSources
                : labels.sourcePlaceholder,
          }}
          onSourceChange={handleSourceChange}
          onReportChange={handleReportChange}
          disabled={dataSourcesLoading || reportsLoading || dataSources.length === 0}
        />

        {(fieldErrors.sourceId || fieldErrors.reportKey) && (
          <p className="text-sm text-destructive">
            {fieldErrors.sourceId ?? fieldErrors.reportKey}
          </p>
        )}

        <div className="space-y-1">
          <SubseccionTitleGroup title={labels.selectFilters} ordinal={3} action={filterActions} />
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
                    <Label>{labels.datePreset}</Label>
                    <Select
                      value={datePreset || '__none__'}
                      onValueChange={handleDatePresetChange}
                      disabled={!selectedSourceId || !selectedReportKey || loading}
                    >
                      <SelectTrigger>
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
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${idPrefix}-start-date`} className="font-light">
                      {labels.startDate}
                    </Label>
                    <Input
                      id={`${idPrefix}-start-date`}
                      type="date"
                      value={startDate}
                      className="font-light"
                      onChange={(event) => handleDateInputChange('start', event.target.value)}
                      disabled={
                        !selectedSourceId || !selectedReportKey || loading || Boolean(datePreset)
                      }
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`${idPrefix}-end-date`} className="font-light">
                      {labels.endDate}
                    </Label>
                    <Input
                      id={`${idPrefix}-end-date`}
                      type="date"
                      value={endDate}
                      className="font-light"
                      onChange={(event) => handleDateInputChange('end', event.target.value)}
                      disabled={
                        !selectedSourceId || !selectedReportKey || loading || Boolean(datePreset)
                      }
                    />
                  </div>
                </div>
              </div>
            )}
            <div
              className={`min-w-0 space-y-2 ${
                dateFilters.length > 0 ? 'min-[1281px]:col-start-4 min-[1281px]:row-start-1' : ''
              }`}
            >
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
            {availableCurrencies.length > 0 && (
              <CurrencySelector
                options={availableCurrencies}
                value={currencyFilter}
                label={labels.currency}
                allLabel={labels.allCurrencies}
                className="w-full justify-self-start sm:w-48 lg:w-52"
                disabled={loading || !selectedSourceId || !selectedReportKey}
                onChange={(value) => {
                  setCurrencyFilter(value);
                  setCurrentPage(1);
                }}
              />
            )}
          </div>
        </div>

        {comparisonYears.length > 0 &&
          (comparisonTotalRows.length > 0 || loading) &&
          comparisonPeriods && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Año comparado</p>
                  <p className="text-xs text-muted-foreground">
                    Cambia el año visible sin cargar una tabla por cada selección.
                  </p>
                </div>
                <div className="flex max-w-full items-center gap-1 overflow-x-auto">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Año anterior"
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
                    <SelectTrigger className="h-9 w-64 max-w-full sm:w-72">
                      <SelectValue placeholder="Seleccionar año" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos los años seleccionados</SelectItem>
                      {comparisonYears.map((year) => (
                        <SelectItem key={year} value={String(year)}>
                          Mismo período de {year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Año siguiente"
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
                    columns={comparisonColumns}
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
                <strong>{labels.startDate}:</strong> {startDate || '-'}{' '}
                <strong>{labels.endDate}:</strong> {endDate || '-'}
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
                        `${filter.key} ${labels.filterOperators[filter.operator]} ${String(filter.value ?? '')}`
                    )
                    .join('; ')}
                </p>
              )}
            </div>
            <div
              className="report-table-scroll relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border"
              aria-live="polite"
            >
              <div className="report-screen-only flex min-h-0 flex-1 flex-col">
                <ReportResults
                  error={error}
                  selected={Boolean(selectedSourceId && selectedReportKey)}
                  hasDateError={hasDateError}
                  rowCount={allRows.length}
                  filteredRowCount={filteredRows.length}
                  columns={reportColumns}
                  rows={visibleRows}
                  summary={displayedSummary}
                  loading={loading}
                  emptyText={labels.noResults}
                  initialStateText={labels.initialState}
                  loadingText={labels.loading}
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
                columns={reportColumns}
                rows={printRows ?? filteredRows}
                summary={displayedSummary}
                boolLabels={{ true: commonLabels.boolTrue, false: commonLabels.boolFalse }}
              />
            </div>
            {comparison && comparisonPeriods && (
              <div className="report-print-only">
                <ReportComparisonTotals
                  title={labels.comparison}
                  columns={comparisonColumns}
                  rows={comparisonTotalRows}
                  currencyLabel={labels.currency}
                  periods={comparisonPeriods}
                />
                <ReportComparisonTable
                  columns={comparisonColumns}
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
          comparisonDetailRows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">{labels.noResults}</p>
          )}
        {comparisonTab === 'table' &&
          (comparisonDetailRows.length > 0 || (loading && comparisonYears.length > 0)) && (
            <ReportComparisonTable
              columns={comparisonColumns}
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

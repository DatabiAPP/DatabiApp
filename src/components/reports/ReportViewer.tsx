'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  FilterX,
  FolderOpen,
  Save,
  Trash2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import ReportComparisonTable from '@/components/reports/ReportComparisonTable';
import ReportComparisonTotals from '@/components/reports/ReportComparisonTotals';
import ReportExportActions from '@/components/reports/ReportExportActions';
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
import {
  mapReportAliases,
  type ReportAliasDefinition,
} from '@/components/reports/reportCatalogUtils';
import {
  buildComparisonColumns,
  buildMultiComparisonResponse,
  buildPivotReport,
  buildReportColumns,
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
  notConfigured: string;
  templates: string;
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
  deleteTemplateDescription: string;
  confirmDeleteTemplate: string;
  duplicateTemplateTitle: string;
  duplicateTemplateDescription: string;
  saveAnyway: string;
  generateFile: string;
  reportFiles: string;
  noReportFiles: string;
  reportFileStatus: string;
  reportFilePending: string;
  reportFileCompleted: string;
  reportFileFailed: string;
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
    request: ReportRequest
  ) => Promise<ReportExecutionResponse>;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toBackendDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}-${month}-${year}`;
}

function fromBackendDate(value: unknown): string {
  if (typeof value !== 'string') return '';
  const [day, month, year] = value.split('-');
  return day && month && year ? `${year}-${month}-${day}` : '';
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableSerialize(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function formatComparisonDateRange(startDate: string, endDate: string): string {
  return `${toDisplayDate(startDate)} - ${toDisplayDate(endDate)}`;
}

function shiftIsoDateYear(isoDate: string, year: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCFullYear(year);
  return toIsoDate(date);
}

function getInitialDateRange(): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date(end);
  start.setMonth(start.getMonth() - 6);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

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
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [loadedTemplateId, setLoadedTemplateId] = useState<string | null>(null);
  const [duplicateSaveAsNew, setDuplicateSaveAsNew] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<ReportTemplate | null>(null);
  const pendingTemplateLoadRef = useRef<string | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<ReportTemplate | null>(null);
  const [duplicateTemplateWarning, setDuplicateTemplateWarning] = useState<ReportTemplate | null>(
    null
  );
  const [snapshots, setSnapshots] = useState<ReportSnapshot[]>([]);
  const [snapshotsLoading, setSnapshotsLoading] = useState(false);
  const [snapshotBusy, setSnapshotBusy] = useState(false);
  const [pendingSnapshotFormat, setPendingSnapshotFormat] =
    useState<ReportSnapshotFormat | null>(null);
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
  const groupingOptions = useMemo(() => {
    const parameters = selectedReport?.parameters ?? [];
    const parameterKeys = new Set(parameters.map((parameter) => parameter.key));
    const descriptiveColumns = (selectedReport?.columns ?? [])
      .filter(
        (column) =>
          column.key !== 'groupValue' &&
          !parameterKeys.has(column.key) &&
          !['number', 'numeric', 'decimal', 'integer'].includes(
            column.type?.toLowerCase() ?? ''
          )
      )
      .map((column) => ({
        key: column.key,
        name: column.label,
        type: column.type ?? 'string',
        tableName: 'report',
      }));
    const hasCurrency = allRows.some((row) =>
      Object.prototype.hasOwnProperty.call(row, 'currency')
    );
    return [
      ...parameters,
      ...descriptiveColumns,
      ...(hasCurrency && !parameterKeys.has('currency') && !descriptiveColumns.some((item) => item.key === 'currency')
        ? [{ key: 'currency', name: 'Moneda', type: 'string', tableName: 'report' }]
        : []),
    ];
  }, [allRows, selectedReport]);
  const pivotOptions = useMemo(
    () => (selectedReport?.parameters ?? []).filter((parameter) => parameter.pivotable),
    [selectedReport]
  );
  const pivotRowDimensions = useMemo<ReportPivotDimension[]>(() => {
    const reportDimensions = (selectedReport?.columns ?? [])
      .filter(
        (column) =>
          column.key !== 'groupValue' &&
          !['number', 'numeric', 'decimal', 'integer'].includes(
            column.type?.toLowerCase() ?? ''
          )
      )
      .map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type,
      }));
    const groupingDimensions = groupBy.flatMap((group) => {
      const parameter = groupingOptions.find((item) => item.key === group.key);
      return parameter
        ? [{ key: parameter.key, label: parameter.name, type: parameter.type }]
        : [];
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
    () => filterStates.filter((filter) =>
      normalFilterParameters.some((parameter) => parameter.key === filter.key)
    ),
    [filterStates, normalFilterParameters]
  );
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
        ...groupingOptions.filter((parameter) => !columns.some((column) => column.key === parameter.key)),
        ...columns.map((column) => ({
          key: column.key,
          name: column.label,
          type: column.type ?? 'string',
          tableName: 'report',
        })),
      ];
    },
    [
      comparison, currencyFormatter, groupingOptions, labels.change, labels.changePercent,
      labels.comparison, labels.currentPeriod, labels.previousPeriod, normalFilterParameters,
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
    setReportsLoading(true);
    setReports([]);

    fetchReports(selectedSourceId)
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
    setLoading(true);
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

    exportReport(selectedReport, request)
      .then((response) => {
        if (!cancelled) {
          const responseComparisonYears = response.comparisonOptions?.availableYears ?? [];
          setAllRows(response.data);
          setAvailableComparisonYears(responseComparisonYears);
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

  const visibleComparison = useMemo(
    () => {
      const available = getFilterParameters(comparisonYears);
      const filters = filterStates.filter((filter) =>
        available.some((parameter) => parameter.key === filter.key)
      );
      return filterComparisonRows(comparison, filters, debouncedSearch, comparisonColumns);
    },
    [comparison, comparisonColumns, comparisonYears, debouncedSearch, filterStates, getFilterParameters]
  );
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

  const loadExportSections = async () => {
    if (!selectedReport || !selectedSourceId) return [];
    return exportSections;
  };

  const snapshotFilters = {
    startDate: toBackendDate(startDate),
    endDate: toBackendDate(endDate),
    currency: currencyFilter,
    search: searchQuery,
    groupBy,
    filterBy: filterStates,
    pivotBy,
    comparison:
      comparisonYears.length > 0
        ? { enabled: true, years: comparisonYears }
        : { enabled: false },
  };

  const handleGenerateSnapshot = (format: ReportSnapshotFormat) => {
    setSnapshotName(selectedReport?.name ?? '');
    setPendingSnapshotFormat(format);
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
      anchor.click();
      URL.revokeObjectURL(url);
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
        setSavingTemplate(false);
        return;
      }
      const payload: CreateReportTemplatePayload = {
        name: templateName.trim(),
        module: 'reports',
        reportKey: selectedReport.key,
        externalDbId: selectedSourceId,
        filters: {
          startDate: toBackendDate(startDate),
          endDate: toBackendDate(endDate),
          currency: currencyFilter,
          search: searchQuery,
          groupBy,
          filterBy: filterStates,
          pivotBy,
          comparison: comparisonYears.length > 0
            ? { enabled: true, years: comparisonYears }
            : { enabled: false },
        },
        visibleColumns: reportColumns.map((column) => column.key),
      };
      if (
        !skipDuplicateWarning &&
        shouldCreateNew &&
        (templates.find(
          (template) =>
            template.reportKey === payload.reportKey &&
            template.externalDbId === payload.externalDbId &&
            stableSerialize(template.filters) === stableSerialize(payload.filters) &&
            [...template.visibleColumns].sort().join('|') ===
              [...payload.visibleColumns].sort().join('|')
        ) ??
          null)
      ) {
        setDuplicateTemplateWarning(
          templates.find(
            (template) =>
              template.reportKey === payload.reportKey &&
              template.externalDbId === payload.externalDbId &&
              stableSerialize(template.filters) === stableSerialize(payload.filters) &&
              [...template.visibleColumns].sort().join('|') ===
                [...payload.visibleColumns].sort().join('|')
          ) ?? null
        );
        setDuplicateSaveAsNew(saveAsNew);
        setSavingTemplate(false);
        return;
      }
      const saved = !shouldCreateNew && loadedTemplateId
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
      setDuplicateTemplateWarning(null);
      setDuplicateSaveAsNew(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : labels.downloadError);
    } finally {
      setSavingTemplate(false);
    }
  };

  const applyTemplate = (template: ReportTemplate) => {
    setSelectedSourceId(template.externalDbId);
    setSelectedReportKey(template.reportKey);
    const filters = template.filters;
    setStartDate(fromBackendDate(filters.startDate) || initialRange.startDate);
    setEndDate(fromBackendDate(filters.endDate) || initialRange.endDate);
    setCurrencyFilter(typeof filters.currency === 'string' ? filters.currency : ALL_CURRENCIES_VALUE);
    setSearchQuery(typeof filters.search === 'string' ? filters.search : '');
    setGroupBy(Array.isArray(filters.groupBy) ? (filters.groupBy as ReportSortState[]) : []);
    setFilterStates(
      Array.isArray(filters.filterBy) ? (filters.filterBy as ReportFilterState[]) : []
    );
    setPivotBy(typeof filters.pivotBy === 'string' ? filters.pivotBy : '');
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
    if (!templateToDelete) return;
    try {
      await deleteReportTemplate(templateToDelete.id);
      setTemplates((items) => items.filter((item) => item.id !== templateToDelete.id));
      if (loadedTemplateId === templateToDelete.id) {
        setLoadedTemplateId(null);
        setTemplateName('');
      }
      toast.success(labels.templateDeleted);
      setTemplateToDelete(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : labels.templateDeleteError);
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

  const renderTemplateSummary = (template: ReportTemplate) => {
    const comparison = template.filters.comparison;
    const comparisonYears =
      comparison && typeof comparison === 'object' && 'years' in comparison
        ? comparison.years
        : undefined;
    const groupBy = Array.isArray(template.filters.groupBy) ? template.filters.groupBy : [];
    const filterBy = Array.isArray(template.filters.filterBy) ? template.filters.filterBy : [];

    return (
      <div className="rounded-md border border-border bg-muted/40 p-3">
        <p className="mb-2 font-semibold">{template.name}</p>
        <dl className="grid gap-1 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedReport}</dt>
            <dd className="text-right font-medium">
              {reportAliases[template.reportKey]?.name ??
                reports.find((report) => report.key === template.reportKey)?.name ??
                reportLabels[template.reportKey] ??
                template.reportKey}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedDateRange}</dt>
            <dd className="text-right font-medium">
              {String(template.filters.startDate ?? labels.notConfigured)} -{' '}
              {String(template.filters.endDate ?? labels.notConfigured)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedCurrency}</dt>
            <dd className="text-right font-medium">
              {template.filters.currency === ALL_CURRENCIES_VALUE
                ? labels.allCurrencies
                : String(template.filters.currency ?? labels.notConfigured)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedSearch}</dt>
            <dd className="text-right font-medium">
              {String(template.filters.search ?? labels.notConfigured)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedGrouping}</dt>
            <dd className="text-right font-medium">
              {groupBy.length > 0
                ? groupBy
                    .map((group) => {
                      const key =
                        typeof group === 'object' && group && 'key' in group
                          ? String(group.key)
                          : String(group);
                      return getTemplateFieldLabel(template.reportKey, key);
                    })
                    .join(', ')
                : labels.notConfigured}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedPivot}</dt>
            <dd className="text-right font-medium">
              {typeof template.filters.pivotBy === 'string' && template.filters.pivotBy
                ? getTemplateFieldLabel(template.reportKey, template.filters.pivotBy)
                : labels.notConfigured}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{labels.savedComparison}</dt>
            <dd className="text-right font-medium">
              {Array.isArray(comparisonYears) && comparisonYears.length > 0
                ? comparisonYears.join(', ')
                : labels.notConfigured}
            </dd>
          </div>
          <div className="border-t border-border pt-2">
            <dt className="text-muted-foreground">{labels.savedAdvancedFilters}</dt>
            <dd className="mt-1 grid gap-1 text-sm font-medium">
              {filterBy.length > 0
                ? filterBy.map((filter) => {
                    if (typeof filter !== 'object' || !filter) return String(filter);
                    const item = filter as {
                      key?: unknown;
                      operator?: unknown;
                      value?: unknown;
                      secondValue?: unknown;
                    };
                    return `${getTemplateFieldLabel(template.reportKey, String(item.key ?? ''))}: ${String(item.value ?? '')}${item.secondValue ? ` - ${String(item.secondValue)}` : ''}`;
                  })
                : labels.notConfigured}
            </dd>
          </div>
        </dl>
      </div>
    );
  };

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

  // Años anteriores con datos para el rango que se edita en el modal de filtros avanzados. El reporte
  // solo conoce los del rango ya aplicado, así que se consultan aparte (sin pedir comparación).
  const loadComparisonYears = useCallback(
    async (startDateInput: string, endDateInput: string): Promise<number[]> => {
      const start = toIsoDateFromDisplay(startDateInput);
      const end = toIsoDateFromDisplay(endDateInput);
      if (!selectedReport || !selectedSourceId || !start || !end) return [];
      const response = await exportReport(selectedReport, {
        externalDbId: selectedSourceId,
        currency: currencyFilter,
        filters: { startDate: toBackendDate(start), endDate: toBackendDate(end) },
      });
      return response.comparisonOptions?.availableYears ?? [];
    },
    [currencyFilter, exportReport, selectedReport, selectedSourceId]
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
      {pivotOptions.length > 0 && (
        <div className="flex items-center gap-2">
          <Label htmlFor={`${idPrefix}-pivot`}>{labels.pivotBy}</Label>
          <Select
            value={pivotBy || '__none__'}
            onValueChange={(value) => {
              setPivotBy(value === '__none__' ? '' : value);
              setCurrentPage(1);
            }}
            disabled={loading || !selectedSourceId || !selectedReportKey}
          >
            <SelectTrigger id={`${idPrefix}-pivot`} className="w-52">
              <SelectValue placeholder={labels.pivotNone} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">{labels.pivotNone}</SelectItem>
              {pivotOptions.map((parameter) => (
                <SelectItem key={parameter.key} value={parameter.key}>
                  {parameter.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {pivotBy && (
            <>
              <Label htmlFor={`${idPrefix}-pivot-aggregation`}>{labels.pivotAggregation}</Label>
              <Select
                value={pivotAggregation}
                onValueChange={(value) => {
                  setPivotAggregation(value as ReportPivotAggregation);
                  setCurrentPage(1);
                }}
                disabled={loading || !selectedSourceId || !selectedReportKey}
              >
                <SelectTrigger id={`${idPrefix}-pivot-aggregation`} className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sum">{labels.pivotAggregations.sum}</SelectItem>
                </SelectContent>
              </Select>
              <Label htmlFor={`${idPrefix}-pivot-row-mode`}>{labels.pivotRowMode}</Label>
              <Select
                value={pivotRowMode}
                onValueChange={(value: 'detail' | 'columnTotals') => {
                  setPivotRowMode(value);
                  setCurrentPage(1);
                }}
                disabled={loading || !selectedSourceId || !selectedReportKey}
              >
                <SelectTrigger id={`${idPrefix}-pivot-row-mode`} className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="detail">{labels.pivotRowModes.detail}</SelectItem>
                  <SelectItem value="columnTotals">
                    {labels.pivotRowModes.columnTotals}
                  </SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      )}
      <ReportAdvancedFilters
        value={{
          startDateInput: toDisplayDate(startDate),
          endDateInput: toDisplayDate(endDate),
          datePreset,
          customPeriodActive,
          groupBy,
          filters: filterStates,
          comparisonYears,
        }}
        triggerLabel={labels.advancedFilters}
        onApply={handleAdvancedFiltersApply}
        dateFilters={dateFilters}
        canComparePreviousYear={canComparePreviousYear}
        availableComparisonYears={availableComparisonYears}
        defaultRange={{
          start: toDisplayDate(initialRange.startDate),
          end: toDisplayDate(initialRange.endDate),
        }}
        loadComparisonYears={loadComparisonYears}
        parameters={groupingOptions}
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
          close: labels.close,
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
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <ActionButton
                  variant="primary"
                  icon={<FolderOpen />}
                  loading={templatesLoading}
                  disabled={templatesLoading || templates.length === 0}
                >
                  {labels.templates}
                </ActionButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                {templates.length === 0 ? (
                  <DropdownMenuItem disabled>{labels.noTemplates}</DropdownMenuItem>
                ) : (
                  templates.map((template) => (
                    <div key={template.id} className="flex items-center gap-1 px-1">
                      <DropdownMenuItem
                        className="min-w-0 flex-1"
                        onSelect={() => setPendingTemplate(template)}
                      >
                        <span className="truncate">{template.name}</span>
                      </DropdownMenuItem>
                      <button
                        type="button"
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                        aria-label={`${labels.deleteTemplate}: ${template.name}`}
                        onClick={() => setTemplateToDelete(template)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <ActionButton
              variant="outline"
              icon={<Save />}
              disabled={reportActionsDisabled}
              onClick={() => setIsSaveTemplateOpen(true)}
            >
              {loadedTemplateId ? labels.overwriteTemplate : labels.saveTemplate}
            </ActionButton>
            <ReportExportActions
              sections={exportSections}
              loadSections={loadExportSections}
              onPrint={handlePrint}
              fileName={`${selectedReport?.key ?? 'reporte'}-${new Date().toISOString().slice(0, 10)}`}
              excelLabel={labels.downloadExcel}
              pdfLabel={labels.downloadPdf}
              printLabel={labels.printReport}
              errorMessage={labels.downloadError}
              exportLabel={labels.export}
              disabled={reportActionsDisabled}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <ActionButton
                  variant="outline"
                  icon={<Save />}
                  loading={snapshotBusy}
                  disabled={reportActionsDisabled || snapshotBusy}
                >
                  {labels.generateFile}
                </ActionButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void handleGenerateSnapshot('xlsx')}>
                  <FileSpreadsheet />
                  {labels.reportFileFormatExcel}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleGenerateSnapshot('pdf')}>
                  <FileDown />
                  {labels.reportFileFormatPdf}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      <Collapsible className="min-h-0 overflow-hidden rounded-lg border border-border">
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="group flex w-full justify-between rounded-none px-4 py-3"
          >
            <span className="text-sm font-semibold">{labels.reportFiles}</span>
            <ChevronRight className="h-4 w-4 transition-transform group-data-[state=open]:rotate-90" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="overflow-x-auto border-t border-border">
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
          </div>        </CollapsibleContent>
      </Collapsible>

      <Dialog
        open={pendingSnapshotFormat !== null}
        onOpenChange={(open) => {
          if (!open && !snapshotBusy) setPendingSnapshotFormat(null);
        }}
      >
        <DialogContent className="bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>{labels.generateFileTitle}</DialogTitle>
            <DialogDescription>{labels.generateFileDescription}</DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted/40 p-3">
            <dl className="grid gap-1 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">{labels.reportFileName}</dt>
                <dd className="w-2/3">
                  <Input
                    value={snapshotName}
                    onChange={(event) => setSnapshotName(event.target.value)}
                    placeholder={labels.reportFileName}
                    maxLength={120}
                    autoFocus
                  />
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedReport}</dt>
                <dd className="text-right font-medium">{selectedReport?.name ?? labels.notConfigured}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedDateRange}</dt>
                <dd className="text-right font-medium">
                  {startDate || labels.notConfigured} - {endDate || labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedCurrency}</dt>
                <dd className="text-right font-medium">
                  {currencyFilter === ALL_CURRENCIES_VALUE ? labels.allCurrencies : currencyFilter}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedSearch}</dt>
                <dd className="text-right font-medium">{searchQuery || labels.notConfigured}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedGrouping}</dt>
                <dd className="text-right font-medium">
                  {groupBy.length > 0
                    ? groupBy.map((group) => groupingOptions.find((option) => option.key === group.key)?.name ?? group.key).join(', ')
                    : labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedPivot}</dt>
                <dd className="text-right font-medium">
                  {pivotBy
                    ? groupingOptions.find((option) => option.key === pivotBy)?.name ?? pivotBy
                    : labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedComparison}</dt>
                <dd className="text-right font-medium">
                  {comparisonYears.length > 0 ? comparisonYears.join(', ') : labels.notConfigured}
                </dd>
              </div>
              <div className="border-t border-border pt-2">
                <dt className="text-muted-foreground">{labels.savedAdvancedFilters}</dt>
                <dd className="mt-1 text-sm font-medium">
                  {filterStates.length > 0
                    ? filterStates.map((filter) => `${filter.key}: ${labels.filterOperators[filter.operator]} ${filter.value}`).join('; ')
                    : labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-border pt-2">
                <dt className="text-muted-foreground">{labels.reportFileFormat}</dt>
                <dd className="font-medium">
                  {pendingSnapshotFormat === 'xlsx' ? labels.reportFileFormatExcel : labels.reportFileFormatPdf}
                </dd>
              </div>
            </dl>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPendingSnapshotFormat(null)}
              disabled={snapshotBusy}
            >
              {commonLabels.cancel}
            </Button>
            <Button onClick={() => void handleConfirmSnapshot()} disabled={snapshotBusy}>
              {labels.confirmGenerateFile}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isSaveTemplateOpen} onOpenChange={setIsSaveTemplateOpen}>
        <DialogContent className="bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>{labels.saveTemplateTitle}</DialogTitle>
            <DialogDescription>{labels.saveTemplateDescription}</DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted/40 p-3">
            <p className="mb-2 text-sm font-semibold">{labels.savedConfiguration}</p>
            <dl className="grid gap-1 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedReport}</dt>
                <dd className="text-right font-medium">{selectedReport?.name ?? labels.notConfigured}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedDateRange}</dt>
                <dd className="text-right font-medium">
                  {startDate || labels.notConfigured} - {endDate || labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedCurrency}</dt>
                <dd className="text-right font-medium">
                  {currencyFilter === ALL_CURRENCIES_VALUE ? labels.allCurrencies : currencyFilter}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedSearch}</dt>
                <dd className="text-right font-medium">{searchQuery || labels.notConfigured}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedGrouping}</dt>
                <dd className="text-right font-medium">
                  {groupBy.length > 0
                    ? groupBy
                        .map(
                          (group) =>
                            groupingOptions.find((option) => option.key === group.key)?.name ??
                            group.key
                        )
                        .join(', ')
                    : labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedPivot}</dt>
                <dd className="text-right font-medium">
                  {pivotBy
                    ? groupingOptions.find((option) => option.key === pivotBy)?.name ?? pivotBy
                    : labels.notConfigured}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{labels.savedComparison}</dt>
                <dd className="text-right font-medium">
                  {comparisonYears.length > 0 ? comparisonYears.join(', ') : labels.notConfigured}
                </dd>
              </div>
              <div className="border-t border-border pt-2">
                <dt className="text-muted-foreground">{labels.savedAdvancedFilters}</dt>
                {filterStates.length > 0 ? (
                  <dd className="mt-1 grid gap-1">
                    {filterStates.map((filter) => (
                      <span key={`${filter.key}-${filter.operator}`} className="text-sm">
                        {filter.key}: {labels.filterOperators[filter.operator]} {filter.value}
                        {filter.secondValue ? ` - ${filter.secondValue}` : ''}
                      </span>
                    ))}
                  </dd>
                ) : (
                  <dd className="text-sm font-medium">{labels.notConfigured}</dd>
                )}
              </div>
            </dl>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${idPrefix}-template-name`}>{labels.templateName}</Label>
            <Input
              id={`${idPrefix}-template-name`}
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              placeholder={labels.templateNamePlaceholder}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSaveTemplateOpen(false)}>
              {commonLabels.cancel}
            </Button>
            <Button
              onClick={() => void handleSaveTemplate()}
              disabled={savingTemplate || !templateName.trim()}
            >
              {loadedTemplateId ? labels.overwriteTemplate : labels.saveTemplate}
            </Button>
            {loadedTemplateId && (
              <Button
                variant="outline"
                onClick={() => void handleSaveTemplate({ saveAsNew: true })}
                disabled={savingTemplate || !templateName.trim()}
              >
                {labels.saveAsNewTemplate}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={duplicateTemplateWarning !== null}
        onOpenChange={(open) => {
          if (!open) setDuplicateTemplateWarning(null);
        }}
      >
        <DialogContent className="bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>{labels.duplicateTemplateTitle}</DialogTitle>
            <DialogDescription>{labels.duplicateTemplateDescription}</DialogDescription>
          </DialogHeader>
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm font-medium">
            {duplicateTemplateWarning?.name}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDuplicateTemplateWarning(null)}>
              {commonLabels.cancel}
            </Button>
            <Button
              onClick={() =>
                void handleSaveTemplate({
                  saveAsNew: duplicateSaveAsNew,
                  skipDuplicateWarning: true,
                })
              }
            >
              {labels.saveWithDifferentName}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingTemplate !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTemplate(null);
        }}
      >
        <DialogContent className="bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>{labels.loadTemplateTitle}</DialogTitle>
            <DialogDescription>{labels.loadTemplateDescription}</DialogDescription>
          </DialogHeader>
          {pendingTemplate && renderTemplateSummary(pendingTemplate)}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingTemplate(null)}>
              {commonLabels.cancel}
            </Button>
            <Button
              onClick={() => {
                if (pendingTemplate) applyTemplate(pendingTemplate);
              }}
            >
              {labels.confirmLoadTemplate}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={templateToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setTemplateToDelete(null);
        }}
      >
        <DialogContent className="bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>{labels.deleteTemplateTitle}</DialogTitle>
            <DialogDescription>{labels.deleteTemplateDescription}</DialogDescription>
          </DialogHeader>
          {templateToDelete && renderTemplateSummary(templateToDelete)}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateToDelete(null)}>
              {commonLabels.cancel}
            </Button>
            <Button variant="destructive" onClick={() => void handleDeleteTemplate()}>
              {labels.confirmDeleteTemplate}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                          index === groupIndex
                            ? { ...group, direction: direction ?? 'asc' }
                            : group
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
        {comparisonYears.length > 0 && !loading && comparison && comparisonDetailRows.length === 0 && (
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

'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FilterX, Loader2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import ReportComparisonTable from '@/components/reports/ReportComparisonTable';
import ReportComparisonTotals from '@/components/reports/ReportComparisonTotals';
import ReportExportActions from '@/components/reports/ReportExportActions';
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
  type ClientReportDefinition,
  type ReportRequest,
  type ReportExecutionResponse,
  type ReportComparisonResponse,
  type ReportSummary,
} from '@/api/reportServices';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import {
  DATE_PRESET_KEYS,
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
  buildReportColumns,
} from '@/components/reports/reportColumnUtils';
import { buildExportSections } from '@/components/reports/reportExportSections';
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
  filterValuePlaceholder: string;
  loading: string;
  noResults: string;
  initialState: string;
  noEligibleSources: string;
  pagination: { ariaLabel: string };
  currency: string;
  allCurrencies: string;
}

interface ReportViewerCommonLabels {
  search: string;
  previous: string;
  next: string;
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
  const [filterStates, setFilterStates] = useState<ReportFilterState[]>([]);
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

  const selectedReport = useMemo(
    () => reports.find((report) => report.key === selectedReportKey),
    [reports, selectedReportKey]
  );
  const dateFilters = useMemo(
    () => selectedReport?.filters.filter((filter) => filter.type === 'date') ?? [],
    [selectedReport]
  );
  const canComparePreviousYear = Boolean(
    dateFilters.length > 0 && selectedReport?.columns?.some((column) => column.type === 'number')
  );
  const shouldShowAllComparisonYears = showAllComparisonYears && comparisonYears.length > 0;
  const groupingOptions = useMemo(() => selectedReport?.parameters ?? [], [selectedReport]);
  const currencyFormatter = useMemo(
    () => new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    []
  );
  const reportColumns = useMemo(
    () =>
      buildReportColumns(
        selectedReport,
        groupBy,
        currencyFormatter,
        allRows.some((row) => Object.prototype.hasOwnProperty.call(row, 'currency'))
      ),
    [allRows, currencyFormatter, groupBy, selectedReport]
  );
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
      showAllComparisonYears,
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
            setAvailableCurrencies(
              [
                ...new Set(response.data.map((row) => String(row.currency ?? '')).filter(Boolean)),
              ].sort()
            );
          }
          setSummary(response.summary ?? null);
          setComparison(
            response.comparisons?.length
              ? buildMultiComparisonResponse(response.comparisons)
              : (response.comparison ?? null)
          );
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
    validator,
    datePresetRefreshKey,
    comparisonYears,
    exportReport,
  ]);

  const filteredSourceRows = useMemo(
    () =>
      applyLocalFilters(allRows, {
        filters: filterStates,
        search: debouncedSearch,
        columns: selectedReport?.columns,
      }),
    [allRows, debouncedSearch, filterStates, selectedReport]
  );
  const filteredRows = useMemo(
    () =>
      buildLocalReportRows(
        filteredSourceRows,
        {
          groupBy,
          sortState,
          groupTotalLabel: labels.groupTotal,
          emptyGroupLabel: labels.emptyGroup,
        },
        reportColumns
      ),
    [filteredSourceRows, groupBy, labels.emptyGroup, labels.groupTotal, reportColumns, sortState]
  );
  const displayedSummary = useMemo(
    () => calculateLocalSummary(summary, filteredSourceRows, selectedReport?.columns ?? []),
    [filteredSourceRows, selectedReport, summary]
  );
  const totalLocalPages = Math.ceil(filteredRows.length / ITEMS_PER_PAGE);
  const visibleRows = filteredRows.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filterStates, groupBy]);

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

  const exportSections = buildExportSections(
    filteredRows,
    displayedSummary,
    comparison,
    reportColumns,
    comparisonColumns,
    { title: labels.title, comparison: labels.comparison }
  );
  const renderedComparisonRows = printComparisonRows ?? comparison?.data ?? [];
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

  const handlePrint = async () => {
    if (!selectedReport || !selectedSourceId) return;
    setPrintRows(filteredRows);
    setPrintComparisonRows(comparison?.data ?? []);
    setPendingPrint(true);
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

  const handleReportChange = (reportKey: string) => {
    setSelectedReportKey(reportKey);
    setSummary(null);
    setComparison(null);
    setActiveComparisonYear(null);
    setShowAllComparisonYears(false);
    setGroupBy([]);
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
    if (value === '__custom__') {
      setCustomPeriodActive(true);
      setDatePreset('');
      return;
    }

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

    setCustomPeriodActive(true);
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
    setShowAllComparisonYears(hasComparisonYears);
    if (hasComparisonYears) setActiveComparisonYear(null);
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    datePreset ||
    customPeriodActive ||
    groupBy.length > 0 ||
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
        }}
        triggerLabel={labels.advancedFilters}
        onApply={handleAdvancedFiltersApply}
        dateFilters={dateFilters}
        canComparePreviousYear={canComparePreviousYear}
        availableComparisonYears={availableComparisonYears}
        parameters={groupingOptions}
        datePresetOptions={DATE_PRESET_KEYS.map((preset) => ({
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
          />
        }
      />

      <Card className="flex h-auto min-h-0 w-full min-w-0 max-w-full flex-none flex-col gap-4 overflow-hidden p-4">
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
                      value={customPeriodActive ? '__custom__' : datePreset || '__none__'}
                      onValueChange={handleDatePresetChange}
                      disabled={!selectedSourceId || !selectedReportKey || loading}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={labels.datePresetPlaceholder} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">{labels.datePresetClear}</SelectItem>
                        <SelectItem value="__custom__">{labels.customPeriod}</SelectItem>
                        {DATE_PRESET_KEYS.map((preset) => (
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
                      disabled={!selectedSourceId || !selectedReportKey || loading}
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
                      disabled={!selectedSourceId || !selectedReportKey || loading}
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

        {loading && (
          <div
            className="flex items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>{labels.loading}</span>
          </div>
        )}

        {comparisonYears.length > 0 && comparisonTotalRows.length > 0 && comparisonPeriods && (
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
            <ReportComparisonTotals
              title={labels.comparison}
              columns={comparisonColumns}
              rows={comparisonTotalRows}
              currencyLabel={labels.currency}
              periods={comparisonPeriods}
            />
          </div>
        )}

        {comparisonYears.length === 0 && (
          <div className="report-print-area flex h-auto min-h-0 w-full min-w-0 max-w-full flex-none flex-col overflow-visible">
            <div className="report-print-header">
              <h1>{labels.title}</h1>
              <p>{labels.description}</p>
            </div>
            <div
              className="report-table-scroll relative z-0 flex max-h-[28rem] min-h-0 min-w-0 flex-1 flex-col overflow-auto rounded-lg border"
              aria-live="polite"
            >
              <ReportResults
                error={error}
                selected={Boolean(selectedSourceId && selectedReportKey)}
                hasDateError={hasDateError}
                rowCount={printRows?.length ?? allRows.length}
                filteredRowCount={printRows?.length ?? filteredRows.length}
                columns={reportColumns}
                rows={printRows ?? visibleRows}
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
                currentPage={printRows ? 1 : currentPage}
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
        )}
        <ReportComparisonTable
          columns={comparisonColumns}
          rows={comparisonDetailRows}
          boolLabels={{ true: commonLabels.boolTrue, false: commonLabels.boolFalse }}
          pagination={{
            ariaLabel: labels.pagination.ariaLabel,
            previousText: commonLabels.previous,
            nextText: commonLabels.next,
            goToPageText: commonLabels.ariaLabels.goToPage,
          }}
        />
      </Card>
    </div>
  );
}

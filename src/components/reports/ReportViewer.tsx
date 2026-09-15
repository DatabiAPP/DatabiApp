'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import ReportComparison from '@/components/reports/ReportComparison';
import ReportExportActions from '@/components/reports/ReportExportActions';
import ReportResults from '@/components/reports/ReportResults';
import type { ReportExportSection } from '@/components/reports/export';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import {
  fetchReports,
  type ClientReportDefinition,
  type ReportColumnDefinition,
  type ReportParameterDefinition,
  type ReportRequest,
  type ReportExecutionResponse,
  type ReportComparisonResponse,
  type ReportSummary,
} from '@/api/reportServices';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import type { TableColumn } from '@/types/tableViewer';
import {
  DATE_PRESET_KEYS,
  getDateRangeForPreset,
  type DatePresetKey,
} from '@/components/reports/reportDatePresets';

const ITEMS_PER_PAGE = 50;

export interface ReportViewerLabels {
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
  datePresets: Record<DatePresetKey, string>;
  comparison: string;
  comparePreviousYear: string;
  currentPeriod: string;
  previousPeriod: string;
  change: string;
  changePercent: string;
  downloadExcel: string;
  downloadPdf: string;
  printReport: string;
  downloadError: string;
  groupBy: string;
  noGrouping: string;
  filterBy: string;
  noFilter: string;
  filterValuePlaceholder: string;
  loading: string;
  noResults: string;
  initialState: string;
  noEligibleSources: string;
  pagination: { ariaLabel: string };
}

export interface ReportViewerCommonLabels {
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

export interface ReportValidator {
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
  idPrefix?: string;
  createValidator: () => ReportValidator;
  runReport: (
    report: ClientReportDefinition,
    request: ReportRequest
  ) => Promise<ReportExecutionResponse>;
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

function toDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : '';
}

function formatComparisonDateRange(startDate: string, endDate: string): string {
  return `${startDate.replaceAll('-', '/')} - ${endDate.replaceAll('-', '/')}`;
}

function isNumericColumn(column: TableColumn): boolean {
  return ['number', 'numeric', 'decimal', 'integer'].includes(column.type?.toLowerCase() ?? '');
}

function toIsoDateFromDisplay(displayDate: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(displayDate);
  if (!match) return '';

  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return '';
  }

  return `${year}-${month}-${day}`;
}

function getInitialDateRange(): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date(end);
  start.setMonth(start.getMonth() - 6);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

function toBackendFilterValue(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('es-CR')
    .replace(
      /(^|[\s-])([\p{L}])/gu,
      (_, separator: string, character: string) =>
        `${separator}${character.toLocaleUpperCase('es-CR')}`
    );
}

export default function ReportViewer({
  labels,
  commonLabels,
  icon: Icon,
  reportLabels = {},
  idPrefix = 'report',
  createValidator,
  runReport,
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
  const [startDateInput, setStartDateInput] = useState(toDisplayDate(initialRange.startDate));
  const [endDateInput, setEndDateInput] = useState(toDisplayDate(initialRange.endDate));
  const [datePreset, setDatePreset] = useState<DatePresetKey | ''>('');
  const [datePresetRefreshKey, setDatePresetRefreshKey] = useState(0);
  const [groupBy, setGroupBy] = useState('');
  const [filterByKey, setFilterByKey] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [comparison, setComparison] = useState<ReportComparisonResponse | null>(null);
  const [printRows, setPrintRows] = useState<Record<string, unknown>[] | null>(null);
  const [printComparisonRows, setPrintComparisonRows] = useState<Record<string, unknown>[] | null>(
    null
  );
  const [pendingPrint, setPendingPrint] = useState(false);
  const [comparePreviousYear, setComparePreviousYear] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const [lastChangedDate, setLastChangedDate] = useState<'startDate' | 'endDate' | null>(null);
  const { searchQuery, setSearchQuery, debouncedSearch } = useDebouncedSearch('', 300);
  const {
    searchQuery: filterByValue,
    setSearchQuery: setFilterByValue,
    debouncedSearch: debouncedFilterByValue,
    resetSearch: resetFilterByValue,
  } = useDebouncedSearch('', 300);
  const previousFilterByKey = useRef('');

  const selectedReport = useMemo(
    () => reports.find((report) => report.key === selectedReportKey),
    [reports, selectedReportKey]
  );
  const dateFilterKeys = useMemo(
    () =>
      new Set(
        selectedReport?.filters
          .filter((filter) => filter.type === 'date')
          .map((filter) => filter.key)
      ),
    [selectedReport]
  );
  const groupingOptions = useMemo(() => selectedReport?.parameters ?? [], [selectedReport]);
  const filterOptions = groupingOptions;
  const selectedGrouping = groupingOptions.find((option) => option.key === groupBy);
  const selectedFilter = filterOptions.find((option) => option.key === filterByKey);
  const hiddenParameterColumns = useMemo(
    () =>
      new Set(
        ['groupValue', ...groupingOptions.map((option) => option.key), filterByKey].filter(Boolean)
      ),
    [filterByKey, groupingOptions]
  );
  const currencyFormatter = useMemo(
    () => new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    []
  );
  const reportColumns = useMemo<TableColumn[]>(
    () =>
      (selectedReport?.columns ?? [])
        .filter((column: ReportColumnDefinition) => {
          if (column.key === 'groupValue') return Boolean(groupBy);
          return !hiddenParameterColumns.has(column.key);
        })
        .map((column: ReportColumnDefinition) => ({
          key: column.key,
          label:
            column.key === 'groupValue' && selectedGrouping ? selectedGrouping.name : column.label,
          type: column.type,
          render:
            column.type === 'number'
              ? (value: unknown) => currencyFormatter.format(Number(value))
              : undefined,
        })),
    [currencyFormatter, groupBy, hiddenParameterColumns, selectedGrouping, selectedReport]
  );
  const comparisonColumns = useMemo<TableColumn[]>(() => {
    if (!comparison) return [];
    const baseColumns = (selectedReport?.columns ?? []).filter(
      (column) => column.type === 'number'
    );
    return [
      { key: 'comparisonLabel', label: labels.comparison },
      ...baseColumns.flatMap((column) => {
        return [
          {
            key: `current_${column.key}`,
            label: `${column.label} (${labels.currentPeriod} ${comparison.periods.current.key})`,
            type: 'number',
            render: (value: unknown) => currencyFormatter.format(Number(value)),
          },
          {
            key: `previous_${column.key}`,
            label: `${column.label} (${labels.previousPeriod} ${comparison.periods.previous.key})`,
            type: 'number',
            render: (value: unknown) => currencyFormatter.format(Number(value)),
          },
          {
            key: `change_${column.key}`,
            label: `${labels.change} ${column.label}`,
            type: 'number',
            render: (value: unknown) => currencyFormatter.format(Number(value)),
          },
          {
            key: `changePercent_${column.key}`,
            label: `${labels.changePercent} ${column.label}`,
            type: 'number',
            render: (value: unknown) => (value == null ? '-' : `${Number(value).toFixed(2)}%`),
          },
        ];
      }),
    ];
  }, [
    comparison,
    currencyFormatter,
    labels.change,
    labels.changePercent,
    labels.comparison,
    labels.currentPeriod,
    labels.previousPeriod,
    selectedReport,
  ]);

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
        if (!cancelled) setReports(catalog.reports);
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
  }, [handleError, selectedSourceId]);

  useEffect(() => {
    if (selectedSourceId && !dataSources.some((source) => source.id === selectedSourceId)) {
      setSelectedSourceId('');
      setSelectedReportKey('');
      setRows([]);
      setSummary(null);
    }
  }, [dataSources, selectedSourceId]);

  useEffect(() => {
    if (!selectedReportKey || !selectedReport) return;

    const filterKeyChanged = previousFilterByKey.current !== filterByKey;
    previousFilterByKey.current = filterByKey;
    if (filterKeyChanged && filterByKey && !debouncedFilterByValue.trim()) return;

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
      filters: {
        startDate: toBackendDate(startDate),
        endDate: toBackendDate(endDate),
      },
      ...(comparePreviousYear ? { comparison: { enabled: true, offsetYears: -1 } } : {}),
      ...(groupBy ? { groupBy } : {}),
      ...(filterByKey && debouncedFilterByValue.trim()
        ? {
            filterBy: {
              [filterByKey]: toBackendFilterValue(debouncedFilterByValue),
            },
          }
        : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(sortState ? { sortBy: sortState.key, sortDirection: sortState.direction } : {}),
      page: currentPage,
      pageSize: ITEMS_PER_PAGE,
    };

    runReport(selectedReport, request)
      .then((response) => {
        if (!cancelled) {
          setRows(response.data);
          setSummary(response.summary ?? null);
          setComparison(response.comparison ?? null);
          setTotalPages(response.pagination?.totalPages ?? 0);
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setRows([]);
          setSummary(null);
          setComparison(null);
          setTotalPages(0);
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
    endDate,
    handleError,
    selectedReport,
    selectedReportKey,
    selectedSourceId,
    startDate,
    validator,
    groupBy,
    debouncedFilterByValue,
    debouncedSearch,
    filterByKey,
    currentPage,
    datePresetRefreshKey,
    runReport,
    sortState,
    comparePreviousYear,
  ]);

  const filteredRows = rows;

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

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
  const visibleRows = rows;
  const hasDateError = Boolean(
    fieldErrors.startDate || fieldErrors.endDate || (startDate && endDate && startDate > endDate)
  );
  const invalidStartDate =
    Boolean(fieldErrors.startDate) || (hasDateError && lastChangedDate === 'startDate');
  const invalidEndDate =
    Boolean(fieldErrors.endDate) || (hasDateError && lastChangedDate === 'endDate');

  const buildExportSections = (
    sourceRows: Record<string, unknown>[],
    sourceSummary: ReportSummary | null,
    sourceComparison: ReportComparisonResponse | null
  ): ReportExportSection[] => {
    const summaryExportRow = sourceSummary
      ? reportColumns.reduce<Record<string, unknown>>(
          (row, column) => {
            const labelColumn = reportColumns.find((candidate) => !isNumericColumn(candidate));
            if (column.key === labelColumn?.key) {
              row[column.key] = sourceSummary.label;
            } else if (column.key in sourceSummary.values) {
              row[column.key] = sourceSummary.values[column.key];
            } else {
              row[column.key] = '-';
            }
            return row;
          },
          { rowType: 'summary' }
        )
      : null;
    const exportRows = summaryExportRow ? [summaryExportRow, ...sourceRows] : sourceRows;
    return [
      {
        title: labels.title,
        columns: reportColumns.map(({ key, label }) => ({ key, label })),
        rows: exportRows,
      },
      ...(sourceComparison?.data.length && comparisonColumns.length
        ? [
            {
              title: labels.comparison,
              columns: comparisonColumns.map(({ key, label }) => ({ key, label })),
              rows: sourceComparison.data,
              kind: 'comparison' as const,
            },
          ]
        : []),
    ];
  };

  const exportSections = buildExportSections(visibleRows, summary, comparison);
  const exportRequest: ReportRequest = {
    externalDbId: selectedSourceId,
    filters: {
      startDate: toBackendDate(startDate),
      endDate: toBackendDate(endDate),
    },
    ...(comparePreviousYear ? { comparison: { enabled: true, offsetYears: -1 } } : {}),
    ...(groupBy ? { groupBy } : {}),
    ...(filterByKey && debouncedFilterByValue.trim()
      ? { filterBy: { [filterByKey]: toBackendFilterValue(debouncedFilterByValue) } }
      : {}),
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(sortState ? { sortBy: sortState.key, sortDirection: sortState.direction } : {}),
  };

  const loadExportSections = async () => {
    if (!selectedReport || !selectedSourceId) return [];
    const response = await exportReport(selectedReport, exportRequest);
    return buildExportSections(
      response.data,
      response.summary ?? null,
      response.comparison ?? null
    );
  };

  const handlePrint = async () => {
    if (!selectedReport || !selectedSourceId) return;
    const response = await exportReport(selectedReport, exportRequest);
    setPrintRows(response.data);
    setPrintComparisonRows(response.comparison?.data ?? []);
    setPendingPrint(true);
  };

  const handleSourceChange = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    setSelectedReportKey('');
    setRows([]);
    setSummary(null);
    setComparison(null);
    setTotalPages(0);
    setDatePreset('');
    setCurrentPage(1);
    setSortState(null);
    clearError();
  };

  const handleReportChange = (reportKey: string) => {
    setSelectedReportKey(reportKey);
    setSummary(null);
    setComparison(null);
    setTotalPages(0);
    setGroupBy('');
    setDatePreset('');
    setComparePreviousYear(false);
    setFilterByKey('');
    resetFilterByValue();
    setCurrentPage(1);
    setSortState(null);
  };

  const handleDatePresetChange = (value: string) => {
    if (value === '__none__') {
      setStartDate(initialRange.startDate);
      setEndDate(initialRange.endDate);
      setStartDateInput(toDisplayDate(initialRange.startDate));
      setEndDateInput(toDisplayDate(initialRange.endDate));
      setDatePreset('');
      setLastChangedDate(null);
      setDatePresetRefreshKey((currentKey) => currentKey + 1);
      return;
    }

    const nextPreset = value as DatePresetKey;
    const nextRange = getDateRangeForPreset(nextPreset);
    setDatePreset(nextPreset);
    setStartDate(nextRange.startDate);
    setEndDate(nextRange.endDate);
    setStartDateInput(toDisplayDate(nextRange.startDate));
    setEndDateInput(toDisplayDate(nextRange.endDate));
    setLastChangedDate(null);
    setCurrentPage(1);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={labels.title} description={labels.description} Icon={Icon} />

      <Card className="flex min-h-0 flex-1 flex-col gap-4 p-4">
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

        <ReportExportActions
          sections={exportSections}
          loadSections={loadExportSections}
          onPrint={handlePrint}
          fileName={`${selectedReport?.key ?? 'reporte'}-${new Date().toISOString().slice(0, 10)}`}
          excelLabel={labels.downloadExcel}
          pdfLabel={labels.downloadPdf}
          printLabel={labels.printReport}
          errorMessage={labels.downloadError}
        />

        <SubseccionTitleGroup title={labels.selectFilters} ordinal={3} />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,4fr)]">
          {dateFilterKeys.has('startDate') && dateFilterKeys.has('endDate') && (
            <div className="space-y-2 md:col-span-2 lg:col-span-1">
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
                  {DATE_PRESET_KEYS.map((preset) => (
                    <SelectItem key={preset} value={preset}>
                      {labels.datePresets[preset]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {dateFilterKeys.has('startDate') && (
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-start-date`}>{labels.startDate}</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id={`${idPrefix}-start-date`}
                  type="text"
                  inputMode="numeric"
                  placeholder="DD/MM/YYYY"
                  value={startDateInput}
                  onChange={(event) => {
                    setDatePreset('');
                    setLastChangedDate('startDate');
                    const value = event.target.value;
                    setStartDateInput(value);
                    setStartDate(toIsoDateFromDisplay(value));
                  }}
                  disabled={!selectedSourceId || !selectedReportKey || loading}
                  className="pl-9"
                  aria-invalid={invalidStartDate}
                />
              </div>
            </div>
          )}
          {dateFilterKeys.has('endDate') && (
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-end-date`}>{labels.endDate}</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id={`${idPrefix}-end-date`}
                  type="text"
                  inputMode="numeric"
                  placeholder="DD/MM/YYYY"
                  value={endDateInput}
                  onChange={(event) => {
                    setDatePreset('');
                    setLastChangedDate('endDate');
                    const value = event.target.value;
                    setEndDateInput(value);
                    setEndDate(toIsoDateFromDisplay(value));
                  }}
                  disabled={!selectedSourceId || !selectedReportKey || loading}
                  className="pl-9"
                  aria-invalid={invalidEndDate}
                />
              </div>
            </div>
          )}
          {dateFilterKeys.has('startDate') && dateFilterKeys.has('endDate') && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input
                type="checkbox"
                checked={comparePreviousYear}
                onChange={(event) => {
                  setComparePreviousYear(event.target.checked);
                  setCurrentPage(1);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
                className="size-4 accent-primary"
              />
              <span>{labels.comparePreviousYear}</span>
            </label>
          )}
          {groupingOptions.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-group-by`}>{labels.groupBy}</Label>
              <Select
                value={groupBy || '__none__'}
                onValueChange={(value) => {
                  setGroupBy(value === '__none__' ? '' : value);
                  setCurrentPage(1);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
              >
                <SelectTrigger id={`${idPrefix}-group-by`}>
                  <SelectValue placeholder={labels.noGrouping} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{labels.noGrouping}</SelectItem>
                  {groupingOptions.map((option: ReportParameterDefinition) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {filterOptions.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-filter-by`}>{labels.filterBy}</Label>
              <Select
                value={filterByKey || '__none__'}
                onValueChange={(value) => {
                  const nextFilterByKey = value === '__none__' ? '' : value;
                  setFilterByKey(nextFilterByKey);
                  resetFilterByValue();
                  setCurrentPage(1);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
              >
                <SelectTrigger id={`${idPrefix}-filter-by`}>
                  <SelectValue placeholder={labels.noFilter} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{labels.noFilter}</SelectItem>
                  {filterOptions.map((option: ReportParameterDefinition) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedFilter && (
                <Input
                  id={`${idPrefix}-filter-value`}
                  value={filterByValue}
                  onChange={(event) => setFilterByValue(event.target.value)}
                  placeholder={`${labels.filterValuePlaceholder} ${selectedFilter.name}`}
                />
              )}
            </div>
          )}
          <div className="space-y-2 md:col-span-2 lg:col-span-1">
            <Label htmlFor={`${idPrefix}-search`}>{commonLabels.search}</Label>
            <SearchInput
              id={`${idPrefix}-search`}
              placeholder={labels.searchPlaceholder}
              ariaLabel={commonLabels.search}
              clearAriaLabel={commonLabels.ariaLabels.clearSearch}
              value={searchQuery}
              onChange={setSearchQuery}
              disabled={loading || rows.length === 0}
              className="w-full"
            />
          </div>
        </div>

        <div className="report-print-area flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="report-print-header">
            <h1>{labels.title}</h1>
            <p>{labels.description}</p>
          </div>
          <div
            className="report-table-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-auto rounded-lg border"
            aria-live="polite"
          >
            <ReportResults
              error={error}
              selected={Boolean(selectedSourceId && selectedReportKey)}
              hasDateError={hasDateError}
              rowCount={printRows?.length ?? rows.length}
              filteredRowCount={printRows?.length ?? filteredRows.length}
              columns={reportColumns}
              rows={printRows ?? visibleRows}
              summary={summary}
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
              sortState={sortState}
              onSortChange={(nextSortState) => {
                setSortState(nextSortState);
                setCurrentPage(1);
              }}
              currentPage={printRows ? 1 : currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              pagination={{
                ariaLabel: labels.pagination.ariaLabel,
                previousText: commonLabels.previous,
                nextText: commonLabels.next,
                goToPageText: commonLabels.ariaLabels.goToPage,
              }}
            />
          </div>
          <ReportComparison
            title={labels.comparison}
            columns={comparisonColumns}
            rows={printComparisonRows ?? comparison?.data ?? []}
            periods={
              comparison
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
                        comparison.periods.previous.startDate,
                        comparison.periods.previous.endDate
                      ),
                    },
                  }
                : null
            }
          />
        </div>
      </Card>
    </div>
  );
}

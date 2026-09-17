'use client';

import { useEffect, useMemo, useState } from 'react';
import { FilterX } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchInput } from '@/components/searchInput';
import { ActionButton } from '@/components/ui/action-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import ReportComparison from '@/components/reports/ReportComparison';
import ReportExportActions from '@/components/reports/ReportExportActions';
import {
  ReportAdvancedFilters,
  type ReportAdvancedFiltersValue,
  type ReportFilterOperator,
  type ReportFilterState,
} from '@/components/reports/ReportAdvancedFiltersModal';
import ReportResults from '@/components/reports/ReportResults';
import type { ReportExportSection } from '@/components/reports/export';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import {
  fetchReports,
  type ClientReportDefinition,
  type ReportColumnDefinition,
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
const REPORT_GROUP_COLUMN_PREFIX = '__reportGroupColumn';

type ReportSortState = { key: string; direction: 'asc' | 'desc' };

function getGroupColumnKey(index: number): string {
  return `${REPORT_GROUP_COLUMN_PREFIX}${index}`;
}

function normalizeValue(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-CR');
}

function getRowValue(row: Record<string, unknown>, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) => {
    if (!value || typeof value !== 'object') return undefined;
    return (value as Record<string, unknown>)[part];
  }, row);
}

function compareValues(leftValue: unknown, rightValue: unknown, direction: 'asc' | 'desc'): number {
  const leftNumber = Number(leftValue);
  const rightNumber = Number(rightValue);
  const result =
    Number.isFinite(leftNumber) && Number.isFinite(rightNumber)
      ? leftNumber - rightNumber
      : normalizeValue(leftValue).localeCompare(normalizeValue(rightValue), 'es');

  return direction === 'desc' ? -result : result;
}

function compareRows(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
  sortState: ReportSortState
): number {
  return compareValues(
    getRowValue(left, sortState.key),
    getRowValue(right, sortState.key),
    sortState.direction
  );
}

function matchesFilter(value: unknown, filter: ReportFilterState): boolean {
  if (!filter.value.trim()) return true;
  const rawValue = String(value ?? '');
  const normalizedValue = normalizeValue(rawValue);
  const normalizedFilter = normalizeValue(filter.value);
  const numericValue = Number(value);
  const numericFilter = Number(filter.value);
  const isNumeric = Number.isFinite(numericValue) && Number.isFinite(numericFilter);

  switch (filter.operator) {
    case 'equals':
      return isNumeric ? numericValue === numericFilter : normalizedValue === normalizedFilter;
    case 'notEquals':
      return isNumeric ? numericValue !== numericFilter : normalizedValue !== normalizedFilter;
    case 'greaterThan':
      return isNumeric && numericValue > numericFilter;
    case 'greaterThanOrEqual':
      return isNumeric && numericValue >= numericFilter;
    case 'lessThan':
      return isNumeric && numericValue < numericFilter;
    case 'lessThanOrEqual':
      return isNumeric && numericValue <= numericFilter;
    case 'between': {
      const secondValue = Number(filter.secondValue);
      return (
        isNumeric &&
        Number.isFinite(secondValue) &&
        numericValue >= numericFilter &&
        numericValue <= secondValue
      );
    }
    case 'contains':
      return normalizedValue.includes(normalizedFilter);
    case 'notContains':
      return !normalizedValue.includes(normalizedFilter);
    case 'startsWith':
      return normalizedValue.startsWith(normalizedFilter);
    case 'endsWith':
      return normalizedValue.endsWith(normalizedFilter);
    case 'caseSensitiveEquals':
      return rawValue === filter.value;
    default:
      return false;
  }
}

function applyLocalGrouping(
  sourceRows: Record<string, unknown>[],
  groupBy: ReportSortState[],
  columns: ReportColumnDefinition[],
  groupTotalLabel: string,
  emptyGroupLabel: string,
  sortState: ReportSortState | null
): Record<string, unknown>[] {
  if (groupBy.length === 0) return sourceRows;

  const rowsWithGroupValues = sourceRows.map((row) => ({
    ...row,
    ...Object.fromEntries(
      groupBy.map((group, index) => [
        getGroupColumnKey(index),
        String(getRowValue(row, group.key) ?? emptyGroupLabel),
      ])
    ),
  }));

  const buildGroups = (
    rows: Record<string, unknown>[],
    level: number
  ): Record<string, unknown>[] => {
    const groups = new Map<string, { value: string; rows: Record<string, unknown>[] }>();
    const group = groupBy[level];
    const groupColumnKey = getGroupColumnKey(level);

    rows.forEach((sourceRow) => {
      const groupValue = String(sourceRow[groupColumnKey] ?? emptyGroupLabel);
      const normalizedGroupValue = normalizeValue(groupValue);
      const current = groups.get(normalizedGroupValue) ?? { value: groupValue, rows: [] };
      current.rows.push(sourceRow);
      groups.set(normalizedGroupValue, current);
    });

    return [...groups.values()]
      .sort((left, right) => {
        const leftIsEmpty = normalizeValue(left.value) === normalizeValue(emptyGroupLabel);
        const rightIsEmpty = normalizeValue(right.value) === normalizeValue(emptyGroupLabel);
        if (leftIsEmpty !== rightIsEmpty) return leftIsEmpty ? 1 : -1;
        return compareValues(left.value, right.value, group.direction);
      })
      .flatMap((group) => {
        const details: Record<string, unknown>[] =
          level === groupBy.length - 1
            ? group.rows
                .map((row) => ({
                  ...row,
                  rowType: 'detail',
                }))
                .sort((left, right) => (sortState ? compareRows(left, right, sortState) : 0))
            : buildGroups(group.rows, level + 1);
        const totals = columns.reduce<Record<string, number>>((result, column) => {
          if (column.type !== 'number') return result;
          const total = group.rows.reduce((sum, row) => {
            const value = Number(row[column.key]);
            return Number.isFinite(value) ? sum + value : sum;
          }, 0);
          if (total !== 0) result[column.key] = total;
          return result;
        }, {});
        const subtotal = {
          [groupColumnKey]: `${groupTotalLabel} ${group.value}`,
          ...totals,
          rowType: 'subtotal',
        };
        return [...details, subtotal];
      });
  };

  return buildGroups(rowsWithGroupValues, 0);
}

function applyLocalReportView(
  sourceRows: Record<string, unknown>[],
  options: {
    groupBy: ReportSortState[];
    filters: ReportFilterState[];
    search: string;
    sortState: { key: string; direction: 'asc' | 'desc' } | null;
    groupTotalLabel: string;
    emptyGroupLabel: string;
  },
  columns: ReportColumnDefinition[]
): Record<string, unknown>[] {
  const normalizedSearch = normalizeValue(options.search.trim());
  const filteredRows = sourceRows.filter((row) => {
    const matchesFilters = options.filters.every((filter) =>
      matchesFilter(getRowValue(row, filter.key), filter)
    );
    const matchesSearch =
      !normalizedSearch ||
      Object.values(row).some((value) => normalizeValue(value).includes(normalizedSearch));
    return matchesFilters && matchesSearch;
  });
  const groupedRows = applyLocalGrouping(
    filteredRows,
    options.groupBy,
    columns,
    options.groupTotalLabel,
    options.emptyGroupLabel,
    options.sortState
  );

  const sortState = options.sortState;
  if (options.groupBy.length > 0 || !sortState) return groupedRows;
  return [...groupedRows].sort((left, right) => compareRows(left, right, sortState));
}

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

export interface ReportAliasDefinition {
  name?: string;
  columns?: Record<string, string>;
  parameters?: Record<string, string>;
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
  const [startDateInput, setStartDateInput] = useState(toDisplayDate(initialRange.startDate));
  const [endDateInput, setEndDateInput] = useState(toDisplayDate(initialRange.endDate));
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
  const [comparePreviousYear, setComparePreviousYear] = useState(false);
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
  const groupingOptions = useMemo(() => selectedReport?.parameters ?? [], [selectedReport]);
  const parameterColumnKeys = useMemo(
    () => new Set(groupingOptions.map((option) => option.key)),
    [groupingOptions]
  );
  const currencyFormatter = useMemo(
    () => new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    []
  );
  const reportColumns = useMemo<TableColumn[]>(
    () => [
      ...groupBy.map((group, index) => {
        const parameter = groupingOptions.find((option) => option.key === group.key);
        return {
          key: getGroupColumnKey(index),
          label: parameter?.name ?? group.key,
          type: parameter?.type,
        };
      }),
      ...(selectedReport?.columns ?? [])
        .filter((column: ReportColumnDefinition) => {
          return column.key !== 'groupValue' && !parameterColumnKeys.has(column.key);
        })
        .map((column: ReportColumnDefinition) => ({
          key: column.key,
          label: column.label,
          type: column.type,
          render:
            column.type === 'number'
              ? (value: unknown) => currencyFormatter.format(Number(value))
              : undefined,
        })),
    ],
    [currencyFormatter, groupBy, groupingOptions, parameterColumnKeys, selectedReport]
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
        if (!cancelled) {
          setReports(
            catalog.reports.map((report) => {
              const aliases = reportAliases[report.key];

              return {
                ...report,
                name: aliases?.name ?? report.name,
                columns: report.columns?.map((column) => ({
                  ...column,
                  label: aliases?.columns?.[column.key] ?? column.label,
                })),
                parameters: report.parameters?.map((parameter) => ({
                  ...parameter,
                  name: aliases?.parameters?.[parameter.key] ?? parameter.name,
                })),
              };
            })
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
      filters: {
        startDate: toBackendDate(startDate),
        endDate: toBackendDate(endDate),
      },
      ...(comparePreviousYear ? { comparison: { enabled: true, offsetYears: -1 } } : {}),
    };

    exportReport(selectedReport, request)
      .then((response) => {
        if (!cancelled) {
          setAllRows(response.data);
          setSummary(response.summary ?? null);
          setComparison(response.comparison ?? null);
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
    endDate,
    handleError,
    selectedReport,
    selectedReportKey,
    selectedSourceId,
    startDate,
    validator,
    datePresetRefreshKey,
    comparePreviousYear,
    exportReport,
  ]);

  const filteredRows = useMemo(
    () =>
      applyLocalReportView(
        allRows,
        {
          groupBy,
          filters: filterStates,
          search: debouncedSearch,
          sortState,
          groupTotalLabel: labels.groupTotal,
          emptyGroupLabel: labels.emptyGroup,
        },
        selectedReport?.columns ?? []
      ),
    [
      allRows,
      debouncedSearch,
      filterStates,
      groupBy,
      labels.emptyGroup,
      labels.groupTotal,
      selectedReport,
      sortState,
    ]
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

  const exportSections = buildExportSections(filteredRows, summary, comparison);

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
    setAllRows([]);
    setSummary(null);
    setComparison(null);
    setDatePreset('');
    setCustomPeriodActive(false);
    setCurrentPage(1);
    setSortState(null);
    clearError();
  };

  const handleReportChange = (reportKey: string) => {
    setSelectedReportKey(reportKey);
    setSummary(null);
    setComparison(null);
    setGroupBy([]);
    setDatePreset('');
    setComparePreviousYear(false);
    setFilterStates([]);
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
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setStartDate(initialRange.startDate);
    setEndDate(initialRange.endDate);
    setStartDateInput(toDisplayDate(initialRange.startDate));
    setEndDateInput(toDisplayDate(initialRange.endDate));
    setDatePreset('');
    setCustomPeriodActive(false);
    setDatePresetRefreshKey((currentKey) => currentKey + 1);
    setGroupBy([]);
    setFilterStates([]);
    setSearchQuery('');
    setComparePreviousYear(false);
    setSortState(null);
    setCurrentPage(1);
  };

  const handleAdvancedFiltersApply = (value: ReportAdvancedFiltersValue) => {
    setCustomPeriodActive(value.customPeriodActive);
    if (value.customPeriodActive) {
      setDatePreset('');
      setStartDateInput(value.startDateInput);
      setStartDate(toIsoDateFromDisplay(value.startDateInput));
      setEndDateInput(value.endDateInput);
      setEndDate(toIsoDateFromDisplay(value.endDateInput));
    } else if (value.datePreset) {
      handleDatePresetChange(value.datePreset);
    } else {
      handleDatePresetChange('__none__');
      setStartDateInput(value.startDateInput);
      setStartDate(toIsoDateFromDisplay(value.startDateInput));
      setEndDateInput(value.endDateInput);
      setEndDate(toIsoDateFromDisplay(value.endDateInput));
    }
    setGroupBy(value.groupBy);
    setFilterStates(value.filters);
    setComparePreviousYear(value.comparePreviousYear);
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    datePreset ||
    customPeriodActive ||
    groupBy.length > 0 ||
    filterStates.length > 0 ||
    comparePreviousYear ||
    sortState
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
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

        <div className="space-y-1">
          <SubseccionTitleGroup title={labels.selectFilters} ordinal={3} />
          <div
            className={`grid items-end gap-3 ${
              dateFilters.length > 0
                ? 'grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(11rem,0.8fr)_minmax(16rem,4fr)_auto]'
                : 'grid-cols-[minmax(0,1fr)_auto]'
            }`}
          >
            {dateFilters.length > 0 && (
              <div className="min-w-0 space-y-2">
                <span className="text-sm font-medium">{labels.datePreset}</span>
                {customPeriodActive ? (
                  <div className="flex h-9 items-center rounded-md border bg-muted/30 px-3 text-sm text-muted-foreground">
                    {labels.customPeriod}
                  </div>
                ) : (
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
                      {DATE_PRESET_KEYS.map((preset) => (
                        <SelectItem key={preset} value={preset}>
                          {labels.datePresets[preset]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
            <div
              className={`min-w-0 space-y-2 ${
                dateFilters.length > 0
                  ? 'col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1'
                  : 'col-start-1 row-start-1'
              }`}
            >
              <span className="text-sm font-medium">{commonLabels.search}</span>
              <SearchInput
                id={`${idPrefix}-search`}
                placeholder={labels.searchPlaceholder}
                ariaLabel={commonLabels.search}
                clearAriaLabel={commonLabels.ariaLabels.clearSearch}
                value={searchQuery}
                onChange={setSearchQuery}
                disabled={loading || allRows.length === 0}
                className="w-full"
              />
            </div>
            <div
              className={`flex shrink-0 items-center gap-2 ${
                dateFilters.length > 0
                  ? 'col-start-2 row-start-1 lg:col-start-3'
                  : 'col-start-2 row-start-1'
              }`}
            >
              <ReportAdvancedFilters
                value={{
                  startDateInput,
                  endDateInput,
                  datePreset,
                  customPeriodActive,
                  groupBy,
                  filters: filterStates,
                  comparePreviousYear,
                }}
                triggerLabel={labels.advancedFilters}
                onApply={handleAdvancedFiltersApply}
                dateFilters={dateFilters}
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
              rowCount={printRows?.length ?? allRows.length}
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

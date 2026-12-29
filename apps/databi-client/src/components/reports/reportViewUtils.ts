import type { ReportColumnDefinition, ReportSummary } from '@/api/reportServices';
import type { CurrencyCode, ReportHomeCurrencyRow, ReportSortState } from '@ikxvxn/databi-sharedtypes';
import { isNumericParameterType, sumReportHomeCurrencyRows } from '@ikxvxn/databi-sharedtypes';
import type { ReportFilterState, ReportRanking, ReportRowVisibility } from '@/app/validators/clientReportValidation';
import type { TableColumn } from '@/types/tableViewer';
import { formatDateDDMMYYYY, getDateTimestamp } from '@/utils/dateFormatting';
import { getCurrencyLabel } from '@/components/reports/reportCurrencyUtils';
import { getLocaleTexts } from '@/i18n';

export const REPORT_GROUP_COLUMN_PREFIX = '__reportGroupColumn';

export type ReportTotalKind = CurrencyCode | 'consolidated';

export function filterReportTotalRows(
  rows: Record<string, unknown>[],
  visibleTotals?: readonly ReportTotalKind[]
): Record<string, unknown>[] {
  if (!visibleTotals) return rows;
  return rows.filter((row) => {
    if (row.rowType !== 'summary' && row.comparisonType !== 'total') return true;
    if (row.homeCurrencySummary === true) return visibleTotals.includes('consolidated');
    return visibleTotals.some((kind) => kind !== 'consolidated' && kind === getCurrencyLabel(row.currency));
  });
}

export function getGroupColumnKey(index: number): string {
  return `${REPORT_GROUP_COLUMN_PREFIX}${index}`;
}

function normalizeValue(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-CR');
}

export function getRowValue(row: Record<string, unknown>, key: string): unknown {
  if (Object.prototype.hasOwnProperty.call(row, key)) return row[key];
  return key.split('.').reduce<unknown>((value, part) => {
    if (!value || typeof value !== 'object') return undefined;
    return (value as Record<string, unknown>)[part];
  }, row);
}

export function getReportFilterValues(rows: Record<string, unknown>[], key: string): string[] {
  const values = new Set<string>();
  const firstKey = key.split('.')[0];
  for (const row of rows) {
    if (row.rowType === 'subtotal' || row.rowType === 'summary' || row.comparisonType === 'total') continue;
    const metadata = row.filterValues;
    const source = metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? metadata as Record<string, unknown>
      : {};
    const value = Object.hasOwn(row, key) ? row[key]
      : Object.hasOwn(source, key) ? source[key]
        : Object.hasOwn(row, firstKey) ? getRowValue(row, key)
          : Object.hasOwn(source, firstKey) ? getRowValue(source, key) : undefined;
    if (value != null) {
      const text = String(value);
      if (text.trim()) values.add(text);
    }
  }
  return [...values].sort((left, right) => left.localeCompare(right, 'es'));
}

function compareValues(
  leftValue: unknown,
  rightValue: unknown,
  direction: 'asc' | 'desc',
  dateColumn = false
): number {
  if (dateColumn) {
    const leftDate = getDateTimestamp(leftValue as Date | string | number);
    const rightDate = getDateTimestamp(rightValue as Date | string | number);
    const leftIsInvalid = leftDate === null;
    const rightIsInvalid = rightDate === null;

    if (leftIsInvalid && rightIsInvalid) return 0;
    if (leftIsInvalid) return 1;
    if (rightIsInvalid) return -1;

    const result = leftDate - rightDate;
    return direction === 'desc' ? -result : result;
  }

  const leftEmpty = leftValue == null || leftValue === '';
  const rightEmpty = rightValue == null || rightValue === '';
  const leftNumber = leftEmpty ? NaN : Number(leftValue);
  const rightNumber = rightEmpty ? NaN : Number(rightValue);
  const leftFinite = Number.isFinite(leftNumber);
  const rightFinite = Number.isFinite(rightNumber);
  if (leftFinite && rightEmpty) return -1;
  if (leftEmpty && rightFinite) return 1;
  const result =
    leftFinite && rightFinite
      ? leftNumber - rightNumber
      : normalizeValue(leftValue).localeCompare(normalizeValue(rightValue), 'es');

  return direction === 'desc' ? -result : result;
}

export function compareReportRows(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
  sortState: ReportSortState,
  columns: ReportColumnDefinition[] = []
): number {
  const sortColumn = columns.find((column) => column.key === sortState.key);
  return compareValues(
    getRowValue(left, sortState.key),
    getRowValue(right, sortState.key),
    sortState.direction,
    sortColumn?.type?.toLowerCase().includes('date') === true
  );
}

function matchesFilter(
  value: unknown,
  filter: ReportFilterState,
  normalizedFilter: string,
  numericFilter: number,
  numericColumn: boolean | undefined
): boolean {
  const empty = value == null || (typeof value === 'string' && !value.trim());
  if (filter.operator === 'isEmpty') return empty;
  if (filter.operator === 'isNotEmpty') return !empty;
  if (!filter.value.trim()) return true;
  const rawValue = String(value ?? '');
  const numericValue = Number(value);
  const isNumeric =
    value !== null &&
    value !== undefined &&
    !(typeof value === 'string' && value.trim() === '') &&
    Number.isFinite(numericValue) &&
    Number.isFinite(numericFilter);
  const numericEquality = numericColumn ?? typeof value === 'number';

  switch (filter.operator) {
    case 'equals':
      return numericEquality ? isNumeric && numericValue === numericFilter : normalizeValue(rawValue) === normalizedFilter;
    case 'notEquals':
      return numericEquality ? !isNumeric || numericValue !== numericFilter : normalizeValue(rawValue) !== normalizedFilter;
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
      return normalizeValue(rawValue).includes(normalizedFilter);
    case 'notContains':
      return !normalizeValue(rawValue).includes(normalizedFilter);
    case 'startsWith':
      return normalizeValue(rawValue).startsWith(normalizedFilter);
    case 'endsWith':
      return normalizeValue(rawValue).endsWith(normalizedFilter);
    case 'caseSensitiveEquals':
      return rawValue === filter.value;
    default:
      return false;
  }
}

function containsSearchValue(
  value: unknown,
  normalizedSearch: string,
  key: string,
  dateColumns: Set<string>
): boolean {
  if (value == null) return false;
  if (dateColumns.has(key)) {
    return normalizeValue(formatDateDDMMYYYY(value as Date | string | number)).includes(
      normalizedSearch
    );
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return normalizeValue(value).includes(normalizedSearch);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsSearchValue(item, normalizedSearch, key, dateColumns));
  }
  if (typeof value === 'object') {
    return Object.entries(value).some(([nestedKey, nestedValue]) =>
      containsSearchValue(nestedValue, normalizedSearch, nestedKey, dateColumns)
    );
  }
  return false;
}

interface ReportRowFilterOptions {
  filters: ReportFilterState[];
  search: string;
  columns?: ReportColumnDefinition[];
}

export const createReportRowMatcher = (options: ReportRowFilterOptions) => {
  const normalizedSearch = normalizeValue(options.search.trim());
  const columnTypes = new Map((options.columns ?? []).map((column) => [column.key, column.type]));
  const dateColumns = new Set(
    (options.columns ?? [])
      .filter((column) => column.type?.toLowerCase().includes('date'))
      .map((column) => column.key)
  );
  const filters = options.filters.map((filter) => {
    const type = columnTypes.get(filter.key);
    return {
      filter,
      normalized: normalizeValue(filter.value),
      numeric: Number(filter.value),
      numericColumn: type ? isNumericParameterType(type) : undefined,
    };
  });

  return (row: Record<string, unknown>) => {
    for (const { filter, normalized, numeric, numericColumn } of filters) {
      if (!matchesFilter(getRowValue(row, filter.key), filter, normalized, numeric, numericColumn)) {
        return false;
      }
    }
    return !normalizedSearch || Object.entries(row).some(([key, value]) =>
      key !== 'rowType' && key !== 'customerFamilyPath' && key !== 'customerFamilyGrouped' &&
      containsSearchValue(value, normalizedSearch, key, dateColumns)
    );
  };
};

export const applyLocalFilters = (
  sourceRows: Record<string, unknown>[],
  options: ReportRowFilterOptions
): Record<string, unknown>[] => options.filters.length === 0 && !options.search.trim()
  ? sourceRows
  : sourceRows.filter(createReportRowMatcher(options));

export function rankReportRows(
  rows: Record<string, unknown>[],
  ranking: ReportRanking
): Record<string, unknown>[] {
  if (ranking.mode === 'none') return rows;
  if (!ranking.key || !Number.isInteger(ranking.count) || ranking.count < 1) return [];
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    if (row.rowType === 'subtotal' || row.comparisonType === 'total') continue;
    const value = getRowValue(row, ranking.key);
    if (value == null || (typeof value === 'string' && !value.trim()) || !Number.isFinite(Number(value))) continue;
    const currency = String(row.currency ?? '');
    const group = groups.get(currency) ?? [];
    group.push(row);
    groups.set(currency, group);
  }
  return [...groups.values()].flatMap((group) => group.toSorted((left, right) => {
    const difference = Number(getRowValue(left, ranking.key)) - Number(getRowValue(right, ranking.key));
    return ranking.mode === 'top' ? -difference : difference;
  }).slice(0, ranking.count));
}

export function getReportVisibleRows(rows: Record<string, unknown>[], visibility: ReportRowVisibility) {
  if (visibility === 'totals') return rows.filter((row) => row.comparisonType === 'total');
  if (visibility === 'subtotals') return rows.filter((row) => row.rowType === 'subtotal');
  return rows;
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
                .map((row) => ({ ...row, rowType: 'detail' }))
                .sort((left, right) =>
                  sortState ? compareReportRows(left, right, sortState, columns) : 0
                )
            : buildGroups(group.rows, level + 1);
        const currencyColumn = columns.find((column) => column.key === 'currency');
        const currencyGroups = currencyColumn
          ? [...new Set(group.rows.map((row) => String(row[currencyColumn.key] ?? '')))]
          : [undefined];
        const subtotalRows = currencyGroups.map((currency) => {
          const rowsForCurrency = currencyColumn
            ? group.rows.filter((row) => String(row[currencyColumn.key] ?? '') === currency)
            : group.rows;
          const totals = columns.reduce<Record<string, unknown>>((result, column) => {
            if (column.type !== 'number') return result;
            let hasNumericValue = false;
            const total = rowsForCurrency.reduce((sum, row) => {
              const rawValue = row[column.key];
              if (rawValue == null || rawValue === '') return sum;
              const value = Number(rawValue);
              if (!Number.isFinite(value)) return sum;
              hasNumericValue = true;
              return sum + value;
            }, 0);
            if (hasNumericValue && total !== 0) result[column.key] = total;
            return result;
          }, {});
          if (currencyColumn) totals[currencyColumn.key] = getCurrencyLabel(currency);
          return {
            [groupColumnKey]: currencyColumn
              ? `${groupTotalLabel} ${group.value} (${getCurrencyLabel(currency)})`
              : `${groupTotalLabel} ${group.value}`,
            ...totals,
            rowType: 'subtotal',
          };
        });
        return [...details, ...subtotalRows];
      });
  };

  return buildGroups(rowsWithGroupValues, 0);
}

export function buildLocalReportRows(
  sourceRows: Record<string, unknown>[],
  options: {
    groupBy: ReportSortState[];
    sortState: ReportSortState | null;
    groupTotalLabel: string;
    emptyGroupLabel: string;
  },
  columns: ReportColumnDefinition[]
): Record<string, unknown>[] {
  const groupedRows = applyLocalGrouping(
    sourceRows,
    options.groupBy,
    columns,
    options.groupTotalLabel,
    options.emptyGroupLabel,
    options.sortState
  );

  const sortState = options.sortState;
  if (options.groupBy.length > 0 || !sortState) return groupedRows;
  const compare = (left: Record<string, unknown>, right: Record<string, unknown>) =>
    compareReportRows(left, right, sortState, columns);
  const blocks: Record<string, unknown>[][] = [];
  let details: Record<string, unknown>[] = [];
  for (const row of groupedRows) {
    if (row.rowType === 'subtotal') {
      blocks.push([...details.sort(compare), row]);
      details = [];
    } else {
      details.push(row);
    }
  }
  if (details.length > 0) blocks.push(details.sort(compare));
  return blocks.sort((left, right) => compare(left[0], right[0])).flat();
}

export function calculateLocalSummary(
  summary: ReportSummary | null,
  sourceRows: Record<string, unknown>[],
  columns: ReportColumnDefinition[]
): ReportSummary | null {
  if (!summary) return null;

  const values: Record<string, number> = {};
  const valuesByCurrency: Record<string, Record<string, number>> | undefined =
    summary.valuesByCurrency
      ? Object.fromEntries(Object.keys(summary.valuesByCurrency).map((currency) => [currency, {}]))
      : undefined;
  columns.forEach((column) => {
    if (column.type !== 'number' || column.format === 'percent') return;

    if (valuesByCurrency) {
      sourceRows.forEach((row) => {
        const currency = String(getRowValue(row, 'currency') ?? '');
        const currencyValues = (valuesByCurrency[currency] ??= {});
        const rawValue = getRowValue(row, column.key);
        if (rawValue == null || rawValue === '') return;
        const value = Number(rawValue);
        if (Number.isFinite(value)) {
          currencyValues[column.key] = (currencyValues[column.key] ?? 0) + value;
        }
      });
    } else {
      values[column.key] = sourceRows.reduce((total, row) => {
        const rawValue = getRowValue(row, column.key);
        if (rawValue == null || rawValue === '') return total;
        const value = Number(rawValue);
        return Number.isFinite(value) ? total + value : total;
      }, 0);
    }
  });

  const homeCurrency = sumReportHomeCurrencyRows(
    sourceRows as ReportHomeCurrencyRow[]
  );
  const summaryWithoutHomeCurrency = { ...summary };
  delete summaryWithoutHomeCurrency.homeCurrency;
  return {
    ...summaryWithoutHomeCurrency,
    values,
    valuesByCurrency,
    ...(homeCurrency ? { homeCurrency } : {}),
  };
}

export function buildSummaryRow(
  columns: TableColumn[],
  summary: ReportSummary | null
): Record<string, unknown> | null {
  if (!summary) return null;

  const labelColumn = columns.find((column) => column.key !== 'currency' && !isNumericParameterType(column.type ?? ''));
  return columns.reduce<Record<string, unknown>>(
    (row, column) => {
      if (column.key === labelColumn?.key) {
        row[column.key] = summary.label;
      } else if (column.key in summary.values) {
        row[column.key] = summary.values[column.key];
      } else {
        row[column.key] = '-';
      }
      return row;
    },
    { rowType: 'summary' }
  );
}

export function buildSummaryRows(
  columns: TableColumn[],
  summary: ReportSummary | null,
  visibleTotals?: readonly ReportTotalKind[]
): Record<string, unknown>[] {
  if (!summary) return [];
  const rows = summary.valuesByCurrency
    ? Object.entries(summary.valuesByCurrency).map(([currency, values]) => {
        const labelColumn = columns.find(
          (column) => column.key !== 'currency' && !isNumericParameterType(column.type ?? '')
        );
        const summaryLabel = `${summary.label} (${getCurrencyLabel(currency)})`;
        return columns.reduce<Record<string, unknown>>(
          (row, column) => {
            if (column.key === labelColumn?.key) row[column.key] = summaryLabel;
            else if (column.key === 'currency') row[column.key] = getCurrencyLabel(currency);
            else if (column.key in values) row[column.key] = values[column.key];
            else row[column.key] = '-';
            return row;
          },
          { rowType: 'summary', currency: getCurrencyLabel(currency) }
        );
      })
    : [buildSummaryRow(columns, summary)].filter(
        (row): row is Record<string, unknown> => row !== null
      );

  const homeCurrency = summary.homeCurrency;
  if (!homeCurrency) return filterReportTotalRows(rows, visibleTotals);

  const labelColumn = columns.find(
    (column) => column.key !== 'currency' && !isNumericParameterType(column.type ?? '')
  );
  const labels = getLocaleTexts().pages.clientReports;
  const approximate = Object.keys(homeCurrency.reasons ?? {}).length > 0;
  const homeCurrencyRow = columns.reduce<Record<string, unknown>>(
    (row, column) => {
      if (column.key === labelColumn?.key) {
        row[column.key] = labels.consolidatedHomeCurrencyFor(
          getCurrencyLabel(homeCurrency.currency), approximate
        );
      } else if (column.key === 'currency') {
        row[column.key] = getCurrencyLabel(homeCurrency.currency);
      } else if (column.exportFormat !== 'percent') {
        const homeMetricKey = column.homeCurrencyMetricKey ?? column.key;
        if (Object.hasOwn(homeCurrency.values, homeMetricKey)) {
          row[column.key] = homeCurrency.values[homeMetricKey] ?? labels.unavailableAmount;
        } else {
          row[column.key] = '-';
        }
      } else {
        row[column.key] = '-';
      }
      return row;
    },
    {
      rowType: 'summary',
      homeCurrencySummary: true,
      _summaryDescription: approximate
        ? labels.consolidatedHomeCurrencyApproximateCalculation(labels.consolidatedHomeCurrencyCalculation)
        : labels.consolidatedHomeCurrencyCalculation,
      currency: getCurrencyLabel(homeCurrency.currency),
    }
  );

  return filterReportTotalRows([...rows, homeCurrencyRow], visibleTotals);
}

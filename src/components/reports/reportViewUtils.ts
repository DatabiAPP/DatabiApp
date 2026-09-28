import type { ReportColumnDefinition, ReportSummary } from '@/api/reportServices';
import type { ReportFilterState } from '@/components/reports/ReportAdvancedFiltersModal';
import type { TableColumn } from '@/types/tableViewer';
import { formatDateDDMMYYYY, getDateTimestamp } from '@/utils/dateFormatting';

export const REPORT_GROUP_COLUMN_PREFIX = '__reportGroupColumn';

export type ReportSortState = { key: string; direction: 'asc' | 'desc' };

export function getGroupColumnKey(index: number): string {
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

export function applyLocalFilters(
  sourceRows: Record<string, unknown>[],
  options: { filters: ReportFilterState[]; search: string; columns?: ReportColumnDefinition[] }
): Record<string, unknown>[] {
  const normalizedSearch = normalizeValue(options.search.trim());
  const dateColumns = new Set(
    (options.columns ?? [])
      .filter((column) => column.type?.toLowerCase().includes('date'))
      .map((column) => column.key)
  );

  return sourceRows.filter((row) => {
    const matchesFilters = options.filters.every((filter) =>
      matchesFilter(getRowValue(row, filter.key), filter)
    );
    const matchesSearch =
      !normalizedSearch ||
      Object.entries(row).some(([key, value]) => {
        const searchableValue = dateColumns.has(key)
          ? formatDateDDMMYYYY(value as Date | string | number)
          : value;
        return normalizeValue(searchableValue).includes(normalizedSearch);
      });
    return matchesFilters && matchesSearch;
  });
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
                  sortState ? compareRows(left, right, sortState, columns) : 0
                )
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
        return [
          ...details,
          {
            [groupColumnKey]: `${groupTotalLabel} ${group.value}`,
            ...totals,
            rowType: 'subtotal',
          },
        ];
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
  return [...groupedRows].sort((left, right) => compareRows(left, right, sortState, columns));
}

export function calculateLocalSummary(
  summary: ReportSummary | null,
  sourceRows: Record<string, unknown>[],
  columns: ReportColumnDefinition[]
): ReportSummary | null {
  if (!summary) return null;

  const values = { ...summary.values };
  columns.forEach((column) => {
    if (column.type !== 'number') return;

    values[column.key] = sourceRows.reduce((total, row) => {
      const value = Number(getRowValue(row, column.key));
      return Number.isFinite(value) ? total + value : total;
    }, 0);
  });

  return { ...summary, values };
}

export function buildSummaryRow(
  columns: TableColumn[],
  summary: ReportSummary | null
): Record<string, unknown> | null {
  if (!summary) return null;

  const labelColumn = columns[0];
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

import type {
  ClientReportDefinition,
  ReportColumnDefinition,
  ReportComparisonResponse,
} from '@/api/reportServices';
import {
  getGroupColumnKey,
  getRowValue,
  type ReportSortState,
} from '@/components/reports/reportViewUtils';
import { getCurrencySymbol } from '@/components/reports/reportCurrencyUtils';
import type { TableColumn } from '@/types/tableViewer';

export interface ReportPivotState {
  key: string;
  label: string;
}

export interface ReportPivotDimension {
  key: string;
  label: string;
  type?: string;
}

export type ReportPivotAggregation = 'sum' | 'count' | 'exists' | 'average' | 'min' | 'max';

function normalizePivotValue(value: unknown, emptyLabel: string): string {
  const normalized = String(value ?? '').trim();
  return normalized || emptyLabel;
}

function pivotColumnKey(value: string, metric: string): string {
  return `pivot_${encodeURIComponent(value)}_${metric}`;
}

function aggregateValues(
  rows: Record<string, unknown>[],
  metricKey: string,
  aggregation: ReportPivotAggregation
): unknown {
  if (rows.length === 0) return undefined;
  if (aggregation === 'exists') return '✓';
  if (aggregation === 'count') return rows.length;

  const values = rows
    .map((row) => Number(row[metricKey]))
    .filter((value) => Number.isFinite(value));
  if (values.length === 0) return undefined;
  if (aggregation === 'average') return values.reduce((sum, value) => sum + value, 0) / values.length;
  if (aggregation === 'min') return Math.min(...values);
  if (aggregation === 'max') return Math.max(...values);
  return values.reduce((sum, value) => sum + value, 0);
}

export function buildPivotReport(
  rows: Record<string, unknown>[],
  pivot: ReportPivotState,
  rowDimensions: ReportPivotDimension[],
  reportColumns: ReportColumnDefinition[],
  emptyLabel: string,
  subtotalLabel: string,
  aggregation: ReportPivotAggregation,
  includeSubtotals: boolean,
  currencyFormatter: Intl.NumberFormat
): { columns: TableColumn[]; rows: Record<string, unknown>[] } {
  const dimensions = rowDimensions
    .filter((dimension) => dimension.key !== pivot.key)
    .filter(
      (dimension, index, allDimensions) =>
        allDimensions.findIndex((candidate) => candidate.key === dimension.key) === index
    );
  const numericColumns = reportColumns.filter(
    (column) =>
      ['number', 'numeric', 'decimal', 'integer'].includes(column.type?.toLowerCase() ?? '')
  );
  const rowKeys = dimensions.map((dimension) => dimension.key);
  const groups = new Map<string, Record<string, unknown>[]>();

  rows.forEach((row) => {
    const key = rowKeys
      .map((column) => normalizePivotValue(getRowValue(row, column), emptyLabel))
      .join('\u0001');
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  });

  const pivotValues = [
    ...new Set(rows.map((row) => normalizePivotValue(getRowValue(row, pivot.key), emptyLabel))),
  ];
  const columns: TableColumn[] = [
    ...(dimensions.some((dimension) => dimension.key === 'currency')
      ? [{ key: 'currency', label: 'Moneda', type: 'string' }]
      : []),
    ...dimensions.filter((dimension) => dimension.key !== 'currency').map((dimension) => ({
      key: dimension.key,
      label: dimension.label,
      type: dimension.type,
    })),
    ...numericColumns.flatMap((column) =>
      pivotValues.map((value) => ({
        key: pivotColumnKey(value, column.key),
        label: `${column.label} · ${value}`,
        type: aggregation === 'exists' ? 'string' : 'number',
        exportFormat:
          aggregation === 'exists' ? undefined : aggregation === 'count' ? 'number' : 'currency',
        render: (cellValue: unknown, row: Record<string, unknown>) =>
          aggregation === 'exists'
            ? String(cellValue ?? '-')
            : aggregation === 'count'
              ? cellValue == null
                ? '-'
                : currencyFormatter.format(Number(cellValue))
            : formatMonetaryValue(cellValue, currencyFormatter, row),
      }))
    ),
  ];

  const detailRows = [...groups.values()].map((groupRows) => {
    const result: Record<string, unknown> = {};
    dimensions.forEach((dimension) => {
      result[dimension.key] = normalizePivotValue(
        getRowValue(groupRows[0] ?? {}, dimension.key),
        emptyLabel
      );
    });
    pivotValues.forEach((value) => {
      const valueRows = groupRows.filter(
        (row) => normalizePivotValue(getRowValue(row, pivot.key), emptyLabel) === value
      );
      numericColumns.forEach((column) => {
        result[pivotColumnKey(value, column.key)] =
          aggregateValues(valueRows, column.key, aggregation);
      });
    });
    return result;
  });

  if (!includeSubtotals || dimensions.length === 0) return { columns, rows: detailRows };

  const firstDimension = dimensions.find((dimension) => dimension.key !== 'currency') ?? dimensions[0];
  const subtotalGroups = new Map<string, Record<string, unknown>[]>();
  detailRows.forEach((row) => {
    const value = normalizePivotValue(row[firstDimension.key], emptyLabel);
    const group = subtotalGroups.get(value) ?? [];
    group.push(row);
    subtotalGroups.set(value, group);
  });

  const rowsWithSubtotals: Record<string, unknown>[] = [];
  subtotalGroups.forEach((groupRows, groupValue) => {
    rowsWithSubtotals.push(...groupRows);
    const subtotal: Record<string, unknown> = {
      [firstDimension.key]: `${subtotalLabel} ${groupValue}`,
      rowType: 'subtotal',
    };
    dimensions.slice(1).forEach((dimension) => {
      subtotal[dimension.key] = '';
    });
    pivotValues.forEach((value) => {
      numericColumns.forEach((column) => {
        const metricKey = pivotColumnKey(value, column.key);
        const metricRows = groupRows.filter((row) => row[metricKey] !== undefined);
        subtotal[metricKey] =
          aggregation === 'exists'
            ? metricRows.length > 0
              ? '✓'
              : undefined
            : aggregateValues(metricRows, metricKey, aggregation);
      });
    });
    rowsWithSubtotals.push(subtotal);
  });

  return { columns, rows: rowsWithSubtotals };
}

interface ComparisonColumnLabels {
  comparison: string;
  currentPeriod: string;
  previousPeriod: string;
  change: string;
  changePercent: string;
}

function formatMonetaryValue(
  value: unknown,
  currencyFormatter: Intl.NumberFormat,
  row: Record<string, unknown>
): string {
  if (value == null) return '-';
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '-';
  return `${getCurrencySymbol(row.currency)}${currencyFormatter.format(numericValue)}`;
}

export function buildReportColumns(
  selectedReport: ClientReportDefinition | undefined,
  groupBy: ReportSortState[],
  currencyFormatter: Intl.NumberFormat,
  currencyAware = false
): TableColumn[] {
  const groupingOptions = selectedReport?.parameters ?? [];
  const parameterColumnKeys = new Set(groupingOptions.map((option) => option.key));
  const currencyColumn = selectedReport?.columns?.find((column) => column.key === 'currency');

  return [
    ...(currencyAware
      ? [
          {
            key: 'currency',
            label: currencyColumn?.label ?? 'Moneda',
            type: currencyColumn?.type ?? 'string',
          },
        ]
      : []),
    ...groupBy.map((group, index) => {
      const parameter = groupingOptions.find((option) => option.key === group.key);
      return {
        key: getGroupColumnKey(index),
        label: parameter?.name ?? group.key,
        type: parameter?.type,
      };
    }),
    ...(selectedReport?.columns ?? [])
      .filter(
        (column) =>
          column.key !== 'groupValue' &&
          column.key !== 'currency' &&
          !parameterColumnKeys.has(column.key)
      )
      .map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type,
        exportFormat: column.type === 'number' ? 'currency' : undefined,
        render:
          column.type === 'number'
            ? (value: unknown, row: Record<string, unknown>) =>
                formatMonetaryValue(value, currencyFormatter, row)
            : undefined,
      })),
  ];
}

export function buildComparisonColumns(
  selectedReport: ClientReportDefinition | undefined,
  comparison: ReportComparisonResponse | null,
  labels: ComparisonColumnLabels,
  currencyFormatter: Intl.NumberFormat,
  activeComparisonYear?: number
): TableColumn[] {
  if (!comparison) return [];

  const baseColumns = (selectedReport?.columns ?? []).filter((column) => column.type === 'number');
  const comparisonYears = [
    ...new Set(
      comparison.data.flatMap((row) =>
        Object.keys(row)
          .filter((key) => key.startsWith('previous_'))
          .map((key) => key.match(/_(\d{4})$/)?.[1])
          .filter((year): year is string => Boolean(year))
      )
    ),
  ];
  const selectedYear =
    activeComparisonYear !== undefined && comparisonYears.includes(String(activeComparisonYear))
      ? String(activeComparisonYear)
      : undefined;
  const years =
    comparisonYears.length > 0
      ? selectedYear === undefined
        ? comparisonYears
        : [selectedYear]
      : [comparison.periods.previous.key];
  return [
    { key: 'comparisonLabel', label: labels.comparison },
    ...(comparison.data.some((row) => 'currency' in row)
      ? [
          {
            key: 'currency',
            label:
              selectedReport?.columns?.find((column) => column.key === 'currency')?.label ??
              'Currency',
          },
        ]
      : []),
    ...baseColumns.flatMap((column) => [
      {
        key: `current_${column.key}`,
        label: `${column.label} · Actual`,
        type: 'number',
        exportFormat: 'currency' as const,
        render: (value: unknown, row: Record<string, unknown>) =>
          formatMonetaryValue(value, currencyFormatter, row),
      },
      ...years.flatMap((year) => {
        const suffix = comparisonYears.length > 0 ? `_${year}` : '';
        return [
          {
            key: `previous_${column.key}${suffix}`,
            label: `${column.label} · ${year}`,
            type: 'number',
            exportFormat: 'currency' as const,
            render: (value: unknown, row: Record<string, unknown>) =>
              formatMonetaryValue(value, currencyFormatter, row),
          },
          {
            key: `change_${column.key}${suffix}`,
            label: `${column.label} · Variación ${year}`,
            type: 'number',
            exportFormat: 'currency' as const,
            render: (value: unknown, row: Record<string, unknown>) =>
              formatMonetaryValue(value, currencyFormatter, row),
          },
          {
            key: `changePercent_${column.key}${suffix}`,
            label: `${column.label} · % ${year}`,
            type: 'number',
            exportFormat: 'percent' as const,
            render: (value: unknown) => (value == null ? '-' : `${Number(value).toFixed(2)}%`),
          },
        ];
      }),
    ]),
  ];
}

export function buildMultiComparisonResponse(
  comparisons: Array<{ year: number; result: ReportComparisonResponse }>
): ReportComparisonResponse | null {
  const first = comparisons[0]?.result;
  if (!first) return null;

  const rows = new Map<string, Record<string, unknown>>();
  comparisons.forEach(({ year, result }) => {
    result.data.forEach((row) => {
      const key = `${String(row.comparisonType)}|${String(row.comparisonLabel)}|${String(row.currency ?? '')}`;
      const target = rows.get(key) ?? {
        comparisonType: row.comparisonType,
        comparisonLabel: row.comparisonLabel,
        ...(row.currency !== undefined ? { currency: row.currency } : {}),
      };
      Object.keys(row).forEach((field) => {
        if (field.startsWith('current_')) {
          target[field] = row[field];
          return;
        }
        if (field.startsWith('previous_')) target[`${field}_${year}`] = row[field];
        if (field.startsWith('change_')) target[`${field}_${year}`] = row[field];
        if (field.startsWith('changePercent_')) target[`${field}_${year}`] = row[field];
      });
      rows.set(key, target);
    });
  });

  return { periods: first.periods, data: [...rows.values()] };
}

function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-CR');
}

function toFiniteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

// Aplica el buscador a la comparación por años: se busca en la etiqueta de la fila (que reúne los
// campos descriptivos) y en la moneda, y los totales se recalculan con las filas que quedan.
export function filterComparisonBySearch(
  comparison: ReportComparisonResponse | null,
  search: string
): ReportComparisonResponse | null {
  const normalizedSearch = normalizeSearchText(search.trim());
  if (!comparison || !normalizedSearch) return comparison;

  const details = comparison.data.filter(
    (row) =>
      row.comparisonType === 'row' &&
      [row.comparisonLabel, row.currency].some((value) =>
        normalizeSearchText(value).includes(normalizedSearch)
      )
  );

  const totals = comparison.data
    .filter((row) => row.comparisonType === 'total')
    .flatMap((total) => {
      const scope = details.filter(
        (row) => total.currency === undefined || row.currency === total.currency
      );
      if (scope.length === 0) return [];

      const result: Record<string, unknown> = { ...total };
      Object.keys(total)
        .filter((key) => key.startsWith('previous_') || key.startsWith('current_'))
        .forEach((key) => {
          result[key] = scope.reduce((sum, row) => sum + toFiniteNumber(row[key]), 0);
        });
      Object.keys(total)
        .filter((key) => key.startsWith('previous_'))
        .forEach((previousKey) => {
          const rest = previousKey.slice('previous_'.length);
          const currentKey = `current_${rest.replace(/_\d{4}$/, '')}`;
          const current = toFiniteNumber(result[currentKey]);
          const previous = toFiniteNumber(result[previousKey]);
          result[`change_${rest}`] = current - previous;
          result[`changePercent_${rest}`] =
            previous === 0 ? (current === 0 ? 0 : null) : ((current - previous) / previous) * 100;
        });
      return [result];
    });

  return { ...comparison, data: [...totals, ...details] };
}
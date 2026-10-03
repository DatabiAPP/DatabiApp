import type { ClientReportDefinition, ReportComparisonResponse } from '@/api/reportServices';
import { getGroupColumnKey, type ReportSortState } from '@/components/reports/reportViewUtils';
import { getCurrencySymbol } from '@/components/reports/reportCurrencyUtils';
import type { TableColumn } from '@/types/tableViewer';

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

  return [
    ...groupBy.map((group, index) => {
      const parameter = groupingOptions.find((option) => option.key === group.key);
      return {
        key: getGroupColumnKey(index),
        label: parameter?.name ?? group.key,
        type: parameter?.type,
      };
    }),
    ...(currencyAware ? [{ key: 'currency', label: 'Moneda', type: 'string' }] : []),
    ...(selectedReport?.columns ?? [])
      .filter((column) => column.key !== 'groupValue' && !parameterColumnKeys.has(column.key))
      .map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type,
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
  const years =
    comparisonYears.length > 0
      ? activeComparisonYear === undefined
        ? comparisonYears
        : [String(activeComparisonYear)]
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
            render: (value: unknown, row: Record<string, unknown>) =>
              formatMonetaryValue(value, currencyFormatter, row),
          },
          {
            key: `change_${column.key}${suffix}`,
            label: `${column.label} · Variación ${year}`,
            type: 'number',
            render: (value: unknown, row: Record<string, unknown>) =>
              formatMonetaryValue(value, currencyFormatter, row),
          },
          {
            key: `changePercent_${column.key}${suffix}`,
            label: `${column.label} · % ${year}`,
            type: 'number',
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

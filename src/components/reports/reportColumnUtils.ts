import type { ClientReportDefinition, ReportComparisonResponse } from '@/api/reportServices';
import { getGroupColumnKey, type ReportSortState } from '@/components/reports/reportViewUtils';
import type { TableColumn } from '@/types/tableViewer';

interface ComparisonColumnLabels {
  comparison: string;
  currentPeriod: string;
  previousPeriod: string;
  change: string;
  changePercent: string;
}

export function buildReportColumns(
  selectedReport: ClientReportDefinition | undefined,
  groupBy: ReportSortState[],
  currencyFormatter: Intl.NumberFormat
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
    ...(selectedReport?.columns ?? [])
      .filter((column) => column.key !== 'groupValue' && !parameterColumnKeys.has(column.key))
      .map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type,
        render:
          column.type === 'number'
            ? (value: unknown) => currencyFormatter.format(Number(value))
            : undefined,
      })),
  ];
}

export function buildComparisonColumns(
  selectedReport: ClientReportDefinition | undefined,
  comparison: ReportComparisonResponse | null,
  labels: ComparisonColumnLabels,
  currencyFormatter: Intl.NumberFormat
): TableColumn[] {
  if (!comparison) return [];

  const baseColumns = (selectedReport?.columns ?? []).filter((column) => column.type === 'number');
  return [
    { key: 'comparisonLabel', label: labels.comparison },
    ...baseColumns.flatMap((column) => [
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
    ]),
  ];
}

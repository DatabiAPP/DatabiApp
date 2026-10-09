import type { ReportComparisonResponse } from '@/api/reportServices';
import type { ReportFilterState } from '@/components/reports/ReportAdvancedFiltersModal';
import { applyLocalFilters } from '@/components/reports/reportViewUtils';
import type { TableColumn } from '@/types/tableViewer';

function toFiniteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function filterComparisonRows(
  comparison: ReportComparisonResponse | null,
  filters: ReportFilterState[],
  search: string,
  columns: TableColumn[]
): ReportComparisonResponse | null {
  if (!comparison || (!filters.some((filter) => filter.value.trim()) && !search.trim())) {
    return comparison;
  }

  const details = comparison.data.filter((row) => {
    if (row.comparisonType !== 'row') return false;
    const source = row.filterValues;
    const values = {
      ...(source && typeof source === 'object' && !Array.isArray(source) ? source : {}),
      ...row,
    };
    if (!applyLocalFilters([values], { filters, search: '' }).length) return false;
    const searchable = Object.fromEntries(columns.map((column) => [column.key, row[column.key]]));
    return applyLocalFilters([searchable], { filters: [], search }).length > 0;
  });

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

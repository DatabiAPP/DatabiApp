import type {
  ReportComparisonPeriod,
  ReportComparisonResult,
  ServerReportDefinition,
} from './reportTypes.js';

type ReportRow = Record<string, unknown>;

function toNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function sumNumericValues(rows: ReportRow[], numericKeys: string[]): ReportRow {
  const totals: ReportRow = {};
  for (const row of rows) {
    if (row.rowType === 'subtotal') continue;
    for (const numericKey of numericKeys) {
      totals[numericKey] = toNumber(totals[numericKey]) + toNumber(row[numericKey]);
    }
  }
  return totals;
}

export function buildComparisonResult(
  currentRows: ReportRow[],
  previousRows: ReportRow[],
  definition: ServerReportDefinition,
  totalLabel: string,
  periods: { current: ReportComparisonPeriod; previous: ReportComparisonPeriod }
): ReportComparisonResult | null {
  const numericColumns = (definition.columns ?? []).filter(column =>
    ['number', 'numeric', 'decimal', 'integer'].includes(column.type?.toLowerCase() ?? '')
  );
  const numericKeys = numericColumns.map(column => column.key);
  if (numericColumns.length === 0) return null;
  const current = sumNumericValues(currentRows, numericKeys);
  const previous = sumNumericValues(previousRows, numericKeys);
  const row: ReportRow = { comparisonLabel: totalLabel };

  for (const column of numericColumns) {
    const currentValue = toNumber(current[column.key]);
    const previousValue = toNumber(previous[column.key]);
    const change = currentValue - previousValue;
    row[`current_${column.key}`] = currentValue;
    row[`previous_${column.key}`] = previousValue;
    row[`change_${column.key}`] = change;
    row[`changePercent_${column.key}`] =
      previousValue === 0 ? (currentValue === 0 ? 0 : null) : (change / previousValue) * 100;
  }

  return { periods, data: [row] };
}

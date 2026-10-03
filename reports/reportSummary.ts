import { hasCurrencyRows, sumNumericValuesByCurrency } from './currency.js';

export interface ReportSummaryOptions {
  label: string;
  numericKeys: readonly string[];
}

export interface ReportSummary {
  label: string;
  values: Record<string, number>;
  valuesByCurrency?: Record<string, Record<string, number>>;
}

export function buildReportSummary<TRow extends object>(
  rows: readonly TRow[],
  options: ReportSummaryOptions
): ReportSummary {
  const rowsAsRecords = rows as readonly Record<string, unknown>[];
  if (hasCurrencyRows(rowsAsRecords)) {
    return {
      label: options.label,
      values: {},
      valuesByCurrency: sumNumericValuesByCurrency(rowsAsRecords, options.numericKeys, 'currency'),
    };
  }

  const values: Record<string, number> = {};

  for (const numericKey of options.numericKeys) {
    values[numericKey] = rows.reduce((total, row) => {
      const value = Number((row as Record<string, unknown>)[numericKey]);
      return Number.isFinite(value) ? total + value : total;
    }, 0);
  }

  return { label: options.label, values };
}

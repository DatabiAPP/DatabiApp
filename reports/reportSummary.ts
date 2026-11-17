import {
  sumReportHomeCurrencyRows,
  type ReportHomeCurrencyRow,
  type ReportSummary,
} from '@ikxvxn/databi-sharedtypes';
import { hasCurrencyRows, sumNumericValuesByCurrency } from './currency.js';
export type { ReportSummary } from '@ikxvxn/databi-sharedtypes';

export interface ReportSummaryOptions {
  label: string;
  numericKeys: readonly string[];
}

export function buildReportSummary<TRow extends object>(
  rows: readonly TRow[],
  options: ReportSummaryOptions
): ReportSummary {
  const rowsAsRecords = rows as readonly Record<string, unknown>[];
  const homeCurrency = sumReportHomeCurrencyRows(
    rowsAsRecords as readonly ReportHomeCurrencyRow[]
  );
  if (hasCurrencyRows(rowsAsRecords)) {
    return {
      label: options.label,
      values: {},
      valuesByCurrency: sumNumericValuesByCurrency(rowsAsRecords, options.numericKeys, 'currency'),
      ...(homeCurrency ? { homeCurrency } : {}),
    };
  }

  const values: Record<string, number> = {};

  for (const numericKey of options.numericKeys) {
    values[numericKey] = rows.reduce((total, row) => {
      const value = Number((row as Record<string, unknown>)[numericKey]);
      return Number.isFinite(value) ? total + value : total;
    }, 0);
  }

  return { label: options.label, values, ...(homeCurrency ? { homeCurrency } : {}) };
}

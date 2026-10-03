import { parseReportDate } from './dateUtils.js';
import type { ReportComparisonPeriod } from './reportTypes.js';

const DATE_FILTERS = ['startDate', 'endDate'] as const;

function formatReportDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${date.getUTCFullYear()}`;
}

function shiftDateByYears(value: unknown, fieldName: string, offsetYears: number, lang?: string) {
  const date = parseReportDate(value, fieldName, lang);
  const shifted = new Date(date);
  shifted.setUTCFullYear(shifted.getUTCFullYear() + offsetYears);

  // Date.setUTCFullYear normalizes February 29 to March 1 in non-leap years.
  if (date.getUTCMonth() === 1 && date.getUTCDate() === 29 && shifted.getUTCMonth() !== 1) {
    shifted.setUTCDate(0);
  }

  return formatReportDate(shifted);
}

export function getComparisonPeriod(
  filters: Record<string, unknown>,
  offsetYears: number,
  lang?: string
): ReportComparisonPeriod {
  const startDate = shiftDateByYears(filters.startDate, 'startDate', offsetYears, lang);
  const endDate = shiftDateByYears(filters.endDate, 'endDate', offsetYears, lang);
  const year = startDate.slice(-4);

  return { key: year, startDate, endDate };
}

export function getCurrentPeriod(
  filters: Record<string, unknown>,
  lang?: string
): ReportComparisonPeriod {
  const startDate = String(filters.startDate);
  const endDate = String(filters.endDate);
  parseReportDate(startDate, 'startDate', lang);
  parseReportDate(endDate, 'endDate', lang);
  return { key: startDate.slice(-4), startDate, endDate };
}

export function withComparisonPeriod(
  filters: Record<string, unknown>,
  period: ReportComparisonPeriod
): Record<string, unknown> {
  return {
    ...filters,
    startDate: period.startDate,
    endDate: period.endDate,
  };
}

export function hasDateRange(filters: Record<string, unknown>): boolean {
  return DATE_FILTERS.every(key => typeof filters[key] === 'string');
}

export function isCurrentYearDateRange(filters: Record<string, unknown>, lang?: string): boolean {
  if (!hasDateRange(filters)) return false;
  const currentYear = new Date().getUTCFullYear();
  return (
    parseReportDate(filters.startDate, 'startDate', lang).getUTCFullYear() === currentYear &&
    parseReportDate(filters.endDate, 'endDate', lang).getUTCFullYear() === currentYear
  );
}

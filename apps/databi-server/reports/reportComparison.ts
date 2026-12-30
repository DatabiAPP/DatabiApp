import { parseReportDate } from './dateUtils.js';
import type { ReportComparisonPeriod, ServerReportDefinition } from './reportTypes.js';
import type { ReportContext, ReportStrategy } from './reportTypes.js';
import { applyReportQuery } from './reportQuery.js';
import { getServerTexts } from '../i18n/index.js';
import { isNumericParameterType, type ReportOptionFilter } from '@ikxvxn/databi-sharedtypes';

const DATE_FILTERS = ['startDate', 'endDate'] as const;

/** La carga normal no consulta historicos; solo una peticion explicita de un reporte temporal los habilita. */
export function isReportComparisonRequested(
  filters: Record<string, unknown>,
  definition: ServerReportDefinition
): boolean {
  const comparison = filters.comparison;
  return Boolean(
    comparison &&
      typeof comparison === 'object' &&
      (comparison as { enabled?: unknown }).enabled === true &&
      definition.filters.some(filter => filter.type === 'date') &&
      definition.columns?.some(column => isNumericParameterType(column.type ?? ''))
  );
}

/** Descubre anos comparables sin ejecutar el periodo actual ni transferir filas al cliente.
 * Prefiere la consulta ligera de la Strategy; el fallback conserva los filtros de reportes legacy. */
export async function getAvailableReportComparisonYears(
  strategy: ReportStrategy<Record<string, unknown>, unknown>,
  filters: Record<string, unknown>,
  context: ReportContext,
  optionFilters: ReportOptionFilter[] = []
): Promise<number[]> {
  if (
    !strategy.definition.filters.some(filter => filter.type === 'date') ||
    !strategy.definition.columns?.some(column => isNumericParameterType(column.type ?? '')) ||
    !isCurrentYearDateRange(filters, context.lang)
  )
    return [];

  if (strategy.getAvailableComparisonYears && !filters.search &&
    !optionFilters.some(({ values }) => values.length)) {
    return strategy.getAvailableComparisonYears(filters, context);
  }
  const years: number[] = [];
  for (let offset = -1; offset >= -10; offset -= 1) {
    const period = getComparisonPeriod(filters, offset, context.lang);
    const previousFilters = withComparisonPeriod(filters, period);
    delete previousFilters.comparison;
    const result = await strategy.execute(
      strategy.validateFilters(previousFilters, context.lang),
      context
    );
    const queried = applyReportQuery(
      result,
      previousFilters,
      strategy.definition,
      getServerTexts(context.lang).REPORT_TOTAL_GENERAL,
      { paginate: false, optionFilters }
    );
    if (queried.data.length) years.push(Number(period.key));
  }
  return years;
}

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

import { REPORT_DATE_FORMAT, REPORT_DATE_REGEX } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

/**
 * Valida que `filters.startDate`/`filters.endDate` sean fechas de reporte válidas
 * y que el rango sea coherente (startDate <= endDate). Compartido por las
 * estrategias de reporte que filtran por rango de fechas.
 */
export function validateDateRangeFilters<T extends Record<string, unknown>>(
  filters: T,
  lang?: string
): T & { startDate: string; endDate: string } {
  const t = getServerTexts(lang);
  const startDate = parseReportDate(filters.startDate, 'startDate', lang);
  const endDate = parseReportDate(filters.endDate, 'endDate', lang);
  assertOrThrow(startDate <= endDate, 400, t.REPORT_DATE_RANGE_INVALID);

  return {
    ...filters,
    startDate: filters.startDate as string,
    endDate: filters.endDate as string,
  };
}

export function parseReportDate(value: unknown, fieldName: string, lang?: string): Date {
  const t = getServerTexts(lang);
  assertOrThrow(
    typeof value === 'string' && REPORT_DATE_REGEX.test(value),
    400,
    `${fieldName} debe tener formato ${REPORT_DATE_FORMAT}`
  );

  const [day, month, year] = value.split('-');
  const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  assertOrThrow(
    !Number.isNaN(date.getTime()) &&
      date.getUTCFullYear() === Number(year) &&
      date.getUTCMonth() + 1 === Number(month) &&
      date.getUTCDate() === Number(day),
    400,
    t.REPORT_DATE_INVALID(fieldName)
  );
  return date;
}

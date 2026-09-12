import { REPORT_DATE_FORMAT, REPORT_DATE_REGEX } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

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

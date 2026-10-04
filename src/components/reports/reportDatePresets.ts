export type DatePresetKey =
  | 'currentMonth'
  | 'previousMonth'
  | 'previousYearPreviousMonth'
  | 'currentYearPreviousMonth'
  | 'previousYear'
  | 'currentYear';

export const DATE_PRESET_KEYS: DatePresetKey[] = [
  'currentMonth',
  'previousMonth',
  'previousYearPreviousMonth',
  'currentYearPreviousMonth',
  'previousYear',
  'currentYear',
];

export function getAvailableDatePresetKeys(currentDate = new Date()): DatePresetKey[] {
  const month = currentDate.getMonth();
  return DATE_PRESET_KEYS.filter(
    (preset) => preset !== 'currentYearPreviousMonth' || month > 0
  );
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : '';
}

export function toIsoDateFromDisplay(displayDate: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(displayDate);
  if (!match) return '';

  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return '';
  }

  return `${year}-${month}-${day}`;
}

export function isValidDisplayDateRange(startDate: string, endDate: string): boolean {
  const start = toIsoDateFromDisplay(startDate);
  const end = toIsoDateFromDisplay(endDate);
  return Boolean(start && end && start <= end);
}

export function isCurrentYearDateRange(startDate: string, endDate: string): boolean {
  const currentYear = new Date().getFullYear().toString();
  return (
    isValidDisplayDateRange(startDate, endDate) &&
    startDate.slice(-4) === currentYear &&
    endDate.slice(-4) === currentYear
  );
}

export function getDateRangeForPreset(
  preset: DatePresetKey,
  currentDate = new Date()
): { startDate: string; endDate: string } {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const day = currentDate.getDate();
  const date = (dateYear: number, dateMonth: number, dateDay: number) =>
    toIsoDate(new Date(Date.UTC(dateYear, dateMonth, dateDay)));

  switch (preset) {
    case 'currentMonth':
      return { startDate: date(year, month, 1), endDate: date(year, month, day) };
    case 'previousMonth':
      return { startDate: date(year, month - 1, 1), endDate: date(year, month, 0) };
    case 'previousYearPreviousMonth':
      return { startDate: date(year - 1, 0, 1), endDate: date(year - 1, month, 0) };
    case 'currentYearPreviousMonth':
      if (month === 0) {
        return { startDate: date(year, 0, 1), endDate: date(year, 0, 0) };
      }
      return { startDate: date(year, 0, 1), endDate: date(year, month, 0) };
    case 'previousYear':
      return { startDate: date(year - 1, 0, 1), endDate: date(year, 0, 0) };
    case 'currentYear':
      return { startDate: date(year, 0, 1), endDate: date(year, month, day) };
  }
}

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

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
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
      return { startDate: date(year, 0, 1), endDate: date(year, month, 0) };
    case 'previousYear':
      return { startDate: date(year - 1, 0, 1), endDate: date(year, 0, 0) };
    case 'currentYear':
      return { startDate: date(year, 0, 1), endDate: date(year, month, day) };
  }
}

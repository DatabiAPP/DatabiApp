export function getDateTimestamp(value: unknown): number | null {
  if (
    value === null ||
    (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date))
  ) {
    return null;
  }

  const dateOnlyMatch = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  const date = dateOnlyMatch
    ? new Date(
        Date.UTC(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
      )
    : value instanceof Date
      ? value
      : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function getDateParts(value: Date | string | number): [number, number, number] | null {
  if (typeof value === 'string') {
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (dateOnlyMatch) {
      return [Number(dateOnlyMatch[3]), Number(dateOnlyMatch[2]), Number(dateOnlyMatch[1])];
    }
  }

  const timestamp = getDateTimestamp(value);
  if (timestamp === null) return null;
  const date = new Date(timestamp);

  return [date.getDate(), date.getMonth() + 1, date.getFullYear()];
}

export function formatDateDDMMYYYY(value: Date | string | number): string {
  const parts = getDateParts(value);
  if (!parts) return String(value);

  const [day, month, year] = parts;
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

export function formatDateDDMMYYYYInTimeZone(
  value: unknown,
  timeZone: string,
  unknownLabel: string
): string {
  if (
    value === null ||
    (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date))
  ) {
    return unknownLabel;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return unknownLabel;

  return new Intl.DateTimeFormat('es-CR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(date);
}

export interface UtcDayRange {
  start: Date;
  end: Date;
}

interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getZonedDateParts(formatter: Intl.DateTimeFormat, value: Date): ZonedDateParts {
  const parts = formatter.formatToParts(value);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function utcTimestamp(parts: ZonedDateParts): number {
  const value = new Date(0);
  value.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  value.setUTCHours(parts.hour, parts.minute, parts.second, 0);
  return value.getTime();
}

function getZonedDayStart(
  date: string,
  pseudoUtcMidnight: number,
  formatter: Intl.DateTimeFormat
): Date | null {
  const offsets = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) {
    const instant = pseudoUtcMidnight + hours * 60 * 60 * 1000;
    const parts = getZonedDateParts(formatter, new Date(instant));
    offsets.add(utcTimestamp(parts) - instant);
  }

  const candidates = [...offsets]
    .map(offset => pseudoUtcMidnight - offset)
    .filter(instant => {
      const parts = getZonedDateParts(formatter, new Date(instant));
      const localDate = [
        String(parts.year).padStart(4, '0'),
        String(parts.month).padStart(2, '0'),
        String(parts.day).padStart(2, '0'),
      ].join('-');
      return localDate === date;
    })
    .sort((left, right) => left - right);

  return candidates.length > 0 ? new Date(candidates[0]) : null;
}

export function getUtcDayRangeForTimeZone(date: string, timeZone: string): UtcDayRange | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !timeZone) return null;

  const pseudoMidnight = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isNaN(pseudoMidnight.getTime()) ||
    pseudoMidnight.toISOString().slice(0, 10) !== date
  ) {
    return null;
  }

  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-CA-u-ca-iso8601-nu-latn', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    return null;
  }

  const nextPseudoMidnight = new Date(pseudoMidnight);
  nextPseudoMidnight.setUTCDate(nextPseudoMidnight.getUTCDate() + 1);
  const start = getZonedDayStart(date, pseudoMidnight.getTime(), formatter);
  const end = getZonedDayStart(
    nextPseudoMidnight.toISOString().slice(0, 10),
    nextPseudoMidnight.getTime(),
    formatter
  );
  if (!start || !end || start >= end) return null;

  return { start, end };
}

export function getUtcDayRangeFromDisplayDate(value: string): UtcDayRange | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;

  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  const start = new Date(Date.UTC(year, month - 1, day));

  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  ) {
    return null;
  }

  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

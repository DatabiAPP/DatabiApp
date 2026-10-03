import { getServerTexts } from '../i18n/index.js';

export const UNKNOWN_CURRENCY = 'UNKNOWN_CURRENCY';

export function normalizeCurrency(value: unknown, lang?: string): string {
  const normalized = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (normalized === 'CRC' || normalized.includes('COLON') || normalized.includes('COSTA RICA')) {
    return 'CRC';
  }
  if (normalized === 'USD' || normalized.includes('DOLAR') || normalized.includes('US DOLLAR')) {
    return 'USD';
  }
  return getServerTexts(lang).REPORT_UNKNOWN_CURRENCY;
}

export function getCurrencyValue(row: Record<string, unknown>, currencyKey: string): string {
  return normalizeCurrency(row[currencyKey]);
}

export function hasCurrencyRows(rows: readonly Record<string, unknown>[]): boolean {
  return rows.some(row => Object.prototype.hasOwnProperty.call(row, 'currency'));
}

export function sumNumericValuesByCurrency(
  rows: readonly Record<string, unknown>[],
  numericKeys: readonly string[],
  currencyKey: string
): Record<string, Record<string, number>> {
  const valuesByCurrency: Record<string, Record<string, number>> = {};
  for (const row of rows) {
    const currency = String(row[currencyKey] ?? '');
    const currencyValues = (valuesByCurrency[currency] ??= {});
    for (const numericKey of numericKeys) {
      const value = Number(row[numericKey]);
      if (Number.isFinite(value)) {
        currencyValues[numericKey] = (currencyValues[numericKey] ?? 0) + value;
      }
    }
  }
  return valuesByCurrency;
}

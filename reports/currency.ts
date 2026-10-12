import { getServerTexts } from '../i18n/index.js';
import { currencyDefinitions, normalizeCurrencyCode } from '@ikxvxn/databi-sharedtypes';

export const UNKNOWN_CURRENCY = 'UNKNOWN_CURRENCY';

/** Reconoce una moneda con metadata compartida; localiza el valor desconocido, sin convertir importes. */
export function normalizeCurrency(value: unknown, lang?: string): string {
  return normalizeCurrencyCode(value) ?? getServerTexts(lang).REPORT_UNKNOWN_CURRENCY;
}

/** Lee y normaliza la moneda de una fila usando la clave indicada por el reporte. */
export function getCurrencyValue(row: Record<string, unknown>, currencyKey: string): string {
  return normalizeCurrency(row[currencyKey]);
}

/** Genera el mismo reconocimiento para MongoDB antes de agrupar; acepta un campo o expresion. */
export function buildCurrencyNormalizationExpression(
  input: string | Record<string, unknown>,
  lang?: string
) {
  const value = {
    $trim: { input: { $convert: { input, to: 'string', onError: '', onNull: '' } } },
  };
  return {
    $switch: {
      branches: currencyDefinitions.map(currency => ({
        case: { $regexMatch: { input: value, regex: currency.pattern, options: 'i' } },
        then: currency.code,
      })),
      default: getServerTexts(lang).REPORT_UNKNOWN_CURRENCY,
    },
  };
}

/** Detecta la dimension monetaria para impedir resumenes que mezclen monedas. */
export function hasCurrencyRows(rows: readonly Record<string, unknown>[]): boolean {
  return rows.some(row => Object.prototype.hasOwnProperty.call(row, 'currency'));
}

/** Suma solo valores numericos finitos, manteniendo un acumulador independiente por moneda. */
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

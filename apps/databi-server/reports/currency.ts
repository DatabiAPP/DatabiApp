import { getServerTexts } from '../i18n/index.js';
import { currencyDefinitions, normalizeCurrencyCode } from '@ikxvxn/databi-sharedtypes';
import type { CompanyAdvancedSettings } from '@ikxvxn/databi-sharedtypes';

export const UNKNOWN_CURRENCY = 'UNKNOWN_CURRENCY';
export const DEFAULT_SOURCE_HOME_CURRENCY = 'CRC';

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

export function buildCompanyCurrencyExpressions(
  input: string | Record<string, unknown>,
  settings: Pick<CompanyAdvancedSettings, 'multiCurrency' | 'currencies' | 'baseCurrency' | 'currencyLinks'>,
  lang?: string
) {
  const normalized = buildCurrencyNormalizationExpression(input, lang);
  const currency = settings.currencyLinks.length
    ? {
        $let: {
          vars: { normalized },
          in: {
            $switch: {
              branches: settings.currencyLinks.map(link => ({
                case: { $eq: ['$$normalized', link.from] },
                then: link.to,
              })),
              default: '$$normalized',
            },
          },
        },
      }
    : normalized;
  return {
    currency,
    allowed: {
      $in: [currency, settings.multiCurrency ? settings.currencies : [settings.baseCurrency]],
    },
  };
}

export function getCompanyCurrencyForSource(
  settings: CompanyAdvancedSettings | undefined,
  sourceId: string
) {
  if (!settings) return undefined;
  const sourceHomeCurrency = settings.sourceHomeCurrencies?.find(
    source => source.sourceId.toLowerCase() === sourceId.toLowerCase()
  )?.currency ?? DEFAULT_SOURCE_HOME_CURRENCY;
  return {
    settings,
    sourceHomeCurrency,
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

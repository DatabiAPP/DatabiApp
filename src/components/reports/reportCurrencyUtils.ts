import { currencyDefinitions, normalizeCurrencyCode } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';

/** Devuelve el codigo canonico o el texto localizado de moneda desconocida, sin conversiones. */
export function getCurrencyLabel(currency: unknown): string {
  return normalizeCurrencyCode(currency) ?? getLocaleTexts().common.unknownCurrency;
}

/** Usa el simbolo compartido; monedas desconocidas no reciben un simbolo inventado. */
export function getCurrencySymbol(currency: unknown): string {
  const code = normalizeCurrencyCode(currency);
  return currencyDefinitions.find(currency => currency.code === code)?.symbol ?? '';
}
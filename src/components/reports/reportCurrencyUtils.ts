import { normalizeCurrencyCode } from '@ikxvxn/databi-sharedtypes';
import { getLocaleTexts } from '@/i18n';

export { getCurrencySymbol } from '@ikxvxn/databi-sharedtypes';

/** Devuelve el codigo canonico o el texto localizado de moneda desconocida, sin conversiones. */
export function getCurrencyLabel(currency: unknown): string {
  return normalizeCurrencyCode(currency) ?? getLocaleTexts().common.unknownCurrency;
}

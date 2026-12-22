import { es } from './es';

const configuredLang = process.env.NEXT_PUBLIC_DEFAULT_LANG;
export const currentLang = 'es';

if (configuredLang && configuredLang !== currentLang) {
  console.warn('[i18n] NEXT_PUBLIC_DEFAULT_LANG no soportado; se usará es.');
}

export function getLocaleTexts() {
  return es;
}

import { es } from './es';
export const currentLang = process.env.NEXT_PUBLIC_DEFAULT_LANG || 'es';
const supportedLangs = { es: es };

export function getLocaleTexts() {
  const lang = supportedLangs[currentLang as keyof typeof supportedLangs];

  return lang;
}

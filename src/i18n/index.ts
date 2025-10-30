import { es } from './es';
import { navbarSchema } from '../config/navbarSchema';
import { mergeWithSchema } from './utils';

const currentLang = process.env.NEXT_PUBLIC_DEFAULT_LANG || 'es';
const supportedLangs = { es: es };

export function getLocaleTexts() {
  const lang = supportedLangs[currentLang as keyof typeof supportedLangs];

  return {
    ...lang,
    navbar: mergeWithSchema(navbarSchema, lang.navbar),
  };
}

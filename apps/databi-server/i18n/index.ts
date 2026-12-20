import { es } from './es.js';

// Idiomas soportados
const langs = { es } as const;
type SupportedLang = keyof typeof langs;

const DEFAULT_LANG: SupportedLang = 'es';

/**
 * Obtiene el catálogo de textos para un idioma.
 * Si el idioma no es soportado, devuelve el default (es).
 */
export function getServerTexts(lang?: string) {
  const key = (lang ?? DEFAULT_LANG) as SupportedLang;
  return langs[key] ?? langs[DEFAULT_LANG];
}

export type ServerTexts = typeof es;

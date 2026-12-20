/** Codigos y patrones de reconocimiento; no contienen tipos de cambio. */
export const currencyDefinitions = [
  { code: "CRC", symbol: "₡", pattern: "^CRC$|COL[OÓ]N|COSTA RICA" },
  { code: "USD", symbol: "$", pattern: "^USD$|D[OÓ]LAR|US DOLLAR" },
  { code: "EUR", symbol: "€", pattern: "^EUR$|\\bEUROS?\\b" },
] as const;

export type CurrencyCode = (typeof currencyDefinitions)[number]["code"];

export function getCurrencySymbol(value: unknown): string {
  const code = normalizeCurrencyCode(value);
  return currencyDefinitions.find((currency) => currency.code === code)?.symbol ?? "";
}

/** Reconoce un codigo o nombre de moneda; devuelve undefined para valores desconocidos. */
export function normalizeCurrencyCode(value: unknown): CurrencyCode | undefined {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  return currencyDefinitions.find((currency) => new RegExp(currency.pattern, "i").test(normalized))
    ?.code;
}

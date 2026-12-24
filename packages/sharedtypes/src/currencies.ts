/** Codigos y patrones de reconocimiento; no contienen tipos de cambio. */
export const currencyDefinitions = [
  { code: "CRC", symbol: "₡", pattern: "^CRC$|COL[OÓ]N|COSTA RICA" },
  { code: "USD", symbol: "$", pattern: "^USD$|D[OÓ]LAR|US DOLLAR" },
  { code: "EUR", symbol: "€", pattern: "^EUR$|\\bEUROS?\\b" },
] as const;

export type CurrencyCode = (typeof currencyDefinitions)[number]["code"];

export const AMOUNT_IN_BASE_CURRENCY_FIELD = "amountInBaseCurrency" as const;
export const BASE_CURRENCY_AMOUNT_ALIAS_ES = "Monto en Moneda Base" as const;
export function formatBaseCurrencyAmountLabel(baseCurrency?: CurrencyCode | string | null): string {
  const code = String(baseCurrency ?? "").trim().toUpperCase();
  return code ? `Monto ${code}` : BASE_CURRENCY_AMOUNT_ALIAS_ES;
}
export const quickBooksDesktopBaseCurrencySalesTables = [
  "Invoice",
  "InvoiceLineItem",
  "CreditMemo",
  "CreditMemoLineItem",
  "SalesReceipt",
  "SalesReceiptLineItem",
] as const;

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

import type {
  CompanyAdvancedSettings,
  CompanyAdvancedSettingsResponse,
  CompanyCurrencyCode,
  CurrencyCode,
} from "../dist";

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
const currencyCodesMatch: Equal<CompanyCurrencyCode, CurrencyCode> = true;
const expectedCurrencyCodes: Equal<CurrencyCode, "CRC" | "USD" | "EUR"> = true;
void [currencyCodesMatch, expectedCurrencyCodes];

const legacy: CompanyAdvancedSettings = {
  dataSource: "quickbooks_desktop",
  multiCurrency: true,
  currencies: ["CRC", "USD", "EUR"],
  baseCurrency: "CRC",
  currencyLinks: [{ from: "EUR", to: "USD" }],
  enabledItemTypes: ["inventory", "inventory_assembly", "non_inventory", "service", "other_charge", "group"],
};

const explicit: CompanyAdvancedSettings = {
  ...legacy,
  consolidatedCustomer: false,
  sourceHomeCurrencies: [{ sourceId: "connection-1", currency: "EUR" }],
};
const explicitTrue: CompanyAdvancedSettings = { ...explicit, consolidatedCustomer: true };
void explicitTrue;

const response: CompanyAdvancedSettingsResponse = {
  settings: legacy,
  revision: 1,
  sources: [{ id: "connection-1", name: "Connection", effectiveHomeCurrency: "CRC" }],
};
const effectiveCurrency: CurrencyCode | undefined = response.sources[0].effectiveHomeCurrency;
void effectiveCurrency;

// @ts-expect-error Unsupported currency
const invalidCurrency: CompanyCurrencyCode = "GBP";
// @ts-expect-error Unsupported item type
const invalidItem: CompanyAdvancedSettings = { ...legacy, enabledItemTypes: ["unknown"] };
// @ts-expect-error Unsupported data source
const invalidSource: CompanyAdvancedSettings = { ...legacy, dataSource: "quickbooks_online" };
// @ts-expect-error Currency links have a direction
const incompleteLink: CompanyAdvancedSettings = { ...legacy, currencyLinks: [{ from: "CRC" }] };
// @ts-expect-error A manual home currency declaration identifies its connection
const missingSourceId: CompanyAdvancedSettings = { ...legacy, sourceHomeCurrencies: [{ currency: "EUR" }] };
// @ts-expect-error Manual home currencies use supported codes
const invalidHomeCurrency: CompanyAdvancedSettings = { ...legacy, sourceHomeCurrencies: [{ sourceId: "1", currency: "GBP" }] };
// @ts-expect-error Explicit consolidation must be boolean
const invalidConsolidation: CompanyAdvancedSettings = { ...legacy, consolidatedCustomer: "false" };
// @ts-expect-error The base currency is required
const missingBase: CompanyAdvancedSettings = { dataSource: "quickbooks_desktop", multiCurrency: true, currencies: [], currencyLinks: [], enabledItemTypes: [] };
void [invalidCurrency, invalidItem, invalidSource, incompleteLink, missingSourceId, invalidHomeCurrency, invalidConsolidation, missingBase];

import type { IGeoRef } from './geographic';
import type { CurrencyCode } from './currencies';
import type { ItemType } from './defaultTablesByExternalDb';

export type CompanyCurrencyCode = CurrencyCode;

export interface CompanyAdvancedSettings {
  dataSource: 'quickbooks_desktop';
  multiCurrency: boolean;
  currencies: CurrencyCode[];
  baseCurrency: CurrencyCode;
  currencyLinks: Array<{ from: CurrencyCode; to: CurrencyCode }>;
  consolidatedCustomer?: boolean;
  enabledItemTypes: ItemType[];
  sourceHomeCurrencies?: Array<{ sourceId: string; currency: CurrencyCode }>;
}

export interface CompanyAdvancedSettingsResponse {
  settings: CompanyAdvancedSettings;
  sources: Array<{ id: string; name: string; homeCurrency?: CurrencyCode; effectiveHomeCurrency?: CurrencyCode }>;
  revision: number;
}

export type CompanyAdvancedSettingsUpdateInput = CompanyAdvancedSettings & {
  consolidatedCustomer: boolean;
  revision: number;
  confirmMismatches?: boolean;
};

export enum CompanyTypeEnum {
  fisica = 0,
  juridica = 1,
}

export type CompanyType = keyof typeof CompanyTypeEnum;

export interface CompanySummary {
  id: string;
  name: string;
}

export interface CompanyBusinessProfileInput {
  name: string;
  companyType: CompanyType;
  phone: string;
  idNumber: string;
  economicActivity: string;
  geo: IGeoRef;
}

export interface CompanyProfileInput {
  name: string;
  business: CompanyBusinessProfileInput;
}

export interface CompanyProfileResponse extends CompanySummary {
  businesses: Array<{
    _id: string;
    name: string;
    companyType?: CompanyType | CompanyTypeEnum | null;
    phone?: string | null;
    idNumber?: string | null;
    economicActivity?: string | null;
    geo?: { [Key in keyof IGeoRef]?: IGeoRef[Key] | null } | null;
  }>;
}

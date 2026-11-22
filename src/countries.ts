export interface Country {
  code: string;
  name: string;
  active: boolean;
  sortOrder: number;
}

export const COSTA_RICA_COUNTRY_CODE = 'CR';
export const CUSTOMER_COUNTRY_PARAM = 'country';
export const CUSTOMER_LOCATION_PARAM = 'location';
export const CUSTOMER_TABLE_NAME = 'Customer';
export const CUSTOMER_TYPE_PARAM = 'clientType';
export const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';
export const NATIONAL_CLIENT_TYPE = 'Nacional';
export const EXPORT_CLIENT_TYPE = 'Exportación';
export const CUSTOMER_TYPE_CATEGORIES = [NATIONAL_CLIENT_TYPE, EXPORT_CLIENT_TYPE] as const;

export function getSuggestedClientType(country: unknown): string | undefined {
  if (typeof country !== 'string' || country.trim() === '') return undefined;
  return country === COSTA_RICA_COUNTRY_CODE ? NATIONAL_CLIENT_TYPE : EXPORT_CLIENT_TYPE;
}

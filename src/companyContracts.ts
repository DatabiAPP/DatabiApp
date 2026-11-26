import type { IGeoRef } from './geographic';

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

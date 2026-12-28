import type {
  CompanyProfileInput,
  CompanyProfileResponse,
  CompanySummary,
  CompanyAdvancedSettingsResponse,
  CompanyAdvancedSettingsUpdateInput,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import { COMPANY_BUSINESSES_PATH, COMPANY_PATH, COMPANIES_BY_IDS_PATH } from '@/config/api';

export interface CompanyRequiredParameterConfig {
  companyId: string;
  provider: 'quickbooks_desktop';
  tableName: string;
  parameterNames: string[];
  unsupportedParameterNames: string[];
  updatedAt: string | null;
  updatedBy: string | null;
}

export type { CompanyAdvancedSettingsResponse } from '@ikxvxn/databi-sharedtypes';

export function getCompanyAdvancedSettings(companyId: string, signal?: AbortSignal) {
  return apiFetch<CompanyAdvancedSettingsResponse>(`${COMPANY_PATH}/${companyId}/advanced-settings`, { signal });
}

export function saveCompanyAdvancedSettings(
  companyId: string,
  settings: CompanyAdvancedSettingsUpdateInput,
  signal?: AbortSignal
) {
  return apiFetch<CompanyAdvancedSettingsResponse>(`${COMPANY_PATH}/${companyId}/advanced-settings`, {
    method: 'PUT',
    body: JSON.stringify(settings),
    signal,
  });
}

export function getCompanyById(companyId: string, signal?: AbortSignal) {
  return apiFetch<CompanyProfileResponse>(`${COMPANY_PATH}/${companyId}`, { signal });
}

export function getCompanyRequiredParameters(
  companyId: string,
  signal?: AbortSignal
): Promise<CompanyRequiredParameterConfig[]> {
  return apiFetch(`${COMPANY_PATH}/${companyId}/required-parameters`, { signal });
}

export function saveCompanyRequiredParameters(
  companyId: string,
  tableName: string,
  parameterNames: string[]
): Promise<CompanyRequiredParameterConfig> {
  return apiFetch(
    `${COMPANY_PATH}/${companyId}/required-parameters/${encodeURIComponent(tableName)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ parameterNames }),
    }
  );
}

export function updateCompanyProfile(companyId: string, payload: CompanyProfileInput) {
  return apiFetch<CompanyProfileResponse>(`${COMPANY_PATH}/${companyId}/profile`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function getBusinesses(companyId: string): Promise<CompanyProfileResponse['businesses']> {
  return apiFetch(COMPANY_BUSINESSES_PATH(companyId));
}

export async function addBusiness(
  companyId: string,
  name: string
): Promise<CompanyProfileResponse> {
  return apiFetch<CompanyProfileResponse>(COMPANY_BUSINESSES_PATH(companyId), {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function getCompanies(
  companyIds: string[],
  signal?: AbortSignal
): Promise<CompanySummary[]> {
  return apiFetch<CompanySummary[]>(COMPANIES_BY_IDS_PATH, {
    method: 'POST',
    body: JSON.stringify({ ids: companyIds }),
    signal,
  });
}

export async function addCompany(
  payload: CompanyProfileInput & { activeCompanyId?: string }
): Promise<CompanySummary> {
  return apiFetch<CompanySummary>(COMPANY_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

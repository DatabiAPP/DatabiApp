import type {
  CompanyProfileInput,
  CompanyProfileResponse,
  CompanySummary,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import { COMPANY_BUSINESSES_PATH, COMPANY_PATH, COMPANIES_BY_IDS_PATH } from '@/config/api';

export function getCompanyById(companyId: string, signal?: AbortSignal) {
  return apiFetch<CompanyProfileResponse>(`${COMPANY_PATH}/${companyId}`, { signal });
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

export async function addCompany(payload: CompanyProfileInput): Promise<CompanySummary> {
  return apiFetch<CompanySummary>(COMPANY_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

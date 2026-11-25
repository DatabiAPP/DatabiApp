import type {
  CompanyProfileInput,
  CompanySummary,
  IBusiness,
  ICompany,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import { COMPANY_BUSINESSES_PATH, COMPANY_PATH, COMPANIES_BY_IDS_PATH } from '@/config/api';

export function getCompanyById(companyId: string, signal?: AbortSignal) {
  return apiFetch<ICompany>(`${COMPANY_PATH}/${companyId}`, { signal });
}

export function updateCompanyProfile(companyId: string, payload: CompanyProfileInput) {
  return apiFetch<ICompany>(`${COMPANY_PATH}/${companyId}/profile`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function getBusinesses(companyId: string): Promise<IBusiness[]> {
  return apiFetch<IBusiness[]>(COMPANY_BUSINESSES_PATH(companyId));
}

export async function addBusiness(
  companyId: string,
  name: string
): Promise<IBusiness[]> {
  return apiFetch<IBusiness[]>(COMPANY_BUSINESSES_PATH(companyId), {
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

export async function addCompany(payload: CompanyProfileInput): Promise<ICompany> {
  return apiFetch<ICompany>(COMPANY_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

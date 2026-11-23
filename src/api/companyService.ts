import type { IBusiness, ICompany } from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import { COMPANY_BUSINESSES_PATH, COMPANY_PATH, COMPANIES_BY_IDS_PATH } from '@/config/api';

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
): Promise<ICompany[]> {
  return apiFetch<ICompany[]>(COMPANIES_BY_IDS_PATH, {
    method: 'POST',
    body: JSON.stringify({ ids: companyIds }),
    signal,
  });
}

export async function addCompany(name: string): Promise<ICompany> {
  return apiFetch<ICompany>(COMPANY_PATH, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

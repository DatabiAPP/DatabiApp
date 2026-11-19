import type { Country } from '@ikxvxn/databi-sharedtypes';
import { COUNTRIES_PATH } from '@/config/api';
import { apiFetch } from './apiClient';

export async function getCountries(): Promise<Country[]> {
  const { data } = await apiFetch<{ data: Country[] }>(COUNTRIES_PATH);
  return data;
}

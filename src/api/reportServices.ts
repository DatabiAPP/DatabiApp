import { apiFetch } from './apiClient';

// Placeholder del servicio
export async function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}

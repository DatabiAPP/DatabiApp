import { apiFetch } from './apiClient';
import type {
  InvoiceReportQuery,
  InvoiceReportResponse,
} from '@ikxvxn/databi-sharedtypes';

export type { InvoiceReportQuery, InvoiceReportResponse } from '@ikxvxn/databi-sharedtypes';

export function fetchInvoiceReport(
  query: InvoiceReportQuery
): Promise<InvoiceReportResponse> {
  const params = new URLSearchParams({
    startDate: query.startDate,
    endDate: query.endDate,
  });

  return apiFetch<InvoiceReportResponse>(`/reports/invoices?${params.toString()}`);
}

export function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}

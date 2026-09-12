import { apiFetch } from './apiClient';
import type {
  ClientReportsResponse,
  InvoiceReportRequest,
  InvoiceReportResponse,
  ReportDefinition,
} from '@ikxvxn/databi-sharedtypes';

export type {
  ClientReportsResponse,
  InvoiceReportRequest,
  InvoiceReportResponse,
  ReportDefinition,
} from '@ikxvxn/databi-sharedtypes';

export function fetchReports(externalDbId: string): Promise<ClientReportsResponse> {
  const params = new URLSearchParams({ externalDbId });
  return apiFetch<ClientReportsResponse>(`/reports?${params.toString()}`);
}

export function runInvoiceReport(
  report: ReportDefinition,
  request: InvoiceReportRequest
): Promise<InvoiceReportResponse> {
  return apiFetch<InvoiceReportResponse>(report.endpoint, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}

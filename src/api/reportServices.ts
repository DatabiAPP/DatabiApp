import { apiFetch } from './apiClient';
import type {
  ClientReportsResponse,
  InvoiceReportResponse,
  ReportDefinition,
} from '@ikxvxn/databi-sharedtypes';

export interface ReportColumnDefinition {
  key: string;
  label: string;
  type?: string;
}
export interface ReportParameterDefinition {
  key: string;
  name: string;
  type: string;
  tableName: string;
}

export interface ReportExecutionResponse {
  data: Record<string, unknown>[];
  [key: string]: unknown;
}

export type ClientReportDefinition = ReportDefinition & {
  parameterTables?: string[];
  parameters?: ReportParameterDefinition[];
  columns?: ReportColumnDefinition[];
};

export interface ReportRequest {
  externalDbId: string;
  filters: Record<string, unknown>;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
}

export type {
  ClientReportsResponse,
  InvoiceReportResponse,
  ReportDefinition,
} from '@ikxvxn/databi-sharedtypes';

export function fetchReports(
  externalDbId: string
): Promise<ClientReportsResponse & { reports: ClientReportDefinition[] }> {
  const params = new URLSearchParams({ externalDbId });
  return apiFetch<ClientReportsResponse>(`/reports?${params.toString()}`);
}

export function runInvoiceReport(
  report: ReportDefinition,
  request: ReportRequest
): Promise<ReportExecutionResponse> {
  return apiFetch<ReportExecutionResponse>(report.endpoint, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}

import { apiFetch } from './apiClient';
import type {
  ClientReportsResponse as SharedClientReportsResponse,
  ReportColumnDefinition as SharedReportColumnDefinition,
  ReportDefinition as SharedReportDefinition,
  ReportParameterDefinition as SharedReportParameterDefinition,
} from '@ikxvxn/databi-sharedtypes';

export interface ReportColumnDefinition extends SharedReportColumnDefinition {
  pivotable?: boolean;
}

export interface ReportParameterDefinition extends SharedReportParameterDefinition {
  pivotable?: boolean;
}

export type ReportDefinition = Omit<SharedReportDefinition, 'columns' | 'parameters'> & {
  columns?: ReportColumnDefinition[];
  parameters?: ReportParameterDefinition[];
};

export type ClientReportsResponse = Omit<SharedClientReportsResponse, 'reports'> & {
  reports: ReportDefinition[];
};

export interface ReportExecutionResponse {
  data: Record<string, unknown>[];
  summary?: ReportSummary;
  pagination?: ReportPagination;
  comparison?: ReportComparisonResponse;
  comparisons?: Array<{ year: number; result: ReportComparisonResponse }>;
  comparisonOptions?: { currentYear: number; availableYears: number[] };
  [key: string]: unknown;
}

export interface ReportComparisonPeriod {
  key: string;
  startDate: string;
  endDate: string;
}

export interface ReportComparisonResponse {
  periods: {
    current: ReportComparisonPeriod;
    previous: ReportComparisonPeriod;
  };
  data: Record<string, unknown>[];
}

export interface ReportSummary {
  label: string;
  values: Record<string, number>;
  valuesByCurrency?: Record<string, Record<string, number>>;
}

export interface ReportPagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export type ClientReportDefinition = ReportDefinition;

export interface ReportRequest {
  externalDbId: string;
  filters: Record<string, unknown>;
  currency?: string;
  comparison?: {
    enabled: boolean;
    offsetYears?: number;
    years?: number[];
  };
  groupBy?: string;
  filterBy?: Record<string, unknown>;
  search?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export type {
  InvoiceReportResponse,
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

export function exportInvoiceReport(
  report: ReportDefinition,
  request: ReportRequest
): Promise<ReportExecutionResponse> {
  const endpoint = report.endpoint.replace(/\/run$/, '/export');
  return apiFetch<ReportExecutionResponse>(endpoint, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}

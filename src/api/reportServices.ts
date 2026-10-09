import { apiFetch, apiFetchBlob } from './apiClient';
import type {
  ClientReportsResponse as SharedClientReportsResponse,
  ReportColumnDefinition as SharedReportColumnDefinition,
  ReportDefinition as SharedReportDefinition,
  ReportParameterDefinition as SharedReportParameterDefinition,
} from '@ikxvxn/databi-sharedtypes';

export interface CreateReportTemplatePayload {
  name: string;
  module: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
}

export interface ReportTemplate {
  id: string;
  companyId: string;
  name: string;
  module: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
  createdAt: string;
  updatedAt: string;
}

export type ReportSnapshotFormat = 'xlsx' | 'pdf';
export type ReportSnapshotStatus = 'pending' | 'completed' | 'failed';
export interface ReportSnapshotExportSection {
  title: string;
  columns: Array<{ key: string; label: string; format?: 'currency' | 'number' | 'percent' }>;
  rows: Record<string, unknown>[];
  kind?: 'table' | 'comparison';
}

export interface ReportSnapshot {
  id: string;
  templateId?: string;
  companyId: string;
  requestedBy: string;
  reportKey: string;
  externalDbId: string;
  reportName: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
  format: ReportSnapshotFormat;
  status: ReportSnapshotStatus;
  fileName?: string;
  fileSize?: number;
  generatedAt?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

type ReportSnapshotApiResponse = Omit<ReportSnapshot, 'id'> & {
  id?: string;
  _id?: string;
};

function normalizeReportSnapshot(snapshot: ReportSnapshotApiResponse): ReportSnapshot {
  const id = snapshot.id ?? snapshot._id;
  if (!id) {
    throw new Error('La respuesta del archivo no contiene un identificador válido.');
  }
  return { ...snapshot, id };
}

export interface CreateReportSnapshotPayload {
  format: ReportSnapshotFormat;
  templateId?: string;
  reportKey?: string;
  externalDbId?: string;
  reportName?: string;
  filters?: Record<string, unknown>;
  visibleColumns?: string[];
  rows?: Record<string, unknown>[];
  columns?: Array<{ key: string; label: string; format?: 'currency' | 'number' | 'percent' }>;
  sections?: ReportSnapshotExportSection[];
}

type ReportTemplateApiResponse = Omit<ReportTemplate, 'id'> & {
  id?: string;
  _id?: string;
};

function normalizeReportTemplate(template: ReportTemplateApiResponse): ReportTemplate {
  const id = template.id ?? template._id;
  if (!id) {
    throw new Error('La respuesta de la plantilla no contiene un identificador válido.');
  }
  return { ...template, id };
}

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

export function createReportTemplate(
  payload: CreateReportTemplatePayload
): Promise<ReportTemplate> {
  return apiFetch<ReportTemplateApiResponse>('/report-templates', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(normalizeReportTemplate);
}

export async function fetchReportTemplates(): Promise<ReportTemplate[]> {
  const templates = await apiFetch<ReportTemplateApiResponse[]>('/report-templates');
  return templates.map(normalizeReportTemplate);
}

export function updateReportTemplate(
  id: string,
  payload: CreateReportTemplatePayload
): Promise<ReportTemplate> {
  return apiFetch<ReportTemplateApiResponse>(`/report-templates/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  }).then(normalizeReportTemplate);
}

export function deleteReportTemplate(id: string): Promise<void> {
  return apiFetch<void>(`/report-templates/${id}`, { method: 'DELETE' });
}

export function createReportSnapshot(payload: CreateReportSnapshotPayload): Promise<ReportSnapshot> {
  const endpoint = payload.templateId
    ? `/report-templates/${payload.templateId}/snapshots`
    : '/report-templates/snapshots';
  return apiFetch<ReportSnapshot>(endpoint, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchReportSnapshots(): Promise<ReportSnapshot[]> {
  return apiFetch<ReportSnapshotApiResponse[]>('/report-templates/snapshots').then((snapshots) =>
    snapshots.map(normalizeReportSnapshot)
  );
}

export function deleteReportSnapshot(id: string): Promise<void> {
  return apiFetch<void>(`/report-templates/snapshots/${id}`, { method: 'DELETE' });
}

export function downloadReportSnapshot(id: string): Promise<Blob> {
  return apiFetchBlob(`/report-templates/snapshots/${id}/download`);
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

export async function printReport(
  report: ReportDefinition,
  request: ReportRequest,
  visibleColumns?: string[],
  sections?: ReportSnapshotExportSection[]
): Promise<void> {
  const endpoint = report.endpoint.replace(/\/run$/, '/export-file');
  const blob = await apiFetchBlob(endpoint, {
    method: 'POST',
    body: JSON.stringify({ ...request, format: 'print', visibleColumns, sections }),
  });
  const url = URL.createObjectURL(blob);
  const printWindow = window.open(url, '_blank', 'width=1200,height=800');
  if (!printWindow) {
    URL.revokeObjectURL(url);
    throw new Error('No se pudo abrir la ventana de impresión.');
  }
  // El HTML de impresión ya no trae un <script> inline (el CSP lo bloquearía en un
  // blob: heredado), así que el cliente dispara la impresión cuando la ventana carga.
  // Se hace por polling (misma origin) para no depender de que un listener sobreviva
  // a la navegación desde el about:blank inicial.
  const startedAt = Date.now();
  const timer = window.setInterval(() => {
    const timedOut = Date.now() - startedAt > 15_000;
    if (printWindow.closed || timedOut) {
      window.clearInterval(timer);
      return;
    }
    const loaded =
      printWindow.location.href.startsWith('blob:') && printWindow.document.readyState === 'complete';
    if (loaded) {
      window.clearInterval(timer);
      printWindow.focus();
      printWindow.print();
    }
  }, 100);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}

import { apiFetch, apiFetchBlob } from './apiClient';
import { downloadBlobAsFile } from '@/lib/downloadFile';
import { getLocaleTexts } from '@/i18n';
import type {
  ClientReportsResponse,
  ReportDefinition,
  ReportColumnDefinition as SharedReportColumnDefinition,
  ReportExecutionResponse,
  ReportRequest,
  CreateReportTemplatePayload as SharedCreateReportTemplatePayload,
  ReportTemplate as SharedReportTemplate,
  ReportSnapshot,
  CreateReportSnapshotPayload,
  ReportSnapshotExportSection,
  BulkReportSnapshotPayload,
  ReportSnapshotBulkResult,
} from '@ikxvxn/databi-sharedtypes';

export type {
  ClientReportsResponse,
  ReportParameterDefinition,
  ReportDefinition,
  ReportExecutionResponse,
  ReportComparisonPeriod,
  ReportComparisonResponse,
  ReportSummary,
  ReportPagination,
  ReportRequest,
  ReportSnapshot,
  ReportSnapshotFormat,
  ReportSnapshotStatus,
  ReportSnapshotExportSection,
  CreateReportSnapshotPayload,
} from '@ikxvxn/databi-sharedtypes';

export type CreateReportTemplatePayload = Omit<SharedCreateReportTemplatePayload, 'visibleColumns'>;
export type ReportTemplate = Omit<SharedReportTemplate, 'visibleColumns'>;
export type ReportColumnDefinition = SharedReportColumnDefinition & {
  description?: string;
};

type ReportSnapshotApiResponse = Omit<ReportSnapshot, 'id'> & {
  id?: string;
  _id?: string;
};

/** Adapta _id al contrato publico; rechaza respuestas sin identificador. */
function normalizeReportSnapshot(snapshot: ReportSnapshotApiResponse): ReportSnapshot {
  const id = snapshot.id ?? snapshot._id;
  if (!id) {
    throw new Error(getLocaleTexts().common.errors.reportSnapshotIdMissing);
  }
  return { ...snapshot, id };
}

type ReportTemplateApiResponse = Omit<ReportTemplate, 'id'> & {
  id?: string;
  _id?: string;
};

/** Normaliza el identificador de una plantilla sin duplicar su contrato compartido. */
function normalizeReportTemplate(template: ReportTemplateApiResponse): ReportTemplate {
  const id = template.id ?? template._id;
  if (!id) {
    throw new Error(getLocaleTexts().common.errors.reportTemplateIdMissing);
  }
  return { ...template, id };
}

export type ClientReportDefinition = Omit<ReportDefinition, 'columns'> & {
  columns?: ReportColumnDefinition[];
};

/** Guarda una configuracion validada por el servidor y normaliza su identificador. */
export function createReportTemplate(
  payload: CreateReportTemplatePayload
): Promise<ReportTemplate> {
  return apiFetch<ReportTemplateApiResponse>('/report-templates', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(normalizeReportTemplate);
}

/** Lista configuraciones autorizadas de la empresa activa. */
export async function fetchReportTemplates(
  companyId: string,
  signal?: AbortSignal
): Promise<ReportTemplate[]> {
  const query = new URLSearchParams({ companyId });
  const templates = await apiFetch<ReportTemplateApiResponse[]>(
    `/report-templates?${query.toString()}`,
    { signal }
  );
  return templates.map(normalizeReportTemplate);
}

/** Reemplaza la configuracion de una plantilla existente y normaliza la respuesta. */
export function updateReportTemplate(
  id: string,
  payload: CreateReportTemplatePayload
): Promise<ReportTemplate> {
  return apiFetch<ReportTemplateApiResponse>(`/report-templates/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  }).then(normalizeReportTemplate);
}

/** Elimina una plantilla por identificador; la autorizacion corresponde al servidor. */
export function deleteReportTemplate(id: string): Promise<void> {
  return apiFetch<void>(`/report-templates/${id}`, { method: 'DELETE' });
}

/** Solicita generar un archivo desde una plantilla o configuracion independiente. */
export function createReportSnapshot(
  payload: CreateReportSnapshotPayload & { numberFormat?: ReportNumberFormat; amountScale?: ReportAmountScale }
): Promise<ReportSnapshot> {
  const endpoint = payload.templateId
    ? `/report-templates/${payload.templateId}/snapshots`
    : '/report-templates/snapshots';
  return apiFetch<ReportSnapshotApiResponse>(endpoint, {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(normalizeReportSnapshot);
}

/** Lista archivos y normaliza sus identificadores para seleccion y descarga. */
export function fetchReportSnapshots(
  companyId: string,
  signal?: AbortSignal
): Promise<ReportSnapshot[]> {
  const query = new URLSearchParams({ companyId });
  return apiFetch<ReportSnapshotApiResponse[]>(
    `/report-templates/snapshots?${query.toString()}`,
    { signal }
  ).then(
    (snapshots) => snapshots.map(normalizeReportSnapshot)
  );
}

/** Elimina un archivo generado por identificador. */
export function deleteReportSnapshot(id: string): Promise<void> {
  return apiFetch<void>(`/report-templates/snapshots/${id}`, { method: 'DELETE' });
}

export function downloadReportSnapshots(snapshotIds: string[]): Promise<Blob> {
  const payload: BulkReportSnapshotPayload = { snapshotIds };
  return apiFetchBlob('/report-templates/snapshots/bulk-download', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteReportSnapshots(snapshotIds: string[]): Promise<ReportSnapshotBulkResult> {
  const payload: BulkReportSnapshotPayload = { snapshotIds };
  return apiFetch<ReportSnapshotBulkResult>('/report-templates/snapshots/bulk-delete', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function emailReportSnapshots(snapshotIds: string[]): Promise<ReportSnapshotBulkResult> {
  const payload: BulkReportSnapshotPayload = { snapshotIds };
  return apiFetch<ReportSnapshotBulkResult>('/report-templates/snapshots/bulk-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Descarga el binario del archivo; no transforma su contenido. */
export function downloadReportSnapshot(
  id: string,
  signal?: AbortSignal,
  purpose: 'preview' | 'download' = 'download'
): Promise<Blob> {
  const query = new URLSearchParams({ purpose });
  return apiFetchBlob(`/report-templates/snapshots/${id}/download?${query.toString()}`, { signal });
}

export type { InvoiceReportResponse } from '@ikxvxn/databi-sharedtypes';

/** Consulta el catalogo de una fuente; signal permite cancelar selecciones obsoletas. */
export function fetchReports(
  externalDbId: string,
  signal?: AbortSignal
): Promise<ClientReportsResponse & { reports: ClientReportDefinition[] }> {
  const params = new URLSearchParams({ externalDbId });
  return apiFetch<ClientReportsResponse>(`/reports?${params.toString()}`, { signal });
}

/** Consulta solo disponibilidad historica; no descarga filas ni ejecuta el periodo actual. */
export function fetchReportComparisonYears(
  report: ReportDefinition,
  request: ReportRequest,
  signal?: AbortSignal
): Promise<NonNullable<ReportExecutionResponse['comparisonOptions']>> {
  return apiFetch<NonNullable<ReportExecutionResponse['comparisonOptions']>>(
    report.endpoint.replace(/\/run$/, '/comparison-years'),
    { method: 'POST', signal, body: JSON.stringify(request) }
  );
}

/** Ejecuta el endpoint declarado en el catalogo con el contrato compartido. */
export function runInvoiceReport(
  report: ReportDefinition,
  request: ReportRequest,
  signal?: AbortSignal
): Promise<ReportExecutionResponse> {
  return apiFetch<ReportExecutionResponse>(report.endpoint, {
    method: 'POST',
    signal,
    body: JSON.stringify(request),
  });
}

/** Solicita todas las filas para exportacion o calculo local, conservando cancelacion. */
export function exportInvoiceReport(
  report: ReportDefinition,
  request: ReportRequest,
  signal?: AbortSignal
): Promise<ReportExecutionResponse> {
  const endpoint = report.endpoint.replace(/\/run$/, '/export');
  return apiFetch<ReportExecutionResponse>(endpoint, {
    method: 'POST',
    signal,
    body: JSON.stringify(request),
  });
}

/** Descarga desde el servidor un reporte en Excel, PDF o CSV, validando report:export. */
export async function downloadReportFile(
  report: ReportDefinition,
  request: ReportRequest,
  format: 'csv' | 'xlsx' | 'pdf',
  visibleColumns?: string[],
  sections?: ReportSnapshotExportSection[],
  numberFormat?: ReportNumberFormat,
  amountScale?: ReportAmountScale,
  fileName?: string
): Promise<void> {
  const endpoint = report.endpoint.replace(/\/run$/, '/export-file');
  const blob = await apiFetchBlob(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      ...request,
      format,
      visibleColumns,
      sections,
      numberFormat,
      amountScale,
    }),
  });
  downloadBlobAsFile(blob, fileName ?? `${report.name}.${format}`);
}

/** Abre el HTML de impresion y espera su carga; libera el Blob y limita el sondeo. */
export async function printReport(
  report: ReportDefinition,
  request: ReportRequest,
  visibleColumns?: string[],
  sections?: ReportSnapshotExportSection[],
  numberFormat?: ReportNumberFormat,
  amountScale?: ReportAmountScale
): Promise<void> {
  const endpoint = report.endpoint.replace(/\/run$/, '/export-file');
  const blob = await apiFetchBlob(endpoint, {
    method: 'POST',
    body: JSON.stringify({ ...request, format: 'print', visibleColumns, sections, numberFormat, amountScale }),
  });
  const url = URL.createObjectURL(blob);
  const printWindow = window.open(url, '_blank', 'width=1200,height=800');
  if (!printWindow) {
    URL.revokeObjectURL(url);
    throw new Error(getLocaleTexts().common.errors.reportPrintWindowFailed);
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
      printWindow.location.href.startsWith('blob:') &&
      printWindow.document.readyState === 'complete';
    if (loaded) {
      window.clearInterval(timer);
      printWindow.focus();
      printWindow.print();
    }
  }, 100);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Consulta el endpoint heredado de items; se conserva para consumidores existentes. */
export function fetchInvoices(dbId: string) {
  return apiFetch(`items/${dbId}`, {
    method: 'GET',
  });
}
import type { ReportAmountScale, ReportNumberFormat } from '@/components/reports/reportNumberFormat';

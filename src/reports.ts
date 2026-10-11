export const CLIENT_REPORT_SOURCE_TABLE = "ItemInventory";

export interface ReportColumnDefinition {
  key: string;
  label: string;
  type?: string;
  pivotable?: boolean;
}

/** Public report date format. Runtime validation must also verify calendar dates and ordering. */
export const REPORT_DATE_FORMAT = "DD-MM-YYYY";
/** Matches the public report date shape; it does not validate whether a date exists. */
export const REPORT_DATE_REGEX = /^\d{2}-\d{2}-\d{4}$/;

export interface ReportFilterDefinition {
  key: string;
  type: "date" | "text" | "number" | "boolean";
  required: boolean;
}

export interface ReportParameterDefinition {
  key: string;
  name: string;
  type: string;
  tableName: string;
  pivotable?: boolean;
}

export interface ReportDefinition {
  key: string;
  name: string;
  endpoint: string;
  requiredSourceTable?: string;
  requiredSourceTables?: string[];
  filters: ReportFilterDefinition[];
  parameterTables?: string[];
  parameters?: ReportParameterDefinition[];
  columns?: ReportColumnDefinition[];
}

export interface ClientReportsResponse {
  reports: ReportDefinition[];
}

/** Report dates must always use DD-MM-YYYY, for example 12-03-2026. */
export interface ReportFilters {
  startDate: string;
  endDate: string;
}

/** @deprecated Use ReportFilters instead. */
export type InvoiceReportQuery = ReportFilters;

export interface InvoiceReportRequest {
  externalDbId: string;
  filters: ReportFilters;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
}

export interface InvoiceReportRow {
  customerName: string;
  group?: string;
  subtotal: number;
  iva: number;
  total: number;
}

export interface InvoiceReportResponse {
  report: "invoices";
  data: InvoiceReportRow[];
  filters: ReportFilters;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
}

export type ReportErrorCode =
  | "REPORT_INVALID_REQUEST"
  | "REPORT_UNAUTHORIZED"
  | "REPORT_FORBIDDEN"
  | "REPORT_NOT_FOUND"
  | "REPORT_EXECUTION_ERROR";

export interface ReportErrorResponse {
  error: string;
  code: ReportErrorCode;
}

export type ReportTemplateSnapshotFormat = 'csv' | 'xlsx' | 'pdf';
export type ReportSnapshotStatus = 'pending' | 'completed' | 'failed';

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

export interface ReportSnapshot {
  id: string;
  companyId: string;
  templateId: string;
  format: ReportTemplateSnapshotFormat;
  status: ReportSnapshotStatus;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  generatedAt?: string;
  errorMessage?: string;
  createdAt: string;
}

export interface CreateReportTemplatePayload {
  name: string;
  module: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
}

export type UpdateReportTemplatePayload = CreateReportTemplatePayload;

export interface GenerateReportSnapshotPayload {
  templateId: string;
  format: ReportTemplateSnapshotFormat;
}

export const CLIENT_REPORT_SOURCE_TABLE = "ItemInventory";

/** Indica si un tipo puede usarse como dimension de agrupacion, no como medida. */
export function isPivotableParameterType(type: string): boolean {
  return ![
    "number",
    "numeric",
    "numeric_continuous",
    "numeric_discrete",
    "decimal",
    "integer",
    "boolean",
    "date",
  ].includes(type.toLowerCase());
}

/** Reconoce medidas numericas, incluidos los tipos numeric_discrete y numeric_continuous. */
export function isNumericParameterType(type: string): boolean {
  const normalized = type.toLowerCase();
  return normalized.includes("numeric") || ["number", "decimal", "integer"].includes(normalized);
}

/** Etiquetas localizadas de un reporte; las claves conservan los identificadores canonicos. */
export interface ReportAliasDefinition {
  name?: string;
  columns?: Record<string, string>;
  formulaOperands?: Record<string, string>;
  aggregateColumns?: string[];
  parameters?: Record<string, string>;
}

export interface ReportColumnDefinition {
  key: string;
  label: string;
  type?: string;
  logicalExpression?: string;
  dependsOn?: string[];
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

/** Claves estables de columnas; las etiquetas visibles pertenecen a los locales. */
export const reportColumnKeys = {
  date: "date",
  number: "number",
  customer: "customer",
  customerName: "customerName",
  subtotal: "subtotal",
  tax: "iva",
  total: "total",
  currency: "currency",
  netSales: "netSales",
} as const;

export const billingReportKeys = {
  invoices: "invoices",
  billing: "total-billing",
  sales: "sales",
} as const;

export type DatedReportFilters = ReportFilters & Record<string, unknown>;

export interface SalesReportRow {
  date: Date;
  invoiceBilling: number;
  salesReceiptBilling: number;
  creditMemoBilling: number;
  netSales: number;
  currency: string;
}

export interface TotalBillingReportRow {
  date: Date;
  number: string;
  customer: string;
  subtotal: number;
  iva: number;
  total: number;
  currency: string;
}

export interface ReportComparisonRequest {
  enabled: boolean;
  offsetYears?: number;
  years?: number[];
}

export interface ReportComparisonPeriod {
  key: string;
  startDate: string;
  endDate: string;
}

export interface ReportComparisonResult {
  periods: { current: ReportComparisonPeriod; previous: ReportComparisonPeriod };
  data: Record<string, unknown>[];
}

export type ReportComparisonResponse = ReportComparisonResult;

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

/** Resultado independiente del transporte; conserva monedas y comparaciones por periodo. */
export interface ReportExecutionResult<TRow = unknown, TSummary = unknown> {
  report: string;
  filters: Record<string, unknown>;
  data: TRow[];
  summary?: TSummary;
  pagination?: ReportPagination;
  comparison?: ReportComparisonResult;
  comparisons?: Array<{ year: number; result: ReportComparisonResult }>;
  comparisonOptions?: { currentYear: number; availableYears: number[] };
}

export interface ReportExecutionResponse extends Omit<
  ReportExecutionResult<Record<string, unknown>, ReportSummary>,
  "report" | "filters"
> {
  [key: string]: unknown;
}

/** Consulta publica compartida por el visor, ejecucion y exportacion. */
export interface ReportRequest {
  externalDbId: string;
  filters: Record<string, unknown>;
  currency?: string;
  comparison?: ReportComparisonRequest;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
  search?: string;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface CreateReportTemplatePayload {
  name: string;
  module: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  visibleColumns: string[];
}

export interface ReportTemplate extends CreateReportTemplatePayload {
  id: string;
  companyId: string;
  createdAt: string;
  updatedAt: string;
}

export type ReportSnapshotFormat = "xlsx" | "pdf";
export type ReportSnapshotStatus = "pending" | "completed" | "failed";
export interface ReportSnapshotExportSection {
  title: string;
  columns: Array<{ key: string; label: string; format?: "currency" | "number" | "percent" }>;
  rows: Record<string, unknown>[];
  kind?: "table" | "comparison";
}

/** Metadata serializada de un archivo generado, sin dependencias de almacenamiento. */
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

export interface CreateReportSnapshotPayload {
  format: ReportSnapshotFormat;
  templateId?: string;
  reportKey?: string;
  externalDbId?: string;
  reportName?: string;
  filters?: Record<string, unknown>;
  visibleColumns?: string[];
  rows?: Record<string, unknown>[];
  columns?: ReportSnapshotExportSection["columns"];
  sections?: ReportSnapshotExportSection[];
}

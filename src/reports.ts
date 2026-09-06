export const CLIENT_REPORT_SOURCE_TABLE = "ItemInventory";

export interface InvoiceReportQuery {
  startDate: string;
  endDate: string;
}

export interface InvoiceReportRow {
  customerName: string;
  subtotal: number;
  iva: number;
  total: number;
}

export interface InvoiceReportResponse {
  data: InvoiceReportRow[];
  filters: InvoiceReportQuery;
}
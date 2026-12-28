import type { ReportExportOptions } from './reportExportTypes';

export async function exportReportToExcel(options: ReportExportOptions): Promise<void> {
  const { exportReportToExcel: runExcelExport } = await import('./excelExporter');
  runExcelExport(options);
}

export async function exportReportToPdf(options: ReportExportOptions): Promise<void> {
  const { exportReportToPdf: runPdfExport } = await import('./pdfExporter');
  await runPdfExport(options);
}

export type {
  ReportExportColumn,
  ReportExportOptions,
  ReportExportSection,
} from './reportExportTypes';

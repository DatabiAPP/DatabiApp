import * as XLSX from 'xlsx';
import { excelNumberFormat } from './reportExportFormat';
import { getExportValue, type ReportExportOptions } from './reportExportTypes';

export function exportReportToExcel({ fileName, sections }: ReportExportOptions): void {
  const workbook = XLSX.utils.book_new();

  sections.forEach((section, index) => {
    const headers = section.columns.map((column) => column.label);
    const rows = section.rows.map((row) =>
      section.columns.map((column) => getExportValue(row[column.key]))
    );
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    // Los importes se guardan como números (se pueden sumar) con el símbolo de su moneda como formato.
    section.rows.forEach((row, rowIndex) => {
      section.columns.forEach((column, columnIndex) => {
        if (!column.format) return;
        const cell = worksheet[XLSX.utils.encode_cell({ r: rowIndex + 1, c: columnIndex })];
        if (cell && cell.t === 'n') cell.z = excelNumberFormat(column.format, row);
      });
    });

    const sheetName = `${section.title}`.slice(0, 31) || `Reporte ${index + 1}`;
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  });

  XLSX.writeFile(workbook, fileName);
}
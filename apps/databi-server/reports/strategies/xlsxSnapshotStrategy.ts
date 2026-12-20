import ExcelJS from 'exceljs';
import { getSnapshotExportValue, type SnapshotFormatStrategy } from '../snapshotTypes.js';
import { excelNumberFormat } from '../exportFormat.js';

function styleTable(
  sheet: ExcelJS.Worksheet,
  headerRow: number,
  firstDataRow: number,
  lastDataRow: number
) {
  const header = sheet.getRow(headerRow);
  header.height = 26;
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF22577A' } };
  header.alignment = { vertical: 'middle', wrapText: true };
  for (let rowIndex = firstDataRow; rowIndex <= lastDataRow; rowIndex += 1) {
    const row = sheet.getRow(rowIndex);
    row.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: (rowIndex - firstDataRow) % 2 === 0 ? 'FFF3F3F3' : 'FFFFFFFF' },
    };
    row.alignment = { vertical: 'middle', wrapText: true };
  }
}

const xlsxSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'xlsx',
  async generate({ rows, columns, reportName, sections, numberFormat, amountScale, amountScaleLabel }) {
    const workbook = new ExcelJS.Workbook();
    const exportSections = sections.length ? sections : [{ title: reportName, columns, rows }];
    exportSections.forEach((section, index) => {
      const sheet = workbook.addWorksheet(`${section.title}`.slice(0, 31) || `Reporte ${index + 1}`);
      if (amountScaleLabel) sheet.addRow([amountScaleLabel]);
      const headerRow = amountScaleLabel ? 2 : 1;
      sheet.addRow(section.columns.map(column => column.label));
      section.rows.forEach(row => {
        const excelRow = sheet.addRow(
          section.columns.map(column => getSnapshotExportValue(row[column.key]))
        );
        // Los importes siguen siendo números (se pueden sumar) pero se ven con el símbolo de su moneda.
        section.columns.forEach((column, columnIndex) => {
          if (!column.format) return;
          const cell = excelRow.getCell(columnIndex + 1);
          if (typeof cell.value === 'number') {
            cell.numFmt = excelNumberFormat(column.format, row, numberFormat, amountScale);
          }
        });
      });
      styleTable(sheet, headerRow, headerRow + 1, section.rows.length + headerRow);
      sheet.columns.forEach(column => {
        column.width = Math.min(Math.max(String(column.header ?? '').length + 2, 12), 40);
      });
    });
    return {
      body: Buffer.from(await workbook.xlsx.writeBuffer()),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extension: 'xlsx',
    };
  },
};

export default xlsxSnapshotStrategy;

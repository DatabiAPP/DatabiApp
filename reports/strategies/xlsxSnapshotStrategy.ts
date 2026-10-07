import ExcelJS from 'exceljs';
import type { SnapshotFormatStrategy } from '../snapshotTypes.js';

const xlsxSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'xlsx',
  async generate({ rows, columns }) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Reporte');
    sheet.addRow(columns.map(column => column.label));
    rows.forEach(row => sheet.addRow(columns.map(column => row[column.key] ?? '')));
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach(column => {
      column.width = Math.min(Math.max(String(column.header ?? '').length + 2, 12), 40);
    });
    return {
      body: Buffer.from(await workbook.xlsx.writeBuffer()),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extension: 'xlsx',
    };
  },
};

export default xlsxSnapshotStrategy;

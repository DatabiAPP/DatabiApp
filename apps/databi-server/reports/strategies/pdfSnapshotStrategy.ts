import PDFDocument from 'pdfkit';
import { getSnapshotExportValue, type SnapshotFormatStrategy } from '../snapshotTypes.js';
import {
  currencySymbol,
  formatExportText,
  splitComparisonColumns,
  type ExportColumn,
} from '../exportFormat.js';
import { DEJAVU_SANS_BASE64 } from '../fonts/dejavuSansBase64.js';
import type { ReportAmountScale, ReportNumberFormat } from '../reportNumberFormat.js';

// Helvetica (la fuente estándar de un PDF) no tiene el símbolo ₡: las celdas con importes usan DejaVu Sans.
const SYMBOL_FONT = 'DejaVuSans';
let symbolFontBuffer: Buffer | undefined;
const getSymbolFont = () => (symbolFontBuffer ??= Buffer.from(DEJAVU_SANS_BASE64, 'base64'));

function cellContent(row: Record<string, unknown>, column: ExportColumn, numberFormat?: ReportNumberFormat, amountScale?: ReportAmountScale) {
  const raw = getSnapshotExportValue(row[column.key]);
  const formatted = column.format ? formatExportText(raw, column.format, row, numberFormat, amountScale) : undefined;
  return {
    text: formatted ?? String(raw),
    font: formatted !== undefined && currencySymbol(row) !== '' ? SYMBOL_FONT : 'Helvetica',
  };
}

const pdfSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'pdf',
  async generate({ rows, columns, fileName, reportName, sections, numberFormat, amountScale, amountScaleLabel }) {
    const body = await new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
      const chunks: Buffer[] = [];
      const pageWidth = document.page.width - document.page.margins.left - document.page.margins.right;
      const rowHeight = 22;
      const headerHeight = 26;
      const baseSections = sections.length ? sections : [{ title: reportName, columns, rows }];
      const exportSections = baseSections.flatMap(section =>
        section.kind === 'comparison'
          ? splitComparisonColumns(section.columns).map(group => ({
              title: group.title ? `${section.title} · ${group.title}` : section.title,
              columns: group.columns,
              rows: section.rows,
            }))
          : [section]
      );

      // Las columnas de texto (cliente, moneda…) reciben el doble de ancho que las de importes.
      const layoutColumns = (sectionColumns: ExportColumn[]) => {
        const weights = sectionColumns.map(column => (column.format ? 1 : 2));
        const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
        let offset = 0;
        return sectionColumns.map((column, index) => {
          const width = (pageWidth * weights[index]) / total;
          const placed = { column, left: document.page.margins.left + offset, width };
          offset += width;
          return placed;
        });
      };

      const drawHeader = (sectionColumns: ExportColumn[]) => {
        const top = document.y;
        document.save();
        document.rect(document.page.margins.left, top, pageWidth, headerHeight).fill('#22577a');
        document.fillColor('#ffffff').fontSize(8).font('Helvetica-Bold');
        layoutColumns(sectionColumns).forEach(({ column, left, width }) => {
          document.text(column.label, left + 5, top + 8, {
            width: width - 10,
            height: headerHeight - 8,
            ellipsis: true,
          });
        });
        document.restore();
        document.y = top + headerHeight;
      };

      document.registerFont(SYMBOL_FONT, getSymbolFont());
      document.on('data', chunk => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);

      document.fontSize(14).font('Helvetica').fillColor('#111827').text(reportName);
      if (amountScaleLabel) document.fontSize(9).text(amountScaleLabel);
      document.moveDown(0.6);

      exportSections.forEach((section, sectionIndex) => {
        if (sectionIndex > 0) document.addPage();
        if (sectionIndex > 0 || section.title !== reportName) {
          document.fontSize(13).font('Helvetica-Bold').fillColor('#111827').text(section.title);
          document.moveDown(0.3);
        }
        drawHeader(section.columns);
        const placedColumns = layoutColumns(section.columns);
        section.rows.forEach((row, rowIndex) => {
          if (document.y + rowHeight > document.page.height - document.page.margins.bottom) {
            document.addPage();
            drawHeader(section.columns);
          }
          const top = document.y;
          if (rowIndex % 2 === 0) {
            document.save();
            document.rect(document.page.margins.left, top, pageWidth, rowHeight).fill('#f3f3f3');
            document.restore();
          }
          placedColumns.forEach(({ column, left, width }) => {
            const { text, font } = cellContent(row, column, numberFormat, amountScale);
            document.font(font).fontSize(7).fillColor('#111827');
            document.rect(left, top, width, rowHeight).stroke('#d1d5db');
            document.text(text, left + 5, top + 7, {
              width: width - 10,
              height: rowHeight - 7,
              ellipsis: true,
            });
          });
          document.y = top + rowHeight;
        });
      });
      document.end();
    });
    return { body, contentType: 'application/pdf', extension: 'pdf' };
  },
};

export default pdfSnapshotStrategy;

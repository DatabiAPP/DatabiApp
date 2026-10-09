import jsPDF from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatExportText, needsSymbolFont, splitComparisonColumns } from './reportExportFormat';
import { getExportValue, type ReportExportOptions } from './reportExportTypes';

// Las fuentes estándar de un PDF (Helvetica) no tienen el símbolo ₡. Cuando el reporte lo necesita se
// carga DejaVu Sans (public/fonts), que sí lo tiene, solo para las celdas con importes.
const SYMBOL_FONT = 'DejaVuSans';
const SYMBOL_FONT_URL = '/fonts/DejaVuSans.ttf';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

async function registerSymbolFont(document: jsPDF): Promise<boolean> {
  try {
    const response = await fetch(SYMBOL_FONT_URL);
    if (!response.ok) return false;
    const base64 = toBase64(new Uint8Array(await response.arrayBuffer()));
    document.addFileToVFS(`${SYMBOL_FONT}.ttf`, base64);
    document.addFont(`${SYMBOL_FONT}.ttf`, SYMBOL_FONT, 'normal', 'Identity-H');
    return true;
  } catch {
    return false;
  }
}

export async function exportReportToPdf({ fileName, sections }: ReportExportOptions): Promise<void> {
  const document = new jsPDF({ orientation: 'landscape' });
  const symbolFont = needsSymbolFont(sections) ? await registerSymbolFont(document) : false;

  const tables = sections.flatMap((section) =>
    section.kind === 'comparison'
      ? splitComparisonColumns(section.columns).map((group) => ({
          title: group.title ? `${section.title} · ${group.title}` : section.title,
          columns: group.columns,
          rows: section.rows,
        }))
      : [{ title: section.title, columns: section.columns, rows: section.rows }]
  );

  tables.forEach((table, index) => {
    if (index > 0) document.addPage();

    const formatted = new Set(
      table.columns.flatMap((column, columnIndex) => (column.format ? [columnIndex] : []))
    );

    document.setFontSize(14);
    document.text(table.title, 14, 16);
    autoTable(document, {
      startY: 22,
      head: [table.columns.map((column) => column.label)],
      body: table.rows.map((row) =>
        table.columns.map((column) =>
          column.format
            ? formatExportText(row[column.key], column.format, row, symbolFont)
            : String(getExportValue(row[column.key]))
        )
      ),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [34, 87, 122] },
      margin: { left: 14, right: 14 },
      didParseCell: (data) => {
        if (symbolFont && data.section === 'body' && formatted.has(data.column.index)) {
          data.cell.styles.font = SYMBOL_FONT;
        }
      },
    });
  });

  document.save(fileName);
}
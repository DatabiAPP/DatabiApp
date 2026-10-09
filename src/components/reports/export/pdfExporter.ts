import jsPDF from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatExportText, needsSymbolFont } from './reportExportFormat';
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

function exportComparisonSection(
  document: jsPDF,
  title: string,
  columns: ReportExportOptions['sections'][number]['columns'],
  rows: Record<string, unknown>[],
  symbolFont: boolean
): void {
  const row = rows[0];
  if (!row) return;

  document.setFontSize(14);
  document.text(title, 14, 16);

  const metrics = columns
    .filter((column) => column.key.startsWith('current_'))
    .map((currentColumn) => {
      const metricKey = currentColumn.key.slice('current_'.length);
      return {
        key: metricKey,
        label: currentColumn.label.split(' (')[0],
        values: [
          row[currentColumn.key],
          row[`previous_${metricKey}`],
          row[`change_${metricKey}`],
          row[`changePercent_${metricKey}`],
        ],
      };
    });

  let startY = 24;
  metrics.forEach((metric) => {
    if (startY > 250) {
      document.addPage();
      startY = 16;
    }

    document.setFontSize(10);
    document.text(metric.label, 14, startY);
    autoTable(document, {
      startY: startY + 3,
      head: [['Actual', 'Anterior', 'Variación', 'Variación %']],
      body: [
        metric.values.map((value, index) => {
          if (value == null) return '-';
          return formatExportText(value, index === 3 ? 'percent' : 'currency', row, symbolFont);
        }),
      ],
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [34, 87, 122] },
      margin: { left: 14, right: 14 },
      didParseCell: (data) => {
        if (symbolFont && data.section === 'body') data.cell.styles.font = SYMBOL_FONT;
      },
    });
    startY = (document as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (document as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
      : startY + 28;
  });
}

export async function exportReportToPdf({ fileName, sections }: ReportExportOptions): Promise<void> {
  const document = new jsPDF({ orientation: 'landscape' });
  const symbolFont = needsSymbolFont(sections) ? await registerSymbolFont(document) : false;

  sections.forEach((section, index) => {
    if (index > 0) document.addPage();

    if (section.kind === 'comparison') {
      exportComparisonSection(document, section.title, section.columns, section.rows, symbolFont);
      return;
    }

    const formatted = new Set(
      section.columns.flatMap((column, columnIndex) => (column.format ? [columnIndex] : []))
    );

    document.setFontSize(14);
    document.text(section.title, 14, 16);
    autoTable(document, {
      startY: 22,
      head: [section.columns.map((column) => column.label)],
      body: section.rows.map((row) =>
        section.columns.map((column) =>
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
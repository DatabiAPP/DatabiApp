import jsPDF from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { getExportValue, type ReportExportOptions } from './reportExportTypes';

function exportComparisonSection(
  document: jsPDF,
  title: string,
  columns: ReportExportOptions['sections'][number]['columns'],
  rows: Record<string, unknown>[]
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
          if (index === 3) {
            return value == null ? '-' : `${Number(value).toFixed(2)}%`;
          }
          return String(getExportValue(value));
        }),
      ],
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [34, 87, 122] },
      margin: { left: 14, right: 14 },
    });
    startY = (document as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (document as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
      : startY + 28;
  });
}

export function exportReportToPdf({ fileName, sections }: ReportExportOptions): void {
  const document = new jsPDF({ orientation: 'landscape' });

  sections.forEach((section, index) => {
    if (index > 0) document.addPage();

    if (section.kind === 'comparison') {
      exportComparisonSection(document, section.title, section.columns, section.rows);
      return;
    }

    document.setFontSize(14);
    document.text(section.title, 14, 16);
    autoTable(document, {
      startY: 22,
      head: [section.columns.map((column) => column.label)],
      body: section.rows.map((row) =>
        section.columns.map((column) => String(getExportValue(row[column.key])))
      ),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [34, 87, 122] },
      margin: { left: 14, right: 14 },
    });
  });

  document.save(fileName);
}

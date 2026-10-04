import type { ReportSummary } from '@/api/reportServices';
import { buildSummaryRows, getRowValue } from '@/components/reports/reportViewUtils';
import type { TableColumn } from '@/types/tableViewer';

interface PrintTable {
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  summary?: ReportSummary | null;
}

export interface ReportPrintDocumentOptions {
  title: string;
  description: string;
  metadata: string[];
  report: PrintTable;
  comparison?: PrintTable;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '-')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatCell(value: unknown, row: Record<string, unknown>): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value !== 'number') return escapeHtml(value);
  const formatted = new Intl.NumberFormat('es-CR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${escapeHtml(row.currency ? `${String(row.currency)} ` : '')}${formatted}`;
}

function buildTable({ columns, rows, summary }: PrintTable): string {
  const summaryRows = summary ? buildSummaryRows(columns, summary) : [];
  const firstNumericIndex = columns.findIndex((column) => column.type === 'number');
  const summarySpan = firstNumericIndex >= 0 ? firstNumericIndex : columns.length;
  const header = columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('');

  const renderRow = (row: Record<string, unknown>, rowClass = '') =>
    `<tr class="${rowClass}">${columns
      .map(
        (column) =>
          `<td class="${column.type === 'number' ? 'numeric' : ''}">${formatCell(
            getRowValue(row, column.key),
            row
          )}</td>`
      )
      .join('')}</tr>`;

  const renderedSummaries = summaryRows
    .map((row) => {
      const labelColumn =
        columns.find(
          (column) =>
            column.key !== 'currency' &&
            column.type !== 'number' &&
            getRowValue(row, column.key) !== '-'
        ) ?? columns[0];
      const label = escapeHtml(getRowValue(row, labelColumn?.key ?? 'currency'));
      const cells = columns
        .map((column, index) => {
          if (index < summarySpan) return index === 0 ? `<td colspan="${summarySpan}">${label}</td>` : '';
          return `<td class="${column.type === 'number' ? 'numeric' : ''}">${formatCell(
            getRowValue(row, column.key),
            row
          )}</td>`;
        })
        .join('');
      return `<tr class="summary">${cells}</tr>`;
    })
    .join('');

  return `<table><thead><tr>${header}</tr></thead><tbody>${renderedSummaries}${rows
    .map((row) => renderRow(row, row.rowType === 'subtotal' ? 'subtotal' : ''))
    .join('')}</tbody></table>`;
}

export function printReportDocument(options: ReportPrintDocumentOptions): void {
  const printWindow = window.open('', '_blank', 'width=1200,height=800');
  if (!printWindow) throw new Error('No se pudo abrir la ventana de impresión.');

  const metadata = options.metadata
    .map((item) => `<p>${escapeHtml(item)}</p>`)
    .join('');
  const comparison = options.comparison
    ? `<section><h2>Comparación</h2>${buildTable(options.comparison)}</section>`
    : '';

  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(options.title)}</title>
        <style>
          @page { size: landscape; margin: 12mm; }
          * { box-sizing: border-box; }
          body { color: #111827; font-family: Arial, sans-serif; font-size: 10pt; margin: 0; }
          h1 { font-size: 18pt; margin: 0 0 4px; }
          h2 { font-size: 13pt; margin: 18px 0 8px; }
          .description { color: #64748b; margin: 0 0 10px; }
          .metadata { margin-bottom: 14px; }
          .metadata p { margin: 2px 0; }
          table { border-collapse: collapse; table-layout: fixed; width: 100%; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; page-break-inside: avoid; }
          th, td { border: 1px solid #cbd5e1; overflow-wrap: anywhere; padding: 4px 6px; text-align: left; vertical-align: top; }
          th { background: #e2e8f0; font-weight: 700; }
          td.numeric { text-align: right; }
          tr.summary { font-weight: 700; }
          tr.subtotal { border-top: 2px solid #64748b; font-weight: 600; }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(options.title)}</h1>
        <p class="description">${escapeHtml(options.description)}</p>
        <div class="metadata">${metadata}</div>
        ${buildTable(options.report)}
        ${comparison}
      </body>
    </html>`);
  printWindow.document.close();

  const print = () => {
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  };
  printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
  printWindow.setTimeout(print, 250);
}

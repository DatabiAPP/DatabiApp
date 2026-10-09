import type { SnapshotFormatStrategy } from '../snapshotTypes.js';
import { formatExportText, type ExportColumn } from '../exportFormat.js';

function escapeHtml(value: unknown): string {
  return String(value ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function printableValue(row: Record<string, unknown>, column: ExportColumn): unknown {
  const formatted = column.format ? formatExportText(row[column.key], column.format, row) : undefined;
  return formatted ?? row[column.key];
}

const printSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'print',
  async generate({ rows, columns, fileName }) {
    const header = columns.map(column => `<th>${escapeHtml(column.label)}</th>`).join('');
    const body = rows
      .map(
        row =>
          `<tr>${columns
            .map(column => `<td>${escapeHtml(printableValue(row, column))}</td>`)
            .join('')}</tr>`
      )
      .join('');
    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(fileName)}</title>
    <style>
      @page { size: landscape; margin: 12mm; }
      * { box-sizing: border-box; }
      body { color: #111827; font-family: Arial, sans-serif; font-size: 10pt; margin: 0; }
      table { border-collapse: collapse; table-layout: fixed; width: 100%; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th, td { border: 1px solid #cbd5e1; overflow-wrap: anywhere; padding: 4px 6px; text-align: left; vertical-align: top; }
      th { background: #e2e8f0; font-weight: 700; }
    </style>
  </head>
  <body>
    <table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>
  </body>
</html>`;

    return {
      body: Buffer.from(html, 'utf8'),
      contentType: 'text/html; charset=utf-8',
      extension: 'html',
    };
  },
};

export default printSnapshotStrategy;

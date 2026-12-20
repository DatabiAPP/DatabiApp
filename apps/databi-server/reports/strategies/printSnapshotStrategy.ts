import type { SnapshotFormatStrategy } from '../snapshotTypes.js';
import { formatExportText, splitComparisonColumns, type ExportColumn } from '../exportFormat.js';
import type { ReportAmountScale, ReportNumberFormat } from '../reportNumberFormat.js';

function escapeHtml(value: unknown): string {
  return String(value ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function printableValue(row: Record<string, unknown>, column: ExportColumn, numberFormat?: ReportNumberFormat, amountScale?: ReportAmountScale): unknown {
  const formatted = column.format ? formatExportText(row[column.key], column.format, row, numberFormat, amountScale) : undefined;
  return formatted ?? row[column.key];
}

const printSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'print',
  async generate({ rows, columns, fileName, reportName, sections, numberFormat, amountScale, amountScaleLabel }) {
    const sourceSections = sections.length ? sections : [{ title: reportName, rows, columns }];
    const tables = sourceSections.flatMap(section =>
      section.kind === 'comparison'
        ? splitComparisonColumns(section.columns).map(group => ({
            title: group.title ? `${section.title} · ${group.title}` : section.title,
            columns: group.columns,
            rows: section.rows,
          }))
        : [section]
    );
    const content = tables.map(table => {
      const header = table.columns
        .map(
          column =>
            `<th>${escapeHtml(column.label)}</th>`
        )
        .join('');
      const body = table.rows.map(row =>
        `<tr class="${row.rowType === 'subtotal' ? 'subtotal' : ''}">${table.columns
          .map(
            column =>
              `<td class="${column.format ? 'numeric' : ''}">${escapeHtml(printableValue(row, column, numberFormat, amountScale))}</td>`
          )
          .join('')}</tr>`
      ).join('');
      return `<section class="report-section"><div class="section-heading"><h2>${escapeHtml(table.title)}</h2></div><div class="table-shell"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div></section>`;
    }).join('');
    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(fileName)}</title>
    <style>
      @page { size: landscape; margin: 14mm 12mm; }
      * { box-sizing: border-box; }
      html { background: #f7f8fa; }
      body { background: #ffffff; color: #1a1d23; font-family: Arial, "Helvetica Neue", sans-serif; font-size: 9pt; line-height: 1.35; margin: 0; }
      .report-document { border-top: 5px solid #303af2; padding: 16px 18px 20px; }
      .report-header { border-bottom: 1px solid #e5e7eb; margin-bottom: 20px; padding-bottom: 12px; }
      .brand { color: #303af2; font-size: 9pt; font-weight: 700; letter-spacing: 0.18em; margin-bottom: 7px; }
      .report-header h1 { font-size: 20pt; font-weight: 700; line-height: 1.15; margin: 0; }
      .report-header p { color: #6b7280; font-size: 9pt; margin: 5px 0 0; }
      section + section { break-before: page; page-break-before: always; }
      .report-section { break-inside: auto; }
      .section-heading { border-left: 4px solid #303af2; margin-bottom: 9px; padding-left: 9px; }
      h2 { color: #1a1d23; font-size: 12pt; font-weight: 700; line-height: 1.2; margin: 0; }
      .table-shell { border: 1px solid #e5e7eb; border-radius: 7px; overflow: hidden; }
      table { border-collapse: collapse; table-layout: fixed; width: 100%; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th, td { border-bottom: 1px solid #e5e7eb; overflow-wrap: anywhere; padding: 6px 8px; text-align: left; vertical-align: top; }
      th { background: #303af2; color: #ffffff; font-size: 8pt; font-weight: 700; letter-spacing: 0.02em; }
      tbody tr:nth-child(even) td { background: #f7f8fa; }
      tbody tr:last-child td { border-bottom: 0; }
      td.numeric, th.numeric { text-align: right; font-variant-numeric: tabular-nums; }
      tr.subtotal td { background: #eef0ff !important; border-bottom: 1px solid #c7ccff; border-top: 2px solid #303af2; font-weight: 700; }
      .table-shell, th { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .table-shell { page-break-inside: auto; }
    </style>
  </head>
  <body>
    <main class="report-document">
      <header class="report-header">
        <div class="brand">DATABI</div>
        <h1>${escapeHtml(reportName)}</h1>
        ${amountScaleLabel ? `<p>${escapeHtml(amountScaleLabel)}</p>` : ''}
        <p>Reporte generado desde la plataforma DATABI</p>
      </header>
      ${content}
    </main>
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

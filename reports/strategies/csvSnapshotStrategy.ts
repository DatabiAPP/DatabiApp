import { getSnapshotExportValue, type SnapshotFormatStrategy } from '../snapshotTypes.js';

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'csv',
  async generate({ rows, columns, reportName, filters, sections }) {
    const filterLines = Object.entries(filters).map(([key, value]) =>
      [csvCell(key), csvCell(getSnapshotExportValue(value))].join(',')
    );
    const exportSections = sections.length ? sections : [{ title: reportName, columns, rows }];
    const lines = [csvCell('Reporte') + ',' + csvCell(reportName), ...filterLines, ''];
    exportSections.forEach((section, index) => {
      if (index > 0) lines.push('');
      lines.push(csvCell(section.title));
      lines.push(section.columns.map(column => csvCell(column.label)).join(','));
      lines.push(
        ...section.rows.map(row =>
          section.columns.map(column => csvCell(getSnapshotExportValue(row[column.key]))).join(',')
        )
      );
    });
    return {
      body: Buffer.from(`\uFEFF${lines.join('\r\n')}`, 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  },
};

export default csvSnapshotStrategy;

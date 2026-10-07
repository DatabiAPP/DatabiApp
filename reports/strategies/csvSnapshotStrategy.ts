import type { SnapshotFormatStrategy } from '../snapshotTypes.js';

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'csv',
  async generate({ rows, columns }) {
    const lines = [
      columns.map(column => csvCell(column.label)).join(','),
      ...rows.map(row => columns.map(column => csvCell(row[column.key])).join(',')),
    ];
    return {
      body: Buffer.from(`\uFEFF${lines.join('\r\n')}`, 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  },
};

export default csvSnapshotStrategy;

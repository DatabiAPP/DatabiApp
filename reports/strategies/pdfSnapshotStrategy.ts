import PDFDocument from 'pdfkit';
import type { SnapshotFormatStrategy } from '../snapshotTypes.js';

const pdfSnapshotStrategy: SnapshotFormatStrategy = {
  format: 'pdf',
  async generate({ rows, columns }) {
    const body = await new Promise<Buffer>((resolve, reject) => {
      const document = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
      const chunks: Buffer[] = [];
      document.on('data', chunk => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
      document.fontSize(8).text(columns.map(column => column.label).join(' | '));
      document.moveDown(0.5);
      rows.forEach(row => {
        document.fontSize(7).text(columns.map(column => String(row[column.key] ?? '')).join(' | '));
      });
      document.end();
    });
    return { body, contentType: 'application/pdf', extension: 'pdf' };
  },
};

export default pdfSnapshotStrategy;

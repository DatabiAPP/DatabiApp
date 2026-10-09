import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { excelNumberFormat, formatExportText } = await import('../reports/exportFormat.js');
const { default: xlsxStrategy } = await import('../reports/strategies/xlsxSnapshotStrategy.js');
const { default: pdfStrategy } = await import('../reports/strategies/pdfSnapshotStrategy.js');
const { default: printStrategy } = await import('../reports/strategies/printSnapshotStrategy.js');
const { generateReportFile } = await import('../reports/exportPipeline.js');
const { reportTemplateSchemas } = await import('../schemas/report.js');

const NBSP = '\u00a0';
const columns = [
  { key: 'currency', label: 'Moneda' },
  { key: 'customerName', label: 'Cliente' },
  { key: 'total', label: 'Total', format: 'currency' as const },
  { key: 'pct', label: '% cambio', format: 'percent' as const },
];
const rows = [
  { currency: 'CRC', customerName: 'Ana', total: 9000.5, pct: 12.345 },
  { currency: 'USD', customerName: 'Beto', total: 1234.5, pct: -3 },
  { currency: 'Moneda no encontrada', customerName: 'Carla', total: 50, pct: 0 },
];
const context = (sections = [{ title: 'Reporte', columns, rows }]) => ({
  rows, columns, fileName: 'r.xlsx', reportName: 'Reporte', filters: {}, sections,
});

test('formatExportText: símbolo de la moneda de la fila, es-CR y dos decimales', () => {
  assert.equal(formatExportText(9000.5, 'currency', { currency: 'CRC' }), `₡9${NBSP}000,50`);
  assert.equal(formatExportText(1234.5, 'currency', { currency: 'USD' }), `$1${NBSP}234,50`);
  assert.equal(formatExportText(50, 'currency', { currency: 'Moneda no encontrada' }), '50,00');
  assert.equal(formatExportText('7', 'currency', { currency: 'crc' }), '₡7,00');
  assert.equal(formatExportText(12.345, 'percent', {}), '12.35%');
  assert.equal(formatExportText(5, 'number', {}), '5,00');
});

test('formatExportText: vacío queda vacío y un texto no numérico se deja como venga', () => {
  assert.equal(formatExportText(null, 'currency', {}), '');
  assert.equal(formatExportText('', 'currency', {}), '');
  assert.equal(formatExportText('n/a', 'currency', { currency: 'CRC' }), undefined);
});

test('excelNumberFormat: símbolo por moneda, sin símbolo si se desconoce', () => {
  assert.equal(excelNumberFormat('currency', { currency: 'CRC' }), '"₡"#,##0.00');
  assert.equal(excelNumberFormat('currency', { currency: 'USD' }), '"$"#,##0.00');
  assert.equal(excelNumberFormat('currency', { currency: 'otra' }), '#,##0.00');
  assert.equal(excelNumberFormat('percent', {}), '0.00"%"');
});

test('Excel del servidor: los importes siguen siendo números y llevan el formato con símbolo', async () => {
  const file = await xlsxStrategy.generate(context());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(file.body as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  assert.equal(sheet.getCell('C2').value, 9000.5);
  assert.equal(sheet.getCell('C2').numFmt, '"₡"#,##0.00');
  assert.equal(sheet.getCell('C3').numFmt, '"$"#,##0.00');
  assert.equal(sheet.getCell('C4').numFmt, '#,##0.00');
  assert.equal(sheet.getCell('D2').numFmt, '0.00"%"');
  assert.notEqual(sheet.getCell('B2').numFmt, '"₡"#,##0.00');
});

test('PDF del servidor: incluye la fuente con ₡ y el documento es válido', async () => {
  const file = await pdfStrategy.generate(context());
  const text = file.body.toString('latin1');
  assert.ok(text.startsWith('%PDF'));
  assert.ok(text.includes('DejaVuSans'), 'la fuente DejaVu Sans debe ir embebida');
  assert.ok(file.body.length > 5_000);
});

test('PDF del servidor: un reporte sin importes sigue generándose', async () => {
  const plain = [{ key: 'customerName', label: 'Cliente' }];
  const file = await pdfStrategy.generate(context([{ title: 'R', columns: plain, rows }]));
  assert.ok(file.body.toString('latin1').startsWith('%PDF'));
});

test('Impresión: los importes salen con símbolo', async () => {
  const file = await printStrategy.generate(context());
  const html = file.body.toString('utf8');
  assert.ok(html.includes(`₡9${NBSP}000,50`));
  assert.ok(html.includes(`$1${NBSP}234,50`));
  assert.ok(html.includes('12.35%'));
});

test('generateReportFile (Imprimir reporte): las columnas numéricas del reporte llevan símbolo', async () => {
  const result = {
    report: 'invoices', filters: {},
    data: [{ customerName: 'Ana', currency: 'CRC', subtotal: 9000, iva: 1170, total: 10170 }],
  };
  const file = await generateReportFile('invoices', result, 'print');
  const html = file.body.toString('utf8');
  assert.ok(html.includes(`₡9${NBSP}000,00`));
  assert.ok(html.includes(`₡10${NBSP}170,00`));
  assert.ok(html.includes('>Ana<'), 'el texto no se formatea');
});

test('el esquema de snapshots conserva el formato de cada columna (y rechaza formatos inventados)', () => {
  const body = {
    format: 'pdf',
    sections: [{ title: 'R', columns: [{ key: 'total', label: 'Total', format: 'currency' }], rows: [{ total: 1 }] }],
  };
  const parsed = reportTemplateSchemas.createSnapshot.body.parse(body);
  assert.equal(parsed.sections?.[0].columns[0].format, 'currency');
  assert.equal(
    reportTemplateSchemas.createSnapshot.body.safeParse({
      ...body, sections: [{ ...body.sections[0], columns: [{ key: 'a', label: 'A', format: 'eur' }] }],
    }).success,
    false
  );
});
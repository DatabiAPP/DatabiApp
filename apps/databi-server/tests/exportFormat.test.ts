import assert from 'node:assert/strict';
import test, { beforeEach, type TestContext } from 'node:test';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import mongoose from 'mongoose';
import express from 'express';
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from 'undici';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { excelNumberFormat, formatExportText, splitComparisonColumns } = await import(
  '../reports/exportFormat.js'
);
const { default: xlsxStrategy } = await import('../reports/strategies/xlsxSnapshotStrategy.js');
const { default: pdfStrategy } = await import('../reports/strategies/pdfSnapshotStrategy.js');
const { default: printStrategy } = await import('../reports/strategies/printSnapshotStrategy.js');
const { generateReportFile } = await import('../reports/exportPipeline.js');
const { getReportProvider } = await import('../reports/reportRegistry.js');
const { TypeOfOriginEnum } = await import('@ikxvxn/databi-sharedtypes');
const invoiceDefinition = getReportProvider('quickbooks_desktop').getReportStrategy('invoices').definition;
const { reportSchemas, reportTemplateSchemas } = await import('../schemas/report.js');
const { ReportSnapshot } = await import('../models/reportSnapshotModel.js');
const { ReportTemplate } = await import('../models/reportTemplateModel.js');
const { AuthorizationAssignment } = await import('../models/authorizationModels.js');
const ExternalDb = (await import('../models/externalDbModel.js')).default;
const VirtualParamModel = (await import('../models/virtualParamModel.js')).default;
const { createSnapshot, processSnapshot, getSnapshotFile, snapshotResponse } = await import(
  '../services/reportTemplateService.js'
);

beforeEach(context => {
  const session = {
    withTransaction: async (run: () => Promise<unknown>) => run(),
    endSession: async () => undefined,
  };
  context.mock.method(mongoose, 'startSession', async () => session);
});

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
  rows,
  columns,
  fileName: 'r.xlsx',
  reportName: 'Reporte',
  filters: {},
  sections,
});

test('la escala afecta solo importes y se conserva en impresión, PDF y Excel', async t => {
  const scaledColumns = [...columns, { key: 'quantity', label: 'Cantidad', format: 'number' as const }];
  const data = [{ currency: 'CRC', customerName: '000123', total: -1250000, pct: 12.345, quantity: 3000 }];
  const label = 'Importes expresados en millones de la moneda indicada.';
  const options = {
    ...context([{ title: 'Reporte', columns: scaledColumns, rows: data }]),
    numberFormat: 'accounting' as const,
    amountScale: 'millions' as const,
    amountScaleLabel: label,
  };
  const html = (await printStrategy.generate(options)).body.toString('utf8');
  assert.ok(html.includes(label));
  assert.ok(html.includes('(₡1,25)'));
  assert.ok(html.includes(`3${NBSP}000,00`));
  assert.ok(html.includes('12.35%'));
  const pdfText = t.mock.method(PDFDocument.prototype, 'text');
  await pdfStrategy.generate(options);
  assert.ok(pdfText.mock.calls.some(call => call.arguments[0] === label));
  assert.ok(pdfText.mock.calls.some(call => call.arguments[0] === '(₡1,25)'));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array((await xlsxStrategy.generate(options)).body).buffer);
  const sheet = workbook.worksheets[0];
  assert.equal(sheet.getCell('A1').value, label);
  assert.equal(sheet.getCell('C3').value, -1250000);
  assert.equal(sheet.getCell('C3').numFmt, '"₡"#,##0.00,,;("₡"#,##0.00,,)');
  assert.equal(sheet.getCell('E3').value, 3000);
  assert.equal(sheet.getCell('E3').numFmt, '#,##0.00;(#,##0.00)');
  assert.equal(formatExportText(125000, 'currency', { currency: 'USD' }, 'whole', 'thousands'), '$125');
  assert.equal(excelNumberFormat('currency', {}, 'whole', 'thousands'), '#,##0,');
  assert.equal(formatExportText(-1250000, 'currency', { currency: 'CRC' }, 'whole-accounting', 'millions'), '(₡1)');
  assert.equal(excelNumberFormat('currency', { currency: 'CRC' }, 'whole-accounting', 'millions'), '"₡"#,##0,,;("₡"#,##0,,)');
  const generated = await generateReportFile(
    invoiceDefinition, { report: 'invoices', filters: {}, data }, 'print',
    undefined, undefined, undefined, undefined, options.sections, 'accounting', 'millions'
  );
  assert.ok(generated.body.toString('utf8').includes(label));
  assert.ok(generated.body.toString('utf8').includes('(₡1,25)'));
});

test('el formato de cifras cambia PDF e impresion sin redondear las celdas de Excel', async t => {
  const data = [{ currency: 'CRC', customerName: '000123', total: -9000.5, pct: 12.345 }];
  const pdfText = t.mock.method(PDFDocument.prototype, 'text');
  for (const [numberFormat, display, excelFormat] of [
    ['whole', `₡-9${NBSP}001`, '"₡"#,##0'],
    ['accounting', `(₡9${NBSP}000,50)`, '"₡"#,##0.00;("₡"#,##0.00)'],
    ['whole-accounting', `(₡9${NBSP}001)`, '"₡"#,##0;("₡"#,##0)'],
  ] as const) {
    const options = { ...context([{ title: 'Reporte', columns, rows: data }]), numberFormat };
    const html = (await printStrategy.generate(options)).body.toString('utf8');
    assert.ok(html.includes(`>${display}<`));
    assert.ok(html.includes('>000123<'));
    assert.ok(html.includes('>12.35%<'));
    pdfText.mock.resetCalls();
    await pdfStrategy.generate(options);
    assert.ok(pdfText.mock.calls.some(call => call.arguments[0] === display));

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array((await xlsxStrategy.generate(options)).body).buffer);
    const sheet = workbook.worksheets[0];
    assert.equal(sheet.getCell('C2').value, -9000.5);
    assert.equal(sheet.getCell('C2').numFmt, excelFormat);
    assert.equal(sheet.getCell('B2').value, '000123');
  }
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
  assert.ok(html.includes('#303af2'));
  assert.ok(html.includes('class="report-document"'));
  assert.ok(html.includes('class="numeric"'));
});

test('generateReportFile (Imprimir reporte): las columnas numéricas del reporte llevan símbolo', async () => {
  const result = {
    report: 'invoices',
    filters: {},
    data: [{ customerName: 'Ana', currency: 'CRC', subtotal: 9000, iva: 1170, total: 10170 }],
  };
  const file = await generateReportFile(invoiceDefinition, result, 'print');
  const html = file.body.toString('utf8');
  assert.ok(html.includes(`₡9${NBSP}000,00`));
  assert.ok(html.includes(`₡10${NBSP}170,00`));
  assert.ok(html.includes('>Ana<'), 'el texto no se formatea');
});

test('generateReportFile incluye resúmenes por moneda y la fila consolidada cuando no recibe secciones', async () => {
  const file = await generateReportFile(
    invoiceDefinition,
    {
      report: 'invoices',
      filters: {},
      data: [{ customerName: 'Ana', currency: 'USD', subtotal: 10, iva: 1.3, total: 11.3 }],
      summary: {
        label: 'Total general',
        values: {},
        valuesByCurrency: { CRC: { subtotal: 100, iva: 13, total: 113 }, USD: { subtotal: 10, iva: 1.3, total: 11.3 } },
        homeCurrency: {
          currency: 'CRC',
          values: { subtotal: '5300', iva: null, total: '5300' },
          reasons: { iva: 'missing-data', total: 'missing-data' },
        },
      },
    },
    'print'
  );
  const html = file.body.toString('utf8');
  assert.ok(html.includes('Total general (USD)'));
  assert.ok(html.includes('Total consolidado en CRC (aproximado)'));
  assert.equal(html.match(/No disponible/g)?.length, 1);
  assert.equal(html.split(`₡5${NBSP}300,00`).length - 1, 2);
  assert.ok(html.includes(`₡5${NBSP}300,00`));
});

test('la exportación identifica la moneda base real del total consolidado', async () => {
  const file = await generateReportFile(
    invoiceDefinition,
    {
      report: 'invoices',
      filters: {},
      data: [{ customerName: 'Ana', currency: 'EUR', subtotal: 10, iva: 0, total: 10 }],
      summary: {
        label: 'Total general',
        values: {},
        valuesByCurrency: { EUR: { subtotal: 10, iva: 0, total: 10 } },
        homeCurrency: {
          currency: 'EUR',
          values: { subtotal: '10', iva: '0', total: '10' },
        },
      },
    },
    'print'
  );
  const html = file.body.toString('utf8');
  assert.ok(html.includes('Total consolidado en EUR'));
  assert.ok(!html.includes('Total consolidado en CRC'));
});

test('Imprimir respeta las secciones visibles, incluidos los años de comparación', async () => {
  const comparisonColumns = [
    { key: 'comparisonLabel', label: 'Cliente' },
    { key: 'current_total', label: 'Total · Actual', format: 'currency' as const },
    { key: 'previous_total_2025', label: 'Total · 2025', format: 'currency' as const },
    { key: 'changePercent_total_2025', label: 'Total · % 2025', format: 'percent' as const },
    { key: 'current_iva', label: 'IVA · Actual', format: 'currency' as const },
  ];
  const sections = [
    {
      title: 'Comparación <2025>',
      kind: 'comparison' as const,
      columns: comparisonColumns,
      rows: [
        {
          comparisonLabel: '<script>alert(1)</script>',
          currency: 'CRC',
          current_total: 100,
          previous_total_2025: 50,
          changePercent_total_2025: 100,
          current_iva: 13,
        },
      ],
    },
  ];
  const file = await generateReportFile(
    invoiceDefinition,
    { report: 'invoices', filters: {}, data: [{ customerName: 'ORIGINAL HIDDEN', total: 999 }] },
    'print',
    undefined,
    undefined,
    undefined,
    undefined,
    sections
  );
  const html = file.body.toString('utf8');
  assert.ok(!html.includes('ORIGINAL HIDDEN'));
  assert.ok(html.includes('Comparación &lt;2025&gt; · Total'));
  assert.ok(html.includes('Comparación &lt;2025&gt; · IVA'));
  assert.ok(html.includes('<th>2025</th>'));
  assert.ok(html.includes('₡100,00'));
  assert.ok(html.includes('100.00%'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('una comparación vacía se imprime sin volver al reporte original', async () => {
  const file = await generateReportFile(
    invoiceDefinition,
    { report: 'invoices', filters: {}, data: [{ customerName: 'ORIGINAL HIDDEN' }] },
    'print',
    undefined,
    undefined,
    undefined,
    undefined,
    [
      {
        title: 'Comparación',
        columns: [{ key: 'comparisonLabel', label: 'Cliente' }],
        rows: [],
        kind: 'comparison',
      },
    ]
  );
  const html = file.body.toString('utf8');
  assert.ok(html.includes('<th>Cliente</th>'));
  assert.ok(!html.includes('ORIGINAL HIDDEN'));
});

test('export-file valida y conserva secciones de impresión como los snapshots', () => {
  const body = {
    externalDbId: '507f1f77bcf86cd799439011',
    format: 'print',
    numberFormat: 'accounting',
    amountScale: 'thousands',
    sections: [
      {
        title: 'Comparación',
        columns: [{ key: 'current_total', label: 'Actual', format: 'currency' }],
        rows: [{ current_total: 100 }],
      },
    ],
  };
  const parsed = reportSchemas.exportFile.body.parse(body);
  assert.equal(parsed.numberFormat, 'accounting');
  assert.equal(reportSchemas.exportFile.body.parse({ ...body, numberFormat: 'whole-accounting' }).numberFormat, 'whole-accounting');
  assert.equal(parsed.amountScale, 'thousands');
  assert.equal(reportSchemas.exportFile.body.safeParse({ ...body, amountScale: 'invalid' }).success, false);
  assert.equal(parsed.sections?.[0].columns[0].format, 'currency');
  assert.equal(reportSchemas.exportFile.body.safeParse({ ...body, sections: [] }).success, false);
  assert.equal(
    reportSchemas.exportFile.body.safeParse({
      ...body,
      sections: [
        { ...body.sections[0], columns: [{ key: 'total', label: 'Total', format: 'invented' }] },
      ],
    }).success,
    false
  );
});

test('el esquema de snapshots conserva el formato de cada columna (y rechaza formatos inventados)', () => {
  const body = {
    format: 'pdf',
    numberFormat: 'whole',
    amountScale: 'millions',
    sections: [
      {
        title: 'R',
        columns: [{ key: 'total', label: 'Total', format: 'currency' }],
        rows: [{ total: 1 }],
      },
    ],
  };
  const parsed = reportTemplateSchemas.createSnapshot.body.parse(body);
  assert.equal(parsed.numberFormat, 'whole');
  assert.equal(reportTemplateSchemas.createSnapshot.body.parse({ ...body, numberFormat: 'whole-accounting' }).numberFormat, 'whole-accounting');
  assert.equal(parsed.amountScale, 'millions');
  assert.equal(reportTemplateSchemas.createSnapshot.body.safeParse({ ...body, amountScale: 'invalid' }).success, false);
  assert.equal(
    reportTemplateSchemas.createSnapshot.body.safeParse({ ...body, numberFormat: 'invented' }).success,
    false
  );
  assert.equal(parsed.sections?.[0].columns[0].format, 'currency');
  assert.equal(
    reportTemplateSchemas.createSnapshot.body.safeParse({
      ...body,
      sections: [{ ...body.sections[0], columns: [{ key: 'a', label: 'A', format: 'eur' }] }],
    }).success,
    false
  );
});

test('comparación ancha: se divide en una tabla por importe con las columnas de identificación', () => {
  const columns = [
    { key: 'comparisonLabel', label: 'Comparación' },
    { key: 'current_total', label: 'Total · Actual' },
    { key: 'previous_total_2025', label: 'Total · 2025' },
    { key: 'changePercent_total_2025', label: 'Total · % 2025' },
    { key: 'current_iva', label: 'IVA · Actual' },
    { key: 'change_iva_2025', label: 'IVA · Variación 2025' },
  ];
  const groups = splitComparisonColumns(columns);
  assert.deepEqual(
    groups.map(group => group.title),
    ['Total', 'IVA']
  );
  assert.deepEqual(
    groups[0].columns.map(column => column.label),
    ['Comparación', 'Actual', '2025', '% 2025']
  );
  assert.deepEqual(
    groups[1].columns.map(column => column.key),
    ['comparisonLabel', 'current_iva', 'change_iva_2025']
  );
  assert.equal(splitComparisonColumns([columns[0]]).length, 1);
});

test('PDF del servidor: una comparación ancha se genera como un documento válido', async () => {
  const wide = [{ key: 'comparisonLabel', label: 'Comparación' }];
  const row: Record<string, unknown> = {
    comparisonType: 'row',
    comparisonLabel: 'Ana',
    currency: 'CRC',
  };
  for (const metric of ['subtotal', 'iva', 'total']) {
    wide.push({ key: `current_${metric}`, label: `${metric} · Actual` });
    row[`current_${metric}`] = 10;
  }
  const file = await pdfStrategy.generate(
    context([{ title: 'Comparación', columns: wide, rows: [row], kind: 'comparison' } as never])
  );
  assert.ok(file.body.toString('latin1').startsWith('%PDF'));
});

test('el modelo de snapshots conserva filas, secciones y formatos de columna para el worker', () => {
  const snapshot = new ReportSnapshot({
    companyId: new mongoose.Types.ObjectId(),
    requestedBy: new mongoose.Types.ObjectId(),
    reportKey: 'invoices',
    externalDbId: new mongoose.Types.ObjectId(),
    reportName: 'Facturas',
    filters: {},
    visibleColumns: ['total'],
    exportRows: [{ total: 125, currency: 'USD' }],
    exportColumns: [{ key: 'total', label: 'Total', format: 'currency' }],
    exportSections: [
      {
        title: 'Facturas',
        columns: [{ key: 'total', label: 'Total', format: 'currency' }],
        rows: [{ total: 125, currency: 'USD' }],
      },
    ],
    format: 'xlsx',
    amountScale: 'millions',
    status: 'pending',
  });
  const persisted = snapshot.toObject();
  assert.equal(persisted.exportRows?.[0].total, 125);
  assert.equal(persisted.exportColumns?.[0].format, 'currency');
  assert.equal(persisted.exportSections?.[0].rows[0].currency, 'USD');
  assert.equal(persisted.amountScale, 'millions');
});

function snapshotFixture() {
  const snapshot = new ReportSnapshot({
    companyId: new mongoose.Types.ObjectId(),
    requestedBy: new mongoose.Types.ObjectId(),
    externalDbId: new mongoose.Types.ObjectId(),
    reportKey: 'customer-list',
    reportName: 'Clientes ₡ 2026',
    filters: {},
    visibleColumns: ['customerName', 'total'],
    exportSections: [{ title: 'Clientes', columns, rows }],
    format: 'xlsx',
    status: 'pending',
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return {
    snapshot,
    actorId: String(snapshot.requestedBy),
    companyId: String(snapshot.companyId),
  };
}

function useBlobToken(context: TestContext, token: string | null = 'vercel_blob_rw_teststore_secret') {
  const original = process.env.BLOB_READ_WRITE_TOKEN;
  if (token === null) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = token;
  context.after(() => {
    if (original === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = original;
  });
}

function mockBlobRequests(context: TestContext) {
  const previous = getGlobalDispatcher();
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  context.after(async () => {
    setGlobalDispatcher(previous);
    await agent.close();
  });
  return agent;
}

test('la ausencia de datos exportados no se convierte en arreglos vacíos al hidratar el trabajo', () => {
  const snapshot = new ReportSnapshot({});
  assert.equal(snapshot.exportRows, undefined);
  assert.equal(snapshot.exportColumns, undefined);
  assert.equal(snapshot.exportSections, undefined);
});

test('la creación persiste una sola representación del contenido y responde solo con metadatos', async context => {
  useBlobToken(context);
  const { snapshot, actorId, companyId } = snapshotFixture();
  const template = new ReportTemplate({
    companyId: snapshot.companyId,
    externalDbId: snapshot.externalDbId,
    reportKey: snapshot.reportKey,
    name: snapshot.reportName,
    module: 'reports',
    filters: {},
    visibleColumns: snapshot.visibleColumns,
    createdBy: snapshot.requestedBy,
  });
  context.mock.method(ReportTemplate, 'findById', async () => template);
  context.mock.method(
    ReportSnapshot,
    'create',
    async ([input]) => [new ReportSnapshot({
      ...input,
      createdAt: new Date(),
      updatedAt: new Date(),
    })]
  );
  const created = await createSnapshot(
    {
      templateId: String(template._id),
      exportRows: rows,
      exportColumns: columns,
      exportSections: snapshot.exportSections,
      numberFormat: 'whole',
      amountScale: 'thousands',
    },
    'xlsx',
    actorId,
    companyId
  );
  assert.equal(created.exportRows, undefined);
  assert.equal(created.exportColumns, undefined);
  assert.equal(created.exportSections?.[0].rows.length, rows.length);
  assert.equal(created.numberFormat, 'whole');
  assert.equal(created.amountScale, 'thousands');
  const response = snapshotResponse(created);
  for (const field of [
    'exportRows',
    'exportColumns',
    'exportSections',
    'fileUrl',
    'blobPathname',
  ]) {
    assert.equal(field in response, false);
  }
  assert.equal(response.status, 'pending');
  assert.equal(response.id, String(created._id));
});

test('sin almacenamiento configurado no crea trabajos y la descarga informa la causa', async context => {
  const { snapshot, actorId, companyId } = snapshotFixture();
  const template = new ReportTemplate({
    companyId: snapshot.companyId,
    externalDbId: snapshot.externalDbId,
    reportKey: snapshot.reportKey,
    name: snapshot.reportName,
    module: 'reports',
    filters: {},
    visibleColumns: snapshot.visibleColumns,
    createdBy: snapshot.requestedBy,
  });
  context.mock.method(ReportTemplate, 'findById', async () => template);
  const create = context.mock.method(ReportSnapshot, 'create', async () => snapshot);
  snapshot.status = 'completed';
  snapshot.blobPathname = 'report-snapshots/existing.xlsx';
  context.mock.method(ReportSnapshot, 'findById', async () => snapshot);
  mockBlobRequests(context);
  const { getServerTexts } = await import('../i18n/index.js');
  const expected = { status: 503, message: getServerTexts().REPORT_STORAGE_NOT_CONFIGURED };
  for (const token of [null, '', '   ']) {
    useBlobToken(context, token);
    await assert.rejects(
      createSnapshot({ templateId: String(template._id) }, 'xlsx', actorId, companyId),
      expected
    );
    await assert.rejects(getSnapshotFile(String(snapshot._id), companyId), expected);
  }
  assert.equal(create.mock.callCount(), 0);
  await assert.rejects(
    getSnapshotFile(String(snapshot._id), String(new mongoose.Types.ObjectId())),
    { status: 403 }
  );
});

test('el worker conserva el diagnóstico de configuración al procesar un trabajo pendiente', async context => {
  useBlobToken(context, null);
  const { snapshot } = snapshotFixture();
  context.mock.method(ReportSnapshot, 'findById', async () => snapshot);
  context.mock.method(snapshot, 'save', async () => snapshot);
  mockBlobRequests(context);
  const { getServerTexts } = await import('../i18n/index.js');
  await processSnapshot(String(snapshot._id));
  assert.equal(snapshot.status, 'failed');
  assert.equal(snapshot.errorMessage, getServerTexts().REPORT_STORAGE_NOT_CONFIGURED);
});

test('un trabajo persistido genera, almacena y descarga PDF y Excel con acceso privado', async context => {
  useBlobToken(context);
  const { snapshot, companyId } = snapshotFixture();
  const externalDb = {
    _id: snapshot.externalDbId,
    companyId: snapshot.companyId,
    typeOfOrigin: 'quickbooks_desktop',
  };
  context.mock.method(ExternalDb, 'findById', () => ({
    lean: () => ({ exec: async () => externalDb }),
  } as never));
  context.mock.method(AuthorizationAssignment, 'exists', async () => ({ _id: snapshot.requestedBy }) as never);
  context.mock.method(VirtualParamModel, 'find', () => ({
    select: () => ({ lean: () => ({ exec: async () => [] }) }),
  } as never));
  const pdfText = context.mock.method(PDFDocument.prototype, 'text');
  const artifacts = new Map<string, { body: Uint8Array; contentType: string }>();
  const requests: { method: string; authorization: string | null }[] = [];
  const agent = mockBlobRequests(context);
  const pool = agent.get(/.*/);
  pool
    .intercept({ path: /.*/, method: 'PUT' })
    .reply(options => {
      const url = new URL(options.path, 'https://blob.vercel-storage.com');
      const headers = new Headers(options.headers as HeadersInit);
      requests.push({ method: options.method, authorization: headers.get('authorization') });
      assert.equal(headers.get('x-vercel-blob-access'), 'private');
      const pathname = url.searchParams.get('pathname')!;
      const body = Buffer.from(options.body as Uint8Array);
      const contentType = headers.get('x-content-type')!;
      artifacts.set(pathname, { body, contentType });
      return {
        statusCode: 200,
        data: {
          url: `https://teststore.private.blob.vercel-storage.com/${pathname}`,
          pathname,
          contentType,
          downloadUrl: '',
          contentDisposition: '',
        },
      };
    })
    .persist();
  pool
    .intercept({ path: /.*/, method: 'GET' })
    .reply(options => {
      const url = new URL(options.path, 'https://teststore.private.blob.vercel-storage.com');
      const headers = new Headers(options.headers as HeadersInit);
      requests.push({ method: options.method, authorization: headers.get('authorization') });
      const artifact = artifacts.get(decodeURIComponent(url.pathname.slice(1)))!;
      return {
        statusCode: 200,
        data: Buffer.from(artifact.body),
        responseOptions: { headers: { 'content-type': artifact.contentType } },
      };
    })
    .persist();
  let current = snapshot;
  context.mock.method(ReportSnapshot, 'findById', async () => current);
  for (const format of ['pdf', 'xlsx'] as const) {
    current = new ReportSnapshot({ ...snapshot.toObject(), format, numberFormat: 'whole-accounting', amountScale: 'thousands' });
    context.mock.method(current, 'save', async () => current);
    const result = await processSnapshot(String(current._id));
    assert.equal(result.status, 'completed', result.errorMessage);
    assert.equal(result.exportSections, undefined);
    const file = await getSnapshotFile(String(result._id), companyId);
    const bytes = Buffer.from(await new Response(file.stream).arrayBuffer());
    assert.equal(bytes.length, result.fileSize);
    if (format === 'pdf') {
      assert.ok(bytes.toString('latin1').startsWith('%PDF'));
      assert.ok(pdfText.mock.calls.some(call => call.arguments[0] === 'Importes expresados en miles de la moneda indicada.'));
      assert.ok(pdfText.mock.calls.some(call => call.arguments[0] === '₡9'));
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
      assert.equal(workbook.worksheets[0].getCell('A1').value, 'Importes expresados en miles de la moneda indicada.');
      assert.equal(workbook.worksheets[0].getCell('B3').value, 'Ana');
      assert.equal(workbook.worksheets[0].getCell('C3').value, 9000.5);
      assert.equal(workbook.worksheets[0].getCell('C3').numFmt, '"₡"#,##0,;("₡"#,##0,)');
    }
  }
  assert.equal(requests.length, 4);
  assert.ok(
    requests.every(request => request.authorization === 'Bearer vercel_blob_rw_teststore_secret')
  );
});

test('validaciones del worker terminan el trabajo fallido en lugar de dejarlo pendiente', async context => {
  const { snapshot } = snapshotFixture();
  snapshot.reportKey = '';
  context.mock.method(ReportSnapshot, 'findById', async () => snapshot);
  let saves = 0;
  context.mock.method(snapshot, 'save', async () => {
    saves += 1;
    return snapshot;
  });
  await processSnapshot(String(snapshot._id));
  assert.equal(snapshot.status, 'failed');
  assert.ok(snapshot.errorMessage);
  assert.equal(snapshot.exportSections, undefined);
  assert.equal(saves, 1);
});

test('la descarga rechaza trabajos pendientes y empresas no autorizadas sin consultar almacenamiento', async context => {
  const { snapshot, companyId } = snapshotFixture();
  context.mock.method(ReportSnapshot, 'findById', async () => snapshot);
  mockBlobRequests(context);
  await assert.rejects(getSnapshotFile(String(snapshot._id), companyId), { status: 409 });
  await assert.rejects(
    getSnapshotFile(String(snapshot._id), String(new mongoose.Types.ObjectId())),
    { status: 403 }
  );
});

test('archivos privados ausentes no provocan un segundo intento público de descarga', async context => {
  useBlobToken(context);
  const { snapshot, companyId } = snapshotFixture();
  snapshot.status = 'completed';
  snapshot.blobPathname = 'report-snapshots/missing.xlsx';
  context.mock.method(ReportSnapshot, 'findById', async () => snapshot);
  const agent = mockBlobRequests(context);
  let requests = 0;
  agent
    .get(/.*/)
    .intercept({ path: /.*/, method: 'GET' })
    .reply(() => {
      requests += 1;
      return { statusCode: 404 };
    });
  await assert.rejects(getSnapshotFile(String(snapshot._id), companyId), { status: 502 });
  assert.equal(requests, 1);
});

test('la cabecera de descarga admite nombres Unicode sin caracteres inválidos en HTTP', () => {
  const headers = new Map();
  const response = {
    type() {
      return this;
    },
    set(name: string, value: string) {
      headers.set(name, value);
      return this;
    },
  };
  express.response.attachment.call(response as unknown as express.Response, 'Clientes ₡ 2026.pdf');
  const disposition = headers.get('Content-Disposition');
  assert.match(disposition, /filename\*=UTF-8''Clientes%20%E2%82%A1%202026.pdf/);
  assert.ok([...disposition].every(character => character.charCodeAt(0) <= 255));
});

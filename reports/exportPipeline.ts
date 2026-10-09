import { getReportStrategy } from './reportRegistry.js';
import { getSnapshotFormatStrategy } from './snapshotRegistry.js';
import type { ReportExecutionResult } from './reportTypes.js';
import type { ReportArtifactFormat, SnapshotFile } from './snapshotTypes.js';
import type { ExportColumn } from './exportFormat.js';

export interface ReportExport {
  body: Buffer;
  contentType: string;
  fileName: string;
  extension: string;
}

function safeFilePart(value: string) {
  return (
    value
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'reporte'
  );
}

const REPORT_NAMES_ES: Record<string, string> = {
  invoices: 'Facturas',
  'total-billing': 'Facturación total',
  'billing-payments-by-customer': 'Facturación y pagos por cliente',
  'customer-list': 'Listado de clientes',
  'accounts-receivable-aging': 'Antigüedad de cuentas por cobrar',
  'customers-without-sales': 'Clientes sin ventas',
  'item-list': 'Listado de artículos',
  'item-costs': 'Costos de artículos',
  'items-without-sales': 'Artículos sin ventas',
};

const COLUMN_NAMES_ES: Record<string, string> = {
  currency: 'Moneda',
  customerName: 'Cliente',
  customer: 'Cliente',
  subtotal: 'Subtotal',
  iva: 'IVA',
  total: 'Total',
  groupValue: 'Grupo',
  name: 'Nombre',
  contact: 'Contacto',
  phone: 'Teléfono',
  email: 'Correo electrónico',
  balance: 'Saldo',
  creditLimit: 'Límite de crédito',
  available: 'Disponible',
};

export async function generateReportFile(
  reportKey: string,
  result: ReportExecutionResult,
  format: ReportArtifactFormat,
  visibleColumns?: string[],
  reportNameOverride?: string,
  lang?: string,
  columnsOverride?: ExportColumn[],
  sectionsOverride?: Array<{
    title: string;
    columns: ExportColumn[];
    rows: Record<string, unknown>[];
    kind?: 'table' | 'comparison';
  }>
): Promise<ReportExport> {
  const definition = getReportStrategy(reportKey, lang).definition;
  const definedColumns = definition.columns ?? [];
  const selected = visibleColumns?.length
    ? definedColumns.filter(column => visibleColumns.includes(column.key))
    : definedColumns;
  // Las columnas numéricas del reporte son importes: se escriben con el símbolo de la moneda de la fila.
  const columns: ExportColumn[] = (selected.length ? selected : definedColumns).map(column => ({
    key: column.key,
    label: column.label,
    ...(column.type === 'number' ? { format: 'currency' as const } : {}),
  }));
  const fallbackColumns =
    columns.length > 0
      ? columns
      : Object.keys((result.data[0] ?? {}) as Record<string, unknown>).map(key => ({
          key,
          label: key,
        }));
  const strategy = getSnapshotFormatStrategy(format, lang);
  const reportName = reportNameOverride?.trim() || REPORT_NAMES_ES[reportKey] || definition.name;
  const localizedColumns = columnsOverride?.length
    ? columnsOverride
    : fallbackColumns.map(column => ({
    ...column,
    label: COLUMN_NAMES_ES[column.key] ?? column.label,
  }));
  const generated: SnapshotFile = await strategy.generate({
    rows: result.data as Record<string, unknown>[],
    columns: localizedColumns,
    fileName: `${safeFilePart(reportName)}.${strategy.format}`,
    reportName,
    filters: result.filters,
    sections: sectionsOverride ?? [
      {
        title: reportName,
        columns: localizedColumns,
        rows: result.data as Record<string, unknown>[],
      },
    ],
  });
  return {
    ...generated,
    fileName: `${safeFilePart(reportName)}.${generated.extension}`,
  };
}

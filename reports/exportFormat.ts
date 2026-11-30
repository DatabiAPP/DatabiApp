// Formato de los importes en los archivos que genera el servidor (Excel, PDF, impresión).
// Mismo criterio que el Client en pantalla y en sus propias descargas: símbolo de la moneda de cada
// fila (CRC → ₡, USD → $) y es-CR.

import {
  currencySymbol,
  excelNumberFormat as baseExcelNumberFormat,
  type ExportValueFormat,
} from '@ikxvxn/databi-sharedtypes';
import type { ReportNumberFormat } from './reportNumberFormat.js';

export {
  currencyCode,
  currencySymbol,
  splitComparisonColumns,
  type ExportValueFormat,
} from '@ikxvxn/databi-sharedtypes';

export interface ExportColumn {
  key: string;
  label: string;
  /** Moneda, número o porcentaje: define cómo se escribe el valor. Sin esto se escribe tal cual. */
  format?: ExportValueFormat;
}

const amountFormatter = new Intl.NumberFormat('es-CR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const wholeFormatter = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 });

export function excelNumberFormat(
  format: ExportValueFormat,
  row: Record<string, unknown>,
  numberFormat?: ReportNumberFormat
): string {
  const base = baseExcelNumberFormat(format, row);
  if (format === 'percent') return base;
  if (numberFormat === 'whole') return base.replace(/\.00$/, '');
  if (numberFormat === 'accounting') return `${base};(${base})`;
  return base;
}

/** Texto de un valor con formato, o `undefined` si no es numérico (se escribe como venga). */
export function formatExportText(
  value: unknown,
  format: ExportValueFormat,
  row: Record<string, unknown>,
  numberFormat?: ReportNumberFormat
): string | undefined {
  if (value === null || value === undefined || value === '') return '';
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return undefined;

  if (format === 'percent') return `${numeric.toFixed(2)}%`;
  const prefix = format === 'currency' ? currencySymbol(row) : '';
  if (numberFormat === 'accounting' && numeric < 0) {
    return `(${prefix}${amountFormatter.format(-numeric)})`;
  }
  const formatter = numberFormat === 'whole' ? wholeFormatter : amountFormatter;
  return `${prefix}${formatter.format(numeric)}`;
}

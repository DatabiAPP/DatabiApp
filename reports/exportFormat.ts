// Formato de los importes en los archivos que genera el servidor (Excel, PDF, impresión).
// Mismo criterio que el Client en pantalla y en sus propias descargas: símbolo de la moneda de cada
// fila (CRC → ₡, USD → $) y es-CR con dos decimales.

import { currencySymbol, type ExportValueFormat } from '@ikxvxn/databi-sharedtypes';

export {
  currencyCode,
  currencySymbol,
  excelNumberFormat,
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

/** Texto de un valor con formato, o `undefined` si no es numérico (se escribe como venga). */
export function formatExportText(
  value: unknown,
  format: ExportValueFormat,
  row: Record<string, unknown>
): string | undefined {
  if (value === null || value === undefined || value === '') return '';
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return undefined;

  if (format === 'percent') return `${numeric.toFixed(2)}%`;
  if (format === 'number') return amountFormatter.format(numeric);
  return `${currencySymbol(row)}${amountFormatter.format(numeric)}`;
}

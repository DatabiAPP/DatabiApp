// Formato de los importes en los archivos que genera el servidor (Excel, PDF, impresión).
// Mismo criterio que el Client en pantalla y en sus propias descargas: símbolo de la moneda de cada
// fila (CRC → ₡, USD → $) y es-CR con dos decimales.

export type ExportValueFormat = 'currency' | 'number' | 'percent';

export interface ExportColumn {
  key: string;
  label: string;
  /** Moneda, número o porcentaje: define cómo se escribe el valor. Sin esto se escribe tal cual. */
  format?: ExportValueFormat;
}

const CURRENCY_SYMBOLS: Record<string, string> = { CRC: '₡', USD: '$' };

const amountFormatter = new Intl.NumberFormat('es-CR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function currencyCode(row: Record<string, unknown>): string {
  return String(row.currency ?? '').trim().toUpperCase();
}

export function currencySymbol(row: Record<string, unknown>): string {
  return CURRENCY_SYMBOLS[currencyCode(row)] ?? '';
}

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

/** Formato de número de Excel: el valor sigue siendo numérico (se puede sumar) pero se ve con símbolo. */
export function excelNumberFormat(format: ExportValueFormat, row: Record<string, unknown>): string {
  if (format === 'percent') return '0.00"%"';
  if (format === 'number') return '#,##0.00';
  const symbol = currencySymbol(row);
  return symbol ? `"${symbol}"#,##0.00` : '#,##0.00';
}
const COMPARISON_METRIC_PREFIX = /^(current|previous|changePercent|change)_/;

// Una comparación con varios años y varios importes es demasiado ancha para una página: se divide en una
// tabla por importe (Subtotal, IVA, Total…) que conserva las columnas de identificación.
export function splitComparisonColumns<T extends { key: string; label: string }>(
  columns: T[]
): Array<{ title?: string; columns: T[] }> {
  const lead = columns.filter((column) => !COMPARISON_METRIC_PREFIX.test(column.key));
  const groups = new Map<string, { title: string; columns: T[] }>();
  columns
    .filter((column) => COMPARISON_METRIC_PREFIX.test(column.key))
    .forEach((column) => {
      const metric = column.key.replace(COMPARISON_METRIC_PREFIX, '').replace(/_\d{4}$/, '');
      const [title, ...rest] = column.label.split(' · ');
      const group = groups.get(metric) ?? { title, columns: [] };
      group.columns.push({ ...column, label: rest.join(' · ') || column.label });
      groups.set(metric, group);
    });
  if (groups.size === 0) return [{ columns }];
  return [...groups.values()].map((group) => ({
    title: group.title,
    columns: [...lead, ...group.columns],
  }));
}
import { getCurrencySymbol } from '@/components/reports/reportCurrencyUtils';

export type ReportExportValueFormat = 'currency' | 'number' | 'percent';

// Mismo formato que se ve en pantalla (es-CR, dos decimales).
const amountFormatter = new Intl.NumberFormat('es-CR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const EXCEL_CURRENCY_SYMBOLS: Record<string, string> = { CRC: '₡', USD: '$' };

function currencyCode(row: Record<string, unknown>): string {
  return String(row.currency ?? '').trim().toUpperCase();
}

/**
 * Texto de un valor con formato (PDF, impresión). Con `useSymbol=false` se antepone el código
 * de la moneda (CRC, USD) en lugar del símbolo, para cuando la fuente no lo puede dibujar.
 */
export function formatExportText(
  value: unknown,
  format: ReportExportValueFormat,
  row: Record<string, unknown>,
  useSymbol = true
): string {
  if (value === null || value === undefined || value === '') return '';
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return String(value);

  if (format === 'percent') return `${numeric.toFixed(2)}%`;
  if (format === 'number') return amountFormatter.format(numeric);

  const symbol = getCurrencySymbol(row.currency);
  const prefix = useSymbol ? symbol : symbol ? `${currencyCode(row)} ` : '';
  return `${prefix}${amountFormatter.format(numeric)}`;
}

/** Formato de número de Excel: el valor sigue siendo numérico (se puede sumar) pero se ve con símbolo. */
export function excelNumberFormat(
  format: ReportExportValueFormat,
  row: Record<string, unknown>
): string {
  if (format === 'percent') return '0.00"%"';
  if (format === 'number') return '#,##0.00';
  const symbol = EXCEL_CURRENCY_SYMBOLS[currencyCode(row)];
  return symbol ? `"${symbol}"#,##0.00` : '#,##0.00';
}

/** ¿Algún valor lleva un símbolo de moneda que la fuente estándar de un PDF no puede dibujar? */
export function needsSymbolFont(
  sections: Array<{
    columns: Array<{ format?: ReportExportValueFormat }>;
    rows: Record<string, unknown>[];
  }>
): boolean {
  return sections.some(
    (section) =>
      section.columns.some((column) => column.format === 'currency') &&
      section.rows.some((row) => getCurrencySymbol(row.currency) !== '')
  );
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
import { getCurrencySymbol } from '@/components/reports/reportCurrencyUtils';
import {
  currencyCode,
  type ExportValueFormat as ReportExportValueFormat,
} from '@ikxvxn/databi-sharedtypes';

export {
  excelNumberFormat,
  splitComparisonColumns,
  type ExportValueFormat as ReportExportValueFormat,
} from '@ikxvxn/databi-sharedtypes';

// Mismo formato que se ve en pantalla (es-CR, dos decimales).
const amountFormatter = new Intl.NumberFormat('es-CR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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

import { getCurrencySymbol } from "./currencies";

export type ExportValueFormat = "currency" | "number" | "percent";

export function currencyCode(row: Record<string, unknown>): string {
  return String(row.currency ?? "")
    .trim()
    .toUpperCase();
}

export function currencySymbol(row: Record<string, unknown>): string {
  return getCurrencySymbol(row.currency);
}

/** Formato de número de Excel: el valor sigue siendo numérico (se puede sumar) pero se ve con símbolo. */
export function excelNumberFormat(format: ExportValueFormat, row: Record<string, unknown>): string {
  if (format === "percent") return '0.00"%"';
  if (format === "number") return "#,##0.00";
  const symbol = currencySymbol(row);
  return symbol ? `"${symbol}"#,##0.00` : "#,##0.00";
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
      const metric = column.key.replace(COMPARISON_METRIC_PREFIX, "").replace(/_\d{4}$/, "");
      const [title, ...rest] = column.label.split(" · ");
      const group = groups.get(metric) ?? { title, columns: [] };
      group.columns.push({ ...column, label: rest.join(" · ") || column.label });
      groups.set(metric, group);
    });
  if (groups.size === 0) return [{ columns }];
  return [...groups.values()].map((group) => ({
    title: group.title,
    columns: [...lead, ...group.columns],
  }));
}

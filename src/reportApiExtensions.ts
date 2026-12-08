import {
  billingDocuments,
  billingReportKeys,
  currencyDefinitions,
  normalizeCurrencyCode,
  reportColumnKeys,
  type ReportAliasDefinition,
} from "@ikxvxn/databi-sharedtypes-base";

export type ExportValueFormat = "currency" | "number" | "percent";
export type ReportHomeCurrencyReason = "missing-data" | "unsupported" | "invalid-data";

export interface ReportHomeCurrencyValues {
  currency: string;
  values: Record<string, string | null>;
  reasons?: Record<string, ReportHomeCurrencyReason>;
}

export interface ReportHomeCurrencyRow {
  _homeCurrency?: ReportHomeCurrencyValues;
}

export interface ReportTextCatalog {
  consolidatedHomeCurrency: string;
  consolidatedHomeCurrencyApproximate: string;
  consolidatedHomeCurrencyApproximateCalculation: (formula: string) => string;
  consolidatedHomeCurrencyCalculation: string;
  unavailableAmount: string;
  columnLabels: Record<string, string>;
  reportAliases: Record<string, ReportAliasDefinition>;
}

declare module "@ikxvxn/databi-sharedtypes-base" {
  interface ReportAliasDefinition {
    columnDescriptions?: Record<string, string>;
  }

  interface ReportColumnDefinition {
    format?: ExportValueFormat;
    defaultVisible?: boolean;
  }

  interface ReportSummary {
    homeCurrency?: ReportHomeCurrencyValues;
  }
}

const invoiceTotalFormula = "Σ({subtotal} + {iva})";

const esReportTexts: ReportTextCatalog = {
  consolidatedHomeCurrency: "Total consolidado en CRC",
  consolidatedHomeCurrencyApproximate: "Total consolidado en CRC (aproximado)",
  consolidatedHomeCurrencyApproximateCalculation: formula => `${formula} − Σ(Excluidos)`,
  consolidatedHomeCurrencyCalculation: "Σ(Importe CRC) + Σ(Importe USD × Tipo de cambio)",
  unavailableAmount: "No disponible",
  columnLabels: {
    [reportColumnKeys.date]: "Fecha",
    [reportColumnKeys.number]: "Número",
    [reportColumnKeys.customer]: "Cliente",
    [reportColumnKeys.customerName]: "Cliente",
    [reportColumnKeys.subtotal]: "Subtotal",
    [reportColumnKeys.tax]: "IVA",
    [reportColumnKeys.total]: "Total",
    [reportColumnKeys.netSales]: "Ventas netas",
    [billingDocuments.invoice.amountField]: "Facturas",
    [billingDocuments.creditMemo.amountField]: "Notas de Crédito",
    [billingDocuments.salesReceipt.amountField]: "Recibos de Venta",
  },
  reportAliases: {
    [billingReportKeys.invoices]: {
      name: "Facturas",
      columns: {
        [reportColumnKeys.customerName]: "Cliente",
        [reportColumnKeys.subtotal]: "Subtotal",
        [reportColumnKeys.tax]: "IVA",
        [reportColumnKeys.total]: "Total",
      },
      columnDescriptions: {
        [reportColumnKeys.total]: invoiceTotalFormula,
      },
    },
    [billingReportKeys.billing]: {
      name: "Facturación total",
      columns: {
        [reportColumnKeys.date]: "Fecha",
        [reportColumnKeys.number]: "Número",
        [reportColumnKeys.customer]: "Cliente",
        [reportColumnKeys.subtotal]: "Subtotal",
        [reportColumnKeys.tax]: "Notas de crédito",
        [reportColumnKeys.total]: "Total",
      },
      formulaOperands: {
        [billingDocuments.invoice.amountField]: "Facturas",
        [billingDocuments.creditMemo.amountField]: "Notas de Crédito",
      },
      aggregateColumns: [reportColumnKeys.tax],
    },
    [billingReportKeys.sales]: {
      name: "Ventas netas",
      columns: {
        [reportColumnKeys.date]: "Fecha",
        [billingDocuments.invoice.amountField]: "Facturas",
        [billingDocuments.salesReceipt.amountField]: "Recibos de venta",
        [billingDocuments.creditMemo.amountField]: "Notas de crédito",
        [reportColumnKeys.netSales]: "Ventas netas",
      },
      aggregateColumns: [
        billingDocuments.invoice.amountField,
        billingDocuments.salesReceipt.amountField,
        billingDocuments.creditMemo.amountField,
      ],
    },
    "billing-payments-by-customer": {
      name: "Facturación y pagos por cliente",
      columns: {
        customer: "Cliente",
        totalBilling: "Monto facturado",
        paymentsReceived: "Monto pagado",
        paymentRelationPercentage: "Tasa pagos",
      },
      columnDescriptions: {
        totalBilling: "Σ({totalBilling})",
        paymentsReceived: "Σ({paymentsReceived})",
        paymentRelationPercentage:
          "{totalBilling} > 0 ⇒ ({paymentsReceived} ÷ {totalBilling}) × 100; {totalBilling} ≤ 0 ⇒ 0",
      },
    },
    "customer-list": {
      name: "Listado de clientes",
      columns: {
        groupValue: "Grupo",
        alias: "Alias",
        name: "Nombre",
        contact: "Contacto",
        phone: "Teléfono",
        email: "Correo electrónico",
        balance: "Saldo",
        creditLimit: "Límite de Crédito",
        available: "Disponible",
      },
      columnDescriptions: {
        available: "{creditLimit} - {balance}",
      },
    },
    "accounts-receivable-aging": {
      name: "Antigüedad de cuentas por cobrar",
      columns: {
        customer: "Cliente",
        invoices: "Facturas",
        totalAmount: "Monto total",
        totalPayments: "Pagos totales",
        totalBalance: "Saldo total",
      },
      columnDescriptions: {
        totalBalance: "Σ({totalAmount}) - Σ({totalPayments})",
      },
    },
    "customers-without-sales": {
      name: "Clientes sin ventas",
      columns: {
        alias: "Alias",
        customerName: "Cliente",
        executive: "Ejecutivo",
        lastPurchaseDate: "Última compra",
        lastPurchaseAmount: "Monto última compra",
      },
    },
    "item-list": {
      name: "Listado de artículos",
      columns: {
        code: "Código Articulo",
        salesDescription: "Descripción de Venta",
        availableQuantity: "Cantidad en Inventario",
        price: "Precio de Venta",
        suggestedPrice: "Precio Público",
        iva: "IVA",
      },
    },
    "item-costs": {
      name: "Costos de artículos",
      columns: {
        code: "Código",
        salesDescription: "Descripción de venta",
        availableQuantity: "Cantidad disponible",
        cost: "Costo",
        inventoryValue: "Valor de inventario",
      },
    },
    "items-without-sales": {
      name: "Artículos sin ventas",
      columns: {
        code: "Código",
        description: "Descripción",
        lastSaleDate: "Fecha última venta",
        lastSaleQuantity: "Cantidad última venta",
        lastPurchaseDate: "Fecha última compra",
        lastPurchaseQuantity: "Cantidad última compra",
      },
    },
  },
};

const reasonRank: Record<ReportHomeCurrencyReason, number> = {
  "missing-data": 1,
  unsupported: 2,
  "invalid-data": 3,
};

function canonicalDecimal(value: unknown): string | undefined {
  const text =
    typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  if (!text || text.length > 128) return undefined;
  const match = /^(-?)(\d+)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) return undefined;

  const exponent = Number(match[4] ?? 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 128) return undefined;
  const digits = match[2] + (match[3] ?? "");
  const point = match[2].length + exponent;
  const integer = (
    point <= 0 ? "0" : digits.slice(0, point) + "0".repeat(Math.max(0, point - digits.length))
  ).replace(/^0+(?=\d)/, "");
  const fraction = (point <= 0 ? "0".repeat(-point) + digits : digits.slice(point)).replace(/0+$/, "");
  const sign = match[1] && (integer !== "0" || fraction) ? "-" : "";
  const result = sign + integer + (fraction ? "." + fraction : "");
  return fraction.length > 30 || result.length > 128 ? undefined : result;
}

function decimalParts(value: string): { coefficient: bigint; scale: number } {
  const negative = value.startsWith("-");
  const unsigned = negative ? value.slice(1) : value;
  const [integer, fraction = ""] = unsigned.split(".");
  const digits = `${integer}${fraction}`;
  const coefficient = BigInt(`${negative ? "-" : ""}${digits}`);
  return { coefficient, scale: fraction.length };
}

function formatDecimal(coefficient: bigint, scale: number): string {
  const negative = coefficient < 0n;
  const digits = (negative ? -coefficient : coefficient).toString().padStart(scale + 1, "0");
  const integer = scale ? digits.slice(0, -scale) : digits;
  const fraction = scale ? digits.slice(-scale).replace(/0+$/, "") : "";
  return `${negative ? "-" : ""}${integer}${fraction ? `.${fraction}` : ""}`;
}

export function sumReportHomeCurrencyRows(
  rows: readonly ReportHomeCurrencyRow[]
): ReportHomeCurrencyValues | undefined {
  const entries = rows.flatMap(row => (row._homeCurrency ? [row._homeCurrency] : []));
  if (entries.length === 0) return undefined;

  const currency = entries[0].currency;
  const keys = new Set(entries.flatMap(entry => Object.keys(entry.values)));
  const values: Record<string, string | null> = {};
  const reasons: Record<string, ReportHomeCurrencyReason> = {};

  for (const key of keys) {
    let coefficient = 0n;
    let scale = 0;
    let hasValue = false;
    let highestReasonRank = 0;
    let highestReason: ReportHomeCurrencyReason | undefined;

    const recordReason = (reason: ReportHomeCurrencyReason) => {
      if (reasonRank[reason] > highestReasonRank) {
        highestReasonRank = reasonRank[reason];
        highestReason = reason;
      }
    };

    for (const entry of entries) {
      const value = entry.values[key];
      if (value === undefined) continue;
      if (entry.currency !== currency) {
        recordReason("unsupported");
        continue;
      }
      if (value === null) {
        recordReason(entry.reasons?.[key] ?? "missing-data");
        continue;
      }

      const normalized = canonicalDecimal(value);
      if (normalized === undefined) {
        recordReason("invalid-data");
        continue;
      }
      const parts = decimalParts(normalized);
      const nextScale = Math.max(scale, parts.scale);
      coefficient =
        coefficient * 10n ** BigInt(nextScale - scale) +
        parts.coefficient * 10n ** BigInt(nextScale - parts.scale);
      scale = nextScale;
      hasValue = true;
      if (entry.reasons?.[key]) recordReason(entry.reasons[key]);
    }

    values[key] = hasValue ? formatDecimal(coefficient, scale) : null;
    if (highestReason) reasons[key] = highestReason;
  }

  return {
    currency,
    values,
    ...(Object.keys(reasons).length ? { reasons } : {}),
  };
}

export function getReportTexts(_locale: string = "es"): ReportTextCatalog {
  return esReportTexts;
}

export function currencyCode(row: Record<string, unknown>): string | undefined {
  return normalizeCurrencyCode(row.currency);
}

export function getCurrencySymbol(value: unknown): string {
  const code = normalizeCurrencyCode(value);
  return currencyDefinitions.find(currency => currency.code === code)?.symbol ?? "";
}

export function currencySymbol(row: Record<string, unknown>): string {
  return getCurrencySymbol(row.currency);
}

export function excelNumberFormat(
  format: ExportValueFormat,
  row: Record<string, unknown>
): string {
  if (format === "percent") return '0.00"%"';
  if (format === "number") return "#,##0.00";
  const symbol = currencySymbol(row);
  return symbol ? `"${symbol}"#,##0.00` : "#,##0.00";
}

export interface ComparisonColumnGroup<TColumn extends { key: string; label: string }> {
  title: string;
  columns: TColumn[];
}

export function splitComparisonColumns<TColumn extends { key: string; label: string }>(
  columns: readonly TColumn[]
): ComparisonColumnGroup<TColumn>[] {
  const metricPattern = /^(current|previous|changePercent|change)_(.+)$/;
  const grouped = new Map<string, ComparisonColumnGroup<TColumn>>();
  const identifiers = columns.filter(column => !metricPattern.test(column.key));

  for (const column of columns) {
    const match = metricPattern.exec(column.key);
    if (!match) continue;

    const [, kind, keyedMetric] = match;
    const yearMatch = /^(.*)_(\d{4})$/.exec(keyedMetric);
    const metric = yearMatch?.[1] ?? keyedMetric;
    const year = yearMatch?.[2];
    const labelParts = column.label.split(" · ");
    const title = labelParts.length > 1 ? labelParts[0] : metric;
    const sourceLabel = labelParts.length > 1 ? labelParts.slice(1).join(" · ") : "";
    const label =
      sourceLabel ||
      (kind === "current"
        ? "Actual"
        : kind === "previous"
          ? year ?? "Anterior"
          : kind === "changePercent"
            ? year
              ? `% ${year}`
              : "%"
            : year
              ? `Cambio ${year}`
              : "Cambio");
    const group = grouped.get(metric) ?? { title, columns: [...identifiers] };
    group.columns.push({ ...column, label });
    grouped.set(metric, group);
  }

  return grouped.size ? [...grouped.values()] : [{ title: "", columns: [...columns] }];
}

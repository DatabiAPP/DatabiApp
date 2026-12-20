import {
  billingDocuments,
  billingReportKeys,
  currencyDefinitions,
  normalizeCurrencyCode,
  reportColumnKeys,
  type ReportAliasDefinition,
} from "@ikxvxn/databi-sharedtypes-base";
import { sumReportHomeCurrencyRows } from "./reports";
import type { ReportHomeCurrencyValues } from "./reports";

export { sumReportHomeCurrencyRows };
export type {
  ReportHomeCurrencyReason,
  ReportHomeCurrencyRow,
  ReportHomeCurrencyValues,
} from "./reports";

export type ExportValueFormat = "currency" | "number" | "percent";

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
  consolidatedHomeCurrencyApproximateCalculation: (formula) => `${formula} − Σ(Excluidos)`,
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
    [reportColumnKeys.netSales]: "Monto Venta",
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
      name: "Ventas por cliente",
      columns: {
        [reportColumnKeys.currency]: "Moneda",
        [reportColumnKeys.customerName]: "Cliente",
        [reportColumnKeys.netSales]: "Monto Venta",
      },
      formulaOperands: {
        [`${billingDocuments.invoice.tableName}.${billingDocuments.invoice.amountField}`]:
          "Facturas",
        [`${billingDocuments.salesReceipt.tableName}.${billingDocuments.salesReceipt.amountField}`]:
          "Recibos de venta",
        [`${billingDocuments.creditMemo.tableName}.${billingDocuments.creditMemo.amountField}`]:
          "Notas de crédito",
        "Invoice.Subtotal": "Subtotal de facturas",
        "SalesReceipt.Subtotal": "Subtotal de recibos de venta",
        "CreditMemo.Subtotal": "Subtotal de notas de crédito",
      },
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

export function getReportTexts(_locale: string = "es"): ReportTextCatalog {
  return esReportTexts;
}

export function currencyCode(row: Record<string, unknown>): string | undefined {
  return normalizeCurrencyCode(row.currency);
}

export function getCurrencySymbol(value: unknown): string {
  const code = normalizeCurrencyCode(value);
  return currencyDefinitions.find((currency) => currency.code === code)?.symbol ?? "";
}

export function currencySymbol(row: Record<string, unknown>): string {
  return getCurrencySymbol(row.currency);
}

export function excelNumberFormat(format: ExportValueFormat, row: Record<string, unknown>): string {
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
  const identifiers = columns.filter((column) => !metricPattern.test(column.key));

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
          ? (year ?? "Anterior")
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

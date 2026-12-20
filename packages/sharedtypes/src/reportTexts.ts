import { billingDocuments } from "./indicators";
import { billingReportKeys, reportColumnKeys, type ReportAliasDefinition } from "./reports";

const reportAliases = {
  [billingReportKeys.invoices]: {
    name: "Facturas",
    columns: {
      [reportColumnKeys.customerName]: "Cliente",
      [reportColumnKeys.subtotal]: "Subtotal",
      [reportColumnKeys.tax]: "IVA",
      [reportColumnKeys.total]: "Total",
    },
    columnDescriptions: {
      [reportColumnKeys.total]: "Σ({subtotal} + {iva})",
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
      totalBilling: "Facturación total",
      paymentsReceived: "Pagos recibidos",
      paymentRelationPercentage: "Relación de pagos (%)",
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
    },
  },
  "item-list": {
    name: "Listado de artículos",
    columns: {
      code: "Código",
      salesDescription: "Descripción de venta",
      availableQuantity: "Cantidad disponible",
      price: "Precio",
      suggestedPrice: "Precio sugerido",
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
    columns: { code: "Código", description: "Descripción", lastSaleDate: "Última venta" },
  },
} satisfies Record<string, ReportAliasDefinition>;

const es = {
  consolidatedHomeCurrency: "Total consolidado en CRC",
  consolidatedHomeCurrencyApproximate: "Total consolidado en CRC (aproximado)",
  consolidatedHomeCurrencyApproximateCalculation: (formula: string) => `${formula} − Σ(Excluidos)`,
  consolidatedHomeCurrencyCalculation: "Σ(Importe CRC) + Σ(Importe USD × Tipo de cambio)",
  unavailableAmount: "No disponible",
  columnLabels: {
    ...reportAliases[billingReportKeys.invoices].columns,
    [reportColumnKeys.date]:
      reportAliases[billingReportKeys.billing].columns[reportColumnKeys.date],
    [reportColumnKeys.number]:
      reportAliases[billingReportKeys.billing].columns[reportColumnKeys.number],
    [reportColumnKeys.customer]:
      reportAliases[billingReportKeys.billing].columns[reportColumnKeys.customer],
    [reportColumnKeys.netSales]:
      reportAliases[billingReportKeys.sales].columns[reportColumnKeys.netSales],
    totalPayments: reportAliases["accounts-receivable-aging"].columns.totalPayments,
    ...reportAliases[billingReportKeys.billing].formulaOperands,
    [billingDocuments.salesReceipt.amountField]:
      reportAliases[billingReportKeys.sales].columns[billingDocuments.salesReceipt.amountField],
  },
  reportAliases,
};

const reportTextsByLang = { es };

/** Vocabulario compartido; cada entorno conserva su punto de acceso i18n. */
export function getReportTexts(lang?: string) {
  return reportTextsByLang[lang as keyof typeof reportTextsByLang] ?? reportTextsByLang.es;
}

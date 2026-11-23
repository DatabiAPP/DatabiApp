import type { LogicalRuleExpression } from "./logicalRule";

/** Identificadores fisicos compartidos; sus etiquetas se resuelven en tableAliases. */
export const billingSourceFields = {
  date: "TxnDate",
  currencyName: "CurrencyName",
  currencyId: "CurrencyId",
  subtotal: "Subtotal",
  tax: "SalesTaxTotal",
  totalAmount: "TotalAmount",
  customer: "CustomerName",
} as const;

/** Describe cada documento, su parametro calculado y la formula por registro. */
export const billingDocuments = {
  invoice: {
    tableName: "Invoice",
    amountField: "invoiceBilling",
    expression: `${billingSourceFields.subtotal} + ${billingSourceFields.tax}`,
  },
  creditMemo: {
    tableName: "CreditMemo",
    amountField: "creditMemoBilling",
    expression: `${billingSourceFields.subtotal} + ${billingSourceFields.tax}`,
  },
  salesReceipt: {
    tableName: "SalesReceipt",
    amountField: "salesReceiptBilling",
    expression: billingSourceFields.totalAmount,
  },
} as const;

/** Formulas por tabla para defaults; no ejecuta consultas ni modifica datos. */
export const documentBillingExpressions: Record<string, LogicalRuleExpression> = Object.fromEntries(
  Object.values(billingDocuments).map((document) => [document.tableName, document.expression])
);

/** Construye una referencia agregada canonica a un campo de una tabla. */
export function sumReportField(tableName: string, fieldName: string): LogicalRuleExpression {
  return `sum(${tableName}.${fieldName})`;
}

const invoice = sumReportField(
  billingDocuments.invoice.tableName,
  billingDocuments.invoice.amountField
);
const creditMemo = sumReportField(
  billingDocuments.creditMemo.tableName,
  billingDocuments.creditMemo.amountField
);
const salesReceipt = sumReportField(
  billingDocuments.salesReceipt.tableName,
  billingDocuments.salesReceipt.amountField
);

/** Composites entre documentos; el servidor valida y compila estas expresiones. */
export const indicatorExpressions = {
  billing: `${invoice} - ${creditMemo}`,
  netSales: `${invoice} + ${salesReceipt} - ${creditMemo}`,
} as const;

export type IndicatorKey = keyof typeof indicatorExpressions;

export interface BillingTotalsByCurrency {
  invoiceBilling: number;
  creditMemoBilling: number;
  totalBilling: number;
}

export interface NetSalesTotalsByCurrency {
  invoiceBilling: number;
  salesReceiptBilling: number;
  creditMemoBilling: number;
  netSales: number;
}

import type { LogicalRuleExpression } from './logicalRule';

export const documentBillingExpressions: Record<string, LogicalRuleExpression> = {
  Invoice: 'Subtotal + SalesTaxTotal',
  CreditMemo: 'Subtotal + SalesTaxTotal',
  SalesReceipt: 'TotalAmount',
};

export const indicatorExpressions = {
  billing: 'sum(Invoice.invoiceBilling) - sum(CreditMemo.creditMemoBilling)',
  netSales:
    'sum(Invoice.invoiceBilling) + sum(SalesReceipt.salesReceiptBilling) - sum(CreditMemo.creditMemoBilling)',
} as const;

export type IndicatorKey = keyof typeof indicatorExpressions;
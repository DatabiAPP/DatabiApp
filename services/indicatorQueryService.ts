import {
  documentBillingExpressions,
  indicatorExpressions,
  type IExternalDb,
} from '@ikxvxn/databi-sharedtypes';
import { getReportDynamicModel } from '../reports/reportModelUtils.js';
import { normalizeCurrency } from '../reports/currency.js';
import {
  type AggregateRuleExpression,
  compileAggregateLogicalRule,
  compileLogicalRule,
} from '../utils/logicalRuleCompiler.js';
import type mongoose from 'mongoose';

export interface IndicatorAggregateRow {
  currency: string;
  amount: number;
}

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

function getDocumentExpression(tableName: string, fieldName: string) {
  const formula = documentBillingExpressions[tableName];
  if (
    !formula ||
    !['invoiceBilling', 'creditMemoBilling', 'salesReceiptBilling'].includes(fieldName)
  ) {
    throw new Error(`No existe una expresión de monto para ${tableName}.${fieldName}`);
  }
  return compileLogicalRule(formula, { databaseId: tableName, tableName });
}

async function sumTable(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  tableName: string,
  fieldName: string,
  startDate: Date,
  endExclusive: Date
): Promise<IndicatorAggregateRow[]> {
  const table = externalDb.tables?.find(candidate => candidate.name === tableName);
  if (!table) return [];
  const model = getReportDynamicModel(externalDb, tenantConnection, table);
  const amountExpression = getDocumentExpression(tableName, fieldName);

  return model
    .aggregate<IndicatorAggregateRow>([
      { $match: { TxnDate: { $gte: startDate, $lt: endExclusive } } },
      {
        $group: {
          _id: { $ifNull: ['$CurrencyName', '$CurrencyId'] },
          amount: { $sum: amountExpression },
        },
      },
      { $project: { _id: 0, currency: '$_id', amount: 1 } },
    ])
    .exec();
}

function collectSums(
  node: AggregateRuleExpression,
  output: Array<{ tableName: string; fieldName: string }>
): void {
  if (typeof node === 'number') return;
  if (node.kind === 'sum') {
    output.push({ tableName: node.tableName, fieldName: node.fieldName });
    return;
  }
  if (node.kind === 'unary') {
    collectSums(node.argument, output);
    return;
  }
  collectSums(node.left, output);
  collectSums(node.right, output);
}

async function queryIndicatorSums(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  expression: string,
  lang?: string
): Promise<Record<string, Record<string, number>>> {
  const plan = compileAggregateLogicalRule(expression);
  const sums: Array<{ tableName: string; fieldName: string }> = [];
  collectSums(plan, sums);

  const rows = await Promise.all(
    externalDbs.flatMap(externalDb =>
      sums.map(async sum => ({
        tableName: sum.tableName,
        rows: await sumTable(
          externalDb,
          tenantConnection,
          sum.tableName,
          sum.fieldName,
          startDate,
          endExclusive
        ),
      }))
    )
  );

  const totals: Record<string, Record<string, number>> = {};
  for (const result of rows) {
    for (const row of result.rows) {
      const currency = normalizeCurrency(row.currency, lang);
      const total = (totals[currency] ??= {});
      total[result.tableName] = (total[result.tableName] ?? 0) + (Number(row.amount) || 0);
    }
  }
  return totals;
}

export async function queryBillingTotals(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  lang?: string
): Promise<Record<string, BillingTotalsByCurrency>> {
  const sums = await queryIndicatorSums(
    externalDbs,
    tenantConnection,
    startDate,
    endExclusive,
    indicatorExpressions.billing,
    lang
  );
  return Object.fromEntries(
    Object.entries(sums).map(([currency, values]) => [currency, {
      invoiceBilling: values.Invoice ?? 0,
      creditMemoBilling: values.CreditMemo ?? 0,
      totalBilling: (values.Invoice ?? 0) - (values.CreditMemo ?? 0),
    }])
  );
}

export async function queryNetSalesTotals(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  lang?: string
): Promise<Record<string, NetSalesTotalsByCurrency>> {
  const sums = await queryIndicatorSums(
    externalDbs,
    tenantConnection,
    startDate,
    endExclusive,
    indicatorExpressions.netSales,
    lang
  );
  return Object.fromEntries(
    Object.entries(sums).map(([currency, values]) => [currency, {
      invoiceBilling: values.Invoice ?? 0,
      salesReceiptBilling: values.SalesReceipt ?? 0,
      creditMemoBilling: values.CreditMemo ?? 0,
      netSales: (values.Invoice ?? 0) + (values.SalesReceipt ?? 0) - (values.CreditMemo ?? 0),
    }])
  );
}
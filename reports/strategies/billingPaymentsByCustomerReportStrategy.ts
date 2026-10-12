import type { ITable } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadReportLogicalRules,
  queryReportAvailableYears,
} from '../reportModelUtils.js';
import { buildCurrencyNormalizationExpression } from '../currency.js';
import { compileCalculatedField } from '../../utils/logicalRuleCompiler.js';

export interface BillingPaymentsByCustomerFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface BillingPaymentsByCustomerRow {
  customer: string;
  currency: string;
  totalBilling: number;
  paymentsReceived: number;
  paymentRelationPercentage: number;
}

interface CustomerAmountRow {
  customer: string;
  currency: string;
  amount: number;
}

const paymentTableCandidates = ['ReceivePayment', 'Payment', 'CustomerPayment'];
const paymentDateCandidates = ['TxnDate', 'PaymentDate', 'Date'];
const paymentCustomerCandidates = ['CustomerName', 'Customer', 'CustomerRef'];
const paymentAmountCandidates = [
  'TotalAmt',
  'TotalAmount',
  'Amount',
  'PaymentAmount',
  'ReceivedAmount',
];
const paymentCurrencyCandidates = ['CurrencyName', 'CurrencyCode', 'CurrencyId'];

function findConfiguredField(table: ITable, candidates: string[]): string | undefined {
  return table.params?.find(param => candidates.includes(param.name))?.name;
}

const billingPaymentsByCustomerReportStrategy: ReportStrategy<
  BillingPaymentsByCustomerFilters,
  BillingPaymentsByCustomerRow
> = {
  definition: {
    key: 'billing-payments-by-customer',
    name: 'billing-payments-by-customer',
    endpoint: '/reports/billing-payments-by-customer/run',
    requiredSourceTable: 'Invoice',
    parameterTables: ['Invoice'],
    columns: [
      { key: 'customer', label: 'Customer' },
      { key: 'totalBilling', label: 'Total billing', type: 'number' },
      { key: 'paymentsReceived', label: 'Payments received', type: 'number' },
      {
        key: 'paymentRelationPercentage',
        label: 'Payment relation',
        type: 'number',
      },
    ],
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  },

  validateFilters(filters, lang) {
    return validateDateRangeFilters(filters, lang);
  },

  getAvailableComparisonYears(filters, context) {
    return queryReportAvailableYears(
      [context.externalDb],
      context.tenantConnection,
      ['Invoice'],
      filters,
      context.lang
    );
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const invoiceTable = getTableOrThrow(context.externalDb, 'Invoice', context.lang);
    const paymentTable = paymentTableCandidates
      .map(tableName => context.externalDb.tables.find(table => table.name === tableName))
      .find(Boolean);

    assertOrThrow(paymentTable, 404, t.REPORT_PAYMENT_TABLE_NOT_FOUND);

    const invoiceModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      invoiceTable
    );
    const rules = (await loadReportLogicalRules([context.externalDb], ['Invoice']))
      .get(String(context.externalDb._id))!
      .get('Invoice')!;
    const paymentModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      paymentTable
    );
    const paymentDateField = findConfiguredField(paymentTable, paymentDateCandidates);
    const paymentCustomerField = findConfiguredField(paymentTable, paymentCustomerCandidates);
    const paymentAmountField = findConfiguredField(paymentTable, paymentAmountCandidates);
    const paymentCurrencyField = findConfiguredField(paymentTable, paymentCurrencyCandidates);

    assertOrThrow(
      paymentDateField && paymentCustomerField && paymentAmountField,
      500,
      t.REPORT_PAYMENT_FIELDS_NOT_CONFIGURED
    );

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const [billingRows, paymentRows] = await Promise.all([
      invoiceModel
        .aggregate<CustomerAmountRow>([
          { $match: { TxnDate: { $gte: startDate, $lt: endExclusive } } },
          {
            $group: {
              _id: {
                customer: { $ifNull: ['$CustomerName', 'Sin cliente'] },
                currency: buildCurrencyNormalizationExpression(
                  { $ifNull: ['$CurrencyName', '$CurrencyId'] },
                  context.lang
                ),
              },
              amount: {
                $sum: compileCalculatedField('invoiceBilling', rules, {
                  databaseId: String(context.externalDb._id),
                  tableName: 'Invoice',
                }),
              },
            },
          },
          {
            $project: {
              _id: 0,
              customer: '$_id.customer',
              currency: '$_id.currency',
              amount: 1,
            },
          },
        ])
        .exec(),
      paymentModel
        .aggregate<CustomerAmountRow>([
          { $match: { [paymentDateField]: { $gte: startDate, $lt: endExclusive } } },
          {
            $group: {
              _id: {
                customer: { $ifNull: [`$${paymentCustomerField}`, 'Sin cliente'] },
                currency: buildCurrencyNormalizationExpression(
                  paymentCurrencyField
                    ? { $ifNull: [`$${paymentCurrencyField}`, `$CurrencyId`] }
                    : { $literal: null },
                  context.lang
                ),
              },
              amount: {
                $sum: compileCalculatedField(paymentAmountField, new Map(), {
                  databaseId: String(context.externalDb._id),
                  tableName: paymentTable.name,
                }),
              },
            },
          },
          {
            $project: {
              _id: 0,
              customer: '$_id.customer',
              currency: '$_id.currency',
              amount: 1,
            },
          },
        ])
        .exec(),
    ]);

    const paymentsByCustomer = new Map(
      paymentRows.map(row => [JSON.stringify([row.customer, row.currency]), row.amount])
    );
    const data = billingRows.map(row => {
      const currency = row.currency;
      const paymentsReceived =
        paymentsByCustomer.get(JSON.stringify([row.customer, currency])) ?? 0;
      return {
        customer: row.customer,
        currency,
        totalBilling: row.amount,
        paymentsReceived,
        paymentRelationPercentage: row.amount > 0 ? (paymentsReceived / row.amount) * 100 : 0,
      };
    });

    return { report: this.definition.key, filters, data };
  },
};

export default billingPaymentsByCustomerReportStrategy;

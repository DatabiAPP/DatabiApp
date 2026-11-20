import type { ITable, ReportHomeCurrencyValues } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../reportTableUtils.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadReportLogicalRules,
  loadCustomerConsolidationMap,
  queryReportAvailableYears,
  resolveCustomerConsolidation,
} from '../reportModelUtils.js';
import { buildCurrencyNormalizationExpression } from '../currency.js';
import { compileCalculatedField } from '../../utils/logicalRuleCompiler.js';
import { quickBooksDesktopBillingSourceFields } from '../origins/quickbooksDesktop/sourceFields.js';
import {
  buildQuickBooksHomeCurrencyFields,
  quickBooksAmountCompilation,
} from '../origins/quickbooksDesktop/homeCurrency.js';
import {
  buildHomeCurrencyGroupFields,
  buildHomeCurrencyProjection,
  normalizeReportHomeCurrencyValues,
} from '../homeCurrency.js';

export interface BillingPaymentsByCustomerFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface BillingPaymentsByCustomerRow {
  customer: string;
  consolidatedCustomer: string | null;
  currency: string;
  totalBilling: number;
  paymentsReceived: number;
  paymentRelationPercentage: number;
  _homeCurrency?: ReportHomeCurrencyValues;
}

interface CustomerAmountRow {
  _homeCurrency: ReportHomeCurrencyValues;
  customerId: string | null;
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
      { key: 'totalBilling', label: 'Total billing', type: 'number', format: 'currency' },
      { key: 'paymentsReceived', label: 'Payments received', type: 'number', format: 'currency' },
      {
        key: 'paymentRelationPercentage',
        label: 'Payment relation',
        type: 'number',
        format: 'percent',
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
      quickBooksDesktopBillingSourceFields,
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
    const customerConsolidation = await loadCustomerConsolidationMap(
      context.externalDb,
      context.tenantConnection
    );

    assertOrThrow(
      paymentDateField && paymentCustomerField && paymentAmountField,
      500,
      t.REPORT_PAYMENT_FIELDS_NOT_CONFIGURED
    );

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const invoiceAmount = compileCalculatedField('invoiceBilling', rules, {
      databaseId: String(context.externalDb._id),
      tableName: 'Invoice',
      ...quickBooksAmountCompilation,
    });
    const paymentAmount = compileCalculatedField(paymentAmountField, new Map(), {
      databaseId: String(context.externalDb._id),
      tableName: paymentTable.name,
      ...quickBooksAmountCompilation,
    });
    const [billingRows, paymentRows] = await Promise.all([
      invoiceModel
        .aggregate<CustomerAmountRow>([
          { $match: { TxnDate: { $gte: startDate, $lt: endExclusive } } },
          ...buildQuickBooksHomeCurrencyFields(
            'Invoice',
            {
              totalBilling: invoiceAmount,
            },
            context.lang
          ).map(fields => ({ $addFields: fields })),
          {
            $group: {
              _id: {
                customerId: '$CustomerId',
                customer: { $ifNull: ['$CustomerName', 'Sin cliente'] },
                currency: buildCurrencyNormalizationExpression(
                  { $ifNull: ['$CurrencyName', '$CurrencyId'] },
                  context.lang
                ),
              },
              ...buildHomeCurrencyGroupFields(['totalBilling']),
              amount: {
                $sum: invoiceAmount,
              },
            },
          },
          {
            $project: {
              _id: 0,
              customerId: { $ifNull: ['$_id.customerId', null] },
              customer: '$_id.customer',
              currency: '$_id.currency',
              _homeCurrency: buildHomeCurrencyProjection(['totalBilling']),
              amount: { $convert: { input: '$amount', to: 'double', onError: null, onNull: null } },
            },
          },
        ])
        .exec(),
      paymentModel
        .aggregate<CustomerAmountRow>([
          { $match: { [paymentDateField]: { $gte: startDate, $lt: endExclusive } } },
          ...buildQuickBooksHomeCurrencyFields(
            paymentTable.name,
            {
              paymentsReceived: paymentAmount,
            },
            context.lang,
            paymentCurrencyField
              ? { $ifNull: [`$${paymentCurrencyField}`, '$CurrencyId'] }
              : { $literal: null }
          ).map(fields => ({ $addFields: fields })),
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
              ...buildHomeCurrencyGroupFields(['paymentsReceived']),
              amount: {
                $sum: paymentAmount,
              },
            },
          },
          {
            $project: {
              _id: 0,
              customerId: { $literal: null },
              customer: '$_id.customer',
              currency: '$_id.currency',
              _homeCurrency: buildHomeCurrencyProjection(['paymentsReceived']),
              amount: { $convert: { input: '$amount', to: 'double', onError: null, onNull: null } },
            },
          },
        ])
        .exec(),
    ]);

    const paymentsByCustomer = new Map(
      paymentRows.map(row => [JSON.stringify([row.customer, row.currency]), row])
    );
    const data = billingRows.map(row => {
      const currency = row.currency;
      const payment = paymentsByCustomer.get(JSON.stringify([row.customer, currency]));
      const paymentsReceived = payment?.amount ?? 0;
      const billingHome = normalizeReportHomeCurrencyValues(row._homeCurrency);
      const paymentHome = payment
        ? normalizeReportHomeCurrencyValues(payment._homeCurrency)
        : undefined;
      const homeCurrency: ReportHomeCurrencyValues = {
        currency: 'CRC',
        values: {
          ...billingHome.values,
          paymentsReceived: paymentHome ? paymentHome.values.paymentsReceived : '0',
        },
        reasons: { ...billingHome.reasons, ...paymentHome?.reasons },
      };
      return {
        customer: row.customer,
        consolidatedCustomer: resolveCustomerConsolidation(
          customerConsolidation,
          row.customerId,
          row.customer
        ),
        currency,
        totalBilling: row.amount,
        paymentsReceived,
        paymentRelationPercentage: row.amount > 0 ? (paymentsReceived / row.amount) * 100 : 0,
        _homeCurrency: homeCurrency,
      };
    });

    return { report: this.definition.key, filters, data };
  },
};

export default billingPaymentsByCustomerReportStrategy;

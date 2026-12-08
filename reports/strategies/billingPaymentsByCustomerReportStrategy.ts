import {
  billingDocuments,
  sumReportField,
  sumReportHomeCurrencyRows,
  type ITable,
  type ReportHomeCurrencyValues,
} from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../reportTableUtils.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadCustomerConsolidationMap,
  loadReportLogicalRules,
  queryReportAvailableYears,
  resolveCustomerConsolidation,
  type CustomerConsolidationMap,
} from '../reportModelUtils.js';
import {
  compileAggregateLogicalRule,
  compileCalculatedField,
  getAggregateRuleOperands,
  getAggregateSignedOperands,
} from '../../utils/logicalRuleCompiler.js';
import { quickBooksDesktopBillingSourceFields } from '../origins/quickbooksDesktop/sourceFields.js';
import {
  buildQuickBooksHomeCurrencyFields,
  paymentTableCandidates,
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
  consolidatedCustomer: string;
  currency: string;
  totalBilling: number | null;
  paymentsReceived: number | null;
  paymentRelationPercentage: number | null;
  _homeCurrency: ReportHomeCurrencyValues;
}

interface CustomerAmountRow {
  _homeCurrency: ReportHomeCurrencyValues;
  customerId: string | null;
  customer: string;
}

interface CustomerBucket {
  customer: string;
  billingRows: CustomerAmountRow[];
  paymentRows: CustomerAmountRow[];
}

const paymentDateCandidates = ['TxnDate', 'PaymentDate', 'Date'];
const paymentCustomerIdCandidates = ['CustomerId', 'CustomerRefId'];
const paymentCustomerCandidates = ['CustomerName', 'Customer', 'CustomerRef'];
const paymentAmountCandidates = [
  'TotalAmt',
  'TotalAmount',
  'Amount',
  'PaymentAmount',
  'ReceivedAmount',
];
const paymentCurrencyCandidates = ['CurrencyName', 'CurrencyCode', 'CurrencyId'];
export const billingPaymentsExpression = [
  sumReportField(billingDocuments.invoice.tableName, billingDocuments.invoice.amountField),
  '+',
  sumReportField(billingDocuments.salesReceipt.tableName, billingDocuments.salesReceipt.amountField),
  '-',
  sumReportField(billingDocuments.creditMemo.tableName, billingDocuments.creditMemo.amountField),
].join(' ');
const billingPlan = compileAggregateLogicalRule(billingPaymentsExpression);
const billingOperands = getAggregateRuleOperands(billingPlan);
const billingTerms = getAggregateSignedOperands(billingPlan);

function findConfiguredField(table: ITable, candidates: string[]): string | undefined {
  return table.params?.find(param => candidates.includes(param.name))?.name;
}

function normalizeLookup(value: unknown): string {
  return String(value ?? '').trim().toLocaleLowerCase();
}

function addCustomerRow(
  buckets: Map<string, CustomerBucket>,
  row: CustomerAmountRow,
  kind: 'billingRows' | 'paymentRows',
  customerConsolidation: CustomerConsolidationMap
) {
  const customer = resolveCustomerConsolidation(
    customerConsolidation,
    row.customerId,
    row.customer
  ) ?? row.customer;
  const key = normalizeLookup(customer);
  const bucket = buckets.get(key) ?? {
    customer,
    billingRows: [],
    paymentRows: [],
  };
  bucket[kind].push(row);
  buckets.set(key, bucket);
}

function getCompleteAmount(
  metadata: ReportHomeCurrencyValues,
  key: 'totalBilling' | 'paymentsReceived'
): number | null {
  const value = metadata.values[key];
  if (value === null || metadata.reasons?.[key]) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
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
    viewFeatures: { totals: false, pivot: false, ranking: false },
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
      [...new Set(billingOperands.map(operand => operand.tableName))],
      filters,
      quickBooksDesktopBillingSourceFields,
      context.lang
    );
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const paymentTable = paymentTableCandidates
      .map(tableName => context.externalDb.tables.find(table => table.name === tableName))
      .find(Boolean);

    assertOrThrow(paymentTable, 404, t.REPORT_PAYMENT_TABLE_NOT_FOUND);

    const paymentDateField = findConfiguredField(paymentTable, paymentDateCandidates);
    const paymentCustomerIdField = findConfiguredField(
      paymentTable,
      paymentCustomerIdCandidates
    );
    const paymentCustomerField = findConfiguredField(paymentTable, paymentCustomerCandidates);
    const paymentAmountField = findConfiguredField(paymentTable, paymentAmountCandidates);
    const paymentCurrencyField = findConfiguredField(paymentTable, paymentCurrencyCandidates);

    assertOrThrow(
      paymentDateField &&
        (paymentCustomerIdField || paymentCustomerField) &&
        paymentAmountField,
      500,
      t.REPORT_PAYMENT_FIELDS_NOT_CONFIGURED
    );

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const periodMatch = { TxnDate: { $gte: startDate, $lt: endExclusive } };
    const tableNames = [...new Set([
      ...billingOperands.map(operand => operand.tableName),
      paymentTable.name,
    ])];
    const rulesByTable = (await loadReportLogicalRules([context.externalDb], tableNames))
      .get(String(context.externalDb._id))!;
    const customerConsolidation = await loadCustomerConsolidationMap(
      context.externalDb,
      context.tenantConnection
    );
    const noCustomer = t.REPORT_NO_CUSTOMER;

    const queryBillingDocument = async (
      tableName: string,
      amountField: string
    ): Promise<CustomerAmountRow[]> => {
      if (!context.externalDb.tables.some(table => table.name === tableName)) return [];
      const table = getTableOrThrow(context.externalDb, tableName, context.lang);
      const model = getReportDynamicModel(
        context.externalDb,
        context.tenantConnection,
        table
      );
      const rules = rulesByTable.get(tableName)!;
      const compiledAmount = compileCalculatedField(amountField, rules, {
        databaseId: String(context.externalDb._id),
        tableName,
        ...quickBooksAmountCompilation,
      });
      return model
        .aggregate<CustomerAmountRow>([
          { $match: periodMatch },
          ...buildQuickBooksHomeCurrencyFields(
            tableName,
            { totalBilling: compiledAmount },
            context.lang
          ).map(fields => ({ $addFields: fields })),
          {
            $group: {
              _id: {
                customerId: '$CustomerId',
                customer: { $ifNull: ['$CustomerName', noCustomer] },
              },
              ...buildHomeCurrencyGroupFields(['totalBilling']),
            },
          },
          {
            $project: {
              _id: 0,
              customerId: { $ifNull: ['$_id.customerId', null] },
              customer: '$_id.customer',
              _homeCurrency: buildHomeCurrencyProjection(['totalBilling']),
            },
          },
        ])
        .exec();
    };

    const paymentModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      paymentTable
    );
    const paymentAmount = compileCalculatedField(paymentAmountField, rulesByTable.get(paymentTable.name)!, {
      databaseId: String(context.externalDb._id),
      tableName: paymentTable.name,
      ...quickBooksAmountCompilation,
    });
    const paymentCustomerId = paymentCustomerIdField
      ? { $ifNull: [`$${paymentCustomerIdField}`, null] }
      : { $literal: null };
    const paymentCustomerName = paymentCustomerField
      ? { $ifNull: [`$${paymentCustomerField}`, noCustomer] }
      : { $literal: noCustomer };
    const paymentCurrency = paymentCurrencyField
      ? { $ifNull: [`$${paymentCurrencyField}`, '$CurrencyId'] }
      : { $literal: null };

    const [billingResults, paymentRows] = await Promise.all([
      Promise.all(billingOperands.map(async operand => ({
        ...operand,
        rows: await queryBillingDocument(operand.tableName, operand.fieldName),
      }))),
      paymentModel
        .aggregate<CustomerAmountRow>([
          { $match: { [paymentDateField]: { $gte: startDate, $lt: endExclusive } } },
          ...buildQuickBooksHomeCurrencyFields(
            paymentTable.name,
            { paymentsReceived: paymentAmount },
            context.lang,
            paymentCurrency
          ).map(fields => ({ $addFields: fields })),
          {
            $group: {
              _id: {
                customerId: paymentCustomerId,
                customer: paymentCustomerName,
              },
              ...buildHomeCurrencyGroupFields(['paymentsReceived']),
            },
          },
          {
            $project: {
              _id: 0,
              customerId: { $ifNull: ['$_id.customerId', null] },
              customer: '$_id.customer',
              _homeCurrency: buildHomeCurrencyProjection(['paymentsReceived']),
            },
          },
        ])
        .exec(),
    ]);

    const buckets = new Map<string, CustomerBucket>();
    for (const term of billingTerms) {
      const result = billingResults.find(
        operand => operand.tableName === term.tableName && operand.fieldName === term.fieldName
      );
      assertOrThrow(result, 500, t.REPORT_OPERAND_NOT_CONFIGURED(
        `${term.tableName}.${term.fieldName}`
      ));
      for (const row of result.rows) {
        const home = normalizeReportHomeCurrencyValues(row._homeCurrency);
        const value = home.values.totalBilling;
        const signedValue = term.sign === -1 && value && value !== '0'
          ? value.startsWith('-') ? value.slice(1) : `-${value}`
          : value;
        addCustomerRow(buckets, {
          ...row,
          _homeCurrency: {
            ...home,
            values: { ...home.values, totalBilling: signedValue },
          },
        }, 'billingRows', customerConsolidation);
      }
    }
    for (const row of paymentRows) {
      addCustomerRow(buckets, row, 'paymentRows', customerConsolidation);
    }

    const data = [...buckets.values()]
      .map<BillingPaymentsByCustomerRow>(bucket => {
        const billingHome = sumReportHomeCurrencyRows(bucket.billingRows) ?? {
          currency: 'CRC',
          values: { totalBilling: '0' },
        };
        const paymentHome = sumReportHomeCurrencyRows(bucket.paymentRows) ?? {
          currency: 'CRC',
          values: { paymentsReceived: '0' },
        };
        const homeCurrency = normalizeReportHomeCurrencyValues({
          currency: 'CRC',
          values: {
            totalBilling: billingHome.values.totalBilling ?? null,
            paymentsReceived: paymentHome.values.paymentsReceived ?? null,
          },
          reasons: {
            ...billingHome.reasons,
            ...paymentHome.reasons,
          },
        });
        const totalBilling = getCompleteAmount(homeCurrency, 'totalBilling');
        const paymentsReceived = getCompleteAmount(homeCurrency, 'paymentsReceived');
        return {
          customer: bucket.customer,
          consolidatedCustomer: bucket.customer,
          currency: 'CRC',
          totalBilling,
          paymentsReceived,
          paymentRelationPercentage:
            totalBilling !== null && totalBilling !== 0 && paymentsReceived !== null
              ? (paymentsReceived / totalBilling) * 100
              : null,
          _homeCurrency: homeCurrency,
        };
      })
      .sort((left, right) => left.customer.localeCompare(right.customer));

    return { report: this.definition.key, filters, data };
  },
};

export default billingPaymentsByCustomerReportStrategy;

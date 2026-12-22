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
import { getCompanyCurrencyForSource } from '../currency.js';
import {
  getReportDynamicModel,
  loadCustomerConsolidationMap,
  loadCustomerHierarchy,
  loadReportLogicalRules,
  normalizeCustomerLookup,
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
  getCompleteHomeCurrencyAmount,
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
  customerHierarchy?: string;
}

interface CustomerAmountRow {
  _homeCurrency: ReportHomeCurrencyValues;
  customerId: string | null;
  customer: string;
  unidentifiedDocumentId?: unknown;
}

interface CustomerBucket {
  customer: string;
  customerId: string | null;
  grouped: boolean;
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
  sumReportField(
    billingDocuments.salesReceipt.tableName,
    billingDocuments.salesReceipt.amountField
  ),
  '-',
  sumReportField(billingDocuments.creditMemo.tableName, billingDocuments.creditMemo.amountField),
].join(' ');
const billingPlan = compileAggregateLogicalRule(billingPaymentsExpression);
const billingOperands = getAggregateRuleOperands(billingPlan);
const billingTerms = getAggregateSignedOperands(billingPlan);

function findConfiguredField(table: ITable, candidates: string[]): string | undefined {
  return table.params?.find(param => candidates.includes(param.name))?.name;
}

function unidentifiedDocumentId(customerId: unknown) {
  return {
    $cond: [
      { $eq: [{ $trim: { input: { $convert: { input: customerId, to: 'string', onError: '', onNull: '' } } } }, ''] },
      '$_id',
      null,
    ],
  };
}

function addCustomerRow(
  buckets: Map<string, CustomerBucket>,
  row: CustomerAmountRow,
  kind: 'billingRows' | 'paymentRows',
  customerConsolidation: CustomerConsolidationMap,
  consolidate: boolean,
  strictIdentity: boolean,
  tableName: string
) {
  const customerId = normalizeCustomerLookup(row.customerId);
  const group = consolidate
    ? resolveCustomerConsolidation(
        customerConsolidation,
        row.customerId,
        strictIdentity && customerId ? undefined : row.customer
      )
    : null;
  const customer = group ?? row.customer;
  const key = strictIdentity && group
    ? `group:${normalizeCustomerLookup(group)}`
    : (strictIdentity || !consolidate) && customerId
      ? `id:${customerId}`
      : !consolidate && row.unidentifiedDocumentId != null
        ? `document:${tableName}:${String(row.unidentifiedDocumentId)}`
        : `name:${normalizeCustomerLookup(customer) ?? ''}`;
  const bucket = buckets.get(key) ?? {
    customer,
    customerId: group ? null : row.customerId,
    grouped: Boolean(group),
    billingRows: [],
    paymentRows: [],
  };
  if (group || bucket.customerId !== row.customerId) {
    bucket.customerId = null;
    bucket.grouped = true;
  }
  bucket[kind].push(row);
  buckets.set(key, bucket);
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
      context.lang,
      context.companySettings
    );
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const paymentTable = paymentTableCandidates
      .map(tableName => context.externalDb.tables.find(table => table.name === tableName))
      .find(Boolean);

    assertOrThrow(paymentTable, 404, t.REPORT_PAYMENT_TABLE_NOT_FOUND);

    const paymentDateField = findConfiguredField(paymentTable, paymentDateCandidates);
    const paymentCustomerIdField = findConfiguredField(paymentTable, paymentCustomerIdCandidates);
    const paymentCustomerField = findConfiguredField(paymentTable, paymentCustomerCandidates);
    const paymentAmountField = findConfiguredField(paymentTable, paymentAmountCandidates);
    const paymentCurrencyField = findConfiguredField(paymentTable, paymentCurrencyCandidates);

    assertOrThrow(
      paymentDateField && (paymentCustomerIdField || paymentCustomerField) && paymentAmountField,
      500,
      t.REPORT_PAYMENT_FIELDS_NOT_CONFIGURED
    );

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const periodMatch = { TxnDate: { $gte: startDate, $lt: endExclusive } };
    const tableNames = [
      ...new Set([...billingOperands.map(operand => operand.tableName), paymentTable.name]),
    ];
    const rulesByTable = (await loadReportLogicalRules([context.externalDb], tableNames)).get(
      String(context.externalDb._id)
    )!;
    const customerConsolidation = await loadCustomerConsolidationMap(
      context.externalDb,
      context.tenantConnection
    );
    const noCustomer = t.REPORT_NO_CUSTOMER;
    const companyCurrency = getCompanyCurrencyForSource(
      context.companySettings,
      String(context.externalDb._id)
    );
    const baseCurrency = companyCurrency?.settings.baseCurrency ?? 'CRC';
    const consolidate = context.companySettings?.consolidatedCustomer !== false;
    const strictIdentity = context.companySettings?.consolidatedCustomer === true;

    const queryBillingDocument = async (
      tableName: string,
      amountField: string
    ): Promise<CustomerAmountRow[]> => {
      if (!context.externalDb.tables.some(table => table.name === tableName)) return [];
      const table = getTableOrThrow(context.externalDb, tableName, context.lang);
      const model = getReportDynamicModel(context.externalDb, context.tenantConnection, table);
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
            context.lang,
            undefined,
            {},
            companyCurrency
          ).map(fields => ({ $addFields: fields })),
          ...(companyCurrency ? [{ $match: { _reportCurrencyAllowed: true } }] : []),
          {
            $group: {
              _id: {
                customerId: '$CustomerId',
                customer: { $ifNull: ['$CustomerName', noCustomer] },
                ...(!consolidate
                  ? { unidentifiedDocumentId: unidentifiedDocumentId('$CustomerId') }
                  : {}),
              },
              ...buildHomeCurrencyGroupFields(['totalBilling']),
            },
          },
          {
            $project: {
              _id: 0,
              customerId: { $ifNull: ['$_id.customerId', null] },
              customer: '$_id.customer',
              ...(!consolidate ? { unidentifiedDocumentId: '$_id.unidentifiedDocumentId' } : {}),
              _homeCurrency: buildHomeCurrencyProjection(['totalBilling'], baseCurrency),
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
    const paymentAmount = compileCalculatedField(
      paymentAmountField,
      rulesByTable.get(paymentTable.name)!,
      {
        databaseId: String(context.externalDb._id),
        tableName: paymentTable.name,
        ...quickBooksAmountCompilation,
      }
    );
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
      Promise.all(
        billingOperands.map(async operand => ({
          ...operand,
          rows: await queryBillingDocument(operand.tableName, operand.fieldName),
        }))
      ),
      paymentModel
        .aggregate<CustomerAmountRow>([
          { $match: { [paymentDateField]: { $gte: startDate, $lt: endExclusive } } },
          ...buildQuickBooksHomeCurrencyFields(
            paymentTable.name,
            { paymentsReceived: paymentAmount },
            context.lang,
            paymentCurrency,
            {},
            companyCurrency
          ).map(fields => ({ $addFields: fields })),
          ...(companyCurrency ? [{ $match: { _reportCurrencyAllowed: true } }] : []),
          {
            $group: {
              _id: {
                customerId: paymentCustomerId,
                customer: paymentCustomerName,
                ...(!consolidate
                  ? { unidentifiedDocumentId: unidentifiedDocumentId(paymentCustomerId) }
                  : {}),
              },
              ...buildHomeCurrencyGroupFields(['paymentsReceived']),
            },
          },
          {
            $project: {
              _id: 0,
              customerId: { $ifNull: ['$_id.customerId', null] },
              customer: '$_id.customer',
              ...(!consolidate ? { unidentifiedDocumentId: '$_id.unidentifiedDocumentId' } : {}),
              _homeCurrency: buildHomeCurrencyProjection(['paymentsReceived'], baseCurrency),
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
      assertOrThrow(
        result,
        500,
        t.REPORT_OPERAND_NOT_CONFIGURED(`${term.tableName}.${term.fieldName}`)
      );
      for (const row of result.rows) {
        const home = normalizeReportHomeCurrencyValues(row._homeCurrency);
        const value = home.values.totalBilling;
        const signedValue =
          term.sign === -1 && value && value !== '0'
            ? value.startsWith('-')
              ? value.slice(1)
              : `-${value}`
            : value;
        addCustomerRow(
          buckets,
          {
            ...row,
            _homeCurrency: {
              ...home,
              values: { ...home.values, totalBilling: signedValue },
            },
          },
          'billingRows',
          customerConsolidation,
          consolidate,
          strictIdentity,
          term.tableName
        );
      }
    }
    for (const row of paymentRows) {
      addCustomerRow(buckets, row, 'paymentRows', customerConsolidation, consolidate, strictIdentity, paymentTable.name);
    }

    const hierarchy = await loadCustomerHierarchy(context.externalDb, context.tenantConnection);
    const data = [...buckets.values()]
      .sort((left, right) => hierarchy.compare(left.customerId, right.customerId) ||
        left.customer.localeCompare(right.customer))
      .map<BillingPaymentsByCustomerRow>(bucket => {
        const billingHome = sumReportHomeCurrencyRows(bucket.billingRows) ?? {
          currency: baseCurrency,
          values: { totalBilling: '0' },
        };
        const paymentHome = sumReportHomeCurrencyRows(bucket.paymentRows) ?? {
          currency: baseCurrency,
          values: { paymentsReceived: '0' },
        };
        const homeCurrency = normalizeReportHomeCurrencyValues({
          currency: baseCurrency,
          values: {
            totalBilling: billingHome.values.totalBilling ?? null,
            paymentsReceived: paymentHome.values.paymentsReceived ?? null,
          },
          reasons: {
            ...billingHome.reasons,
            ...paymentHome.reasons,
          },
        });
        const totalBilling = getCompleteHomeCurrencyAmount(homeCurrency, 'totalBilling');
        const paymentsReceived = getCompleteHomeCurrencyAmount(homeCurrency, 'paymentsReceived');
        return {
          customer: bucket.customer,
          ...(bucket.customerId ? {
            customerHierarchy: hierarchy.label(bucket.customerId, context.lang),
            ...hierarchy.fields(bucket.customerId, String(context.externalDb._id)),
          } : bucket.grouped ? { customerFamilyGrouped: true } : {}),
          consolidatedCustomer: bucket.customer,
          currency: baseCurrency,
          totalBilling,
          paymentsReceived,
          paymentRelationPercentage:
            totalBilling !== null && totalBilling !== 0 && paymentsReceived !== null
              ? (paymentsReceived / totalBilling) * 100
              : null,
          _homeCurrency: homeCurrency,
        };
      });

    return { report: this.definition.key, filters, data };
  },
};

export default billingPaymentsByCustomerReportStrategy;

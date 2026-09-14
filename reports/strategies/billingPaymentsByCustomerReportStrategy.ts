import type { IExternalDb, ITable } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { getTableOrThrow } from '../../services/externalDbService.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate } from '../dateUtils.js';

export interface BillingPaymentsByCustomerFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface BillingPaymentsByCustomerRow {
  customer: string;
  totalBilling: number;
  paymentsReceived: number;
  paymentRelationPercentage: number;
}

interface CustomerAmountRow {
  customer: string;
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

function findConfiguredField(table: ITable, candidates: string[]): string | undefined {
  return table.params?.find(param => candidates.includes(param.name))?.name;
}

function getDynamicModel(
  context: { externalDb: IExternalDb; tenantConnection: import('mongoose').Connection },
  table: ITable
) {
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
    table.name,
    String(context.externalDb._id)
  );
  return DynamicModelRegistry.getInstance().getDynamicModel(
    context.tenantConnection,
    collectionName,
    table.params
  );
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
    const t = getServerTexts(lang);
    const startDate = parseReportDate(filters.startDate, 'startDate', lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', lang);
    assertOrThrow(startDate <= endDate, 400, t.REPORT_DATE_RANGE_INVALID);

    return {
      startDate: filters.startDate as string,
      endDate: filters.endDate as string,
    };
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const invoiceTable = getTableOrThrow(context.externalDb, 'Invoice', context.lang);
    const paymentTable = paymentTableCandidates
      .map(tableName => context.externalDb.tables.find(table => table.name === tableName))
      .find(Boolean);

    assertOrThrow(paymentTable, 404, t.REPORT_PAYMENT_TABLE_NOT_FOUND);

    const invoiceModel = getDynamicModel(context, invoiceTable);
    const paymentModel = getDynamicModel(context, paymentTable);
    const paymentDateField = findConfiguredField(paymentTable, paymentDateCandidates);
    const paymentCustomerField = findConfiguredField(paymentTable, paymentCustomerCandidates);
    const paymentAmountField = findConfiguredField(paymentTable, paymentAmountCandidates);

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
              _id: { $ifNull: ['$CustomerName', 'Sin cliente'] },
              amount: {
                $sum: {
                  $add: [
                    { $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 } },
                    {
                      $multiply: [
                        { $convert: { input: '$Subtotal', to: 'double', onError: 0, onNull: 0 } },
                        {
                          $divide: [
                            {
                              $convert: {
                                input: '$SalesTaxPercentage',
                                to: 'double',
                                onError: 0,
                                onNull: 0,
                              },
                            },
                            100,
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
            },
          },
          { $project: { _id: 0, customer: '$_id', amount: 1 } },
        ])
        .exec(),
      paymentModel
        .aggregate<CustomerAmountRow>([
          { $match: { [paymentDateField]: { $gte: startDate, $lt: endExclusive } } },
          {
            $group: {
              _id: { $ifNull: [`$${paymentCustomerField}`, 'Sin cliente'] },
              amount: {
                $sum: {
                  $convert: {
                    input: `$${paymentAmountField}`,
                    to: 'double',
                    onError: 0,
                    onNull: 0,
                  },
                },
              },
            },
          },
          { $project: { _id: 0, customer: '$_id', amount: 1 } },
        ])
        .exec(),
    ]);

    const paymentsByCustomer = new Map(paymentRows.map(row => [row.customer, row.amount]));
    const data = billingRows.map(row => {
      const paymentsReceived = paymentsByCustomer.get(row.customer) ?? 0;
      return {
        customer: row.customer,
        totalBilling: row.amount,
        paymentsReceived,
        paymentRelationPercentage: row.amount > 0 ? (paymentsReceived / row.amount) * 100 : 0,
      };
    });

    return { report: this.definition.key, filters, data };
  },
};

export default billingPaymentsByCustomerReportStrategy;

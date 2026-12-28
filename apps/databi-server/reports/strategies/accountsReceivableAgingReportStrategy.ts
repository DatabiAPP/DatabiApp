import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadCustomerMetadata,
  normalizeCustomerLookup,
  resolveCustomerConsolidation,
} from '../reportModelUtils.js';
import { getCompanyCurrencyForSource, normalizeCurrency } from '../currency.js';
import {
  sumReportHomeCurrencyRows,
  type ReportHomeCurrencyValues,
} from '@ikxvxn/databi-sharedtypes';
import {
  buildQuickBooksHomeCurrencyFields,
  recoverQuickBooksAmountInput,
} from '../origins/quickbooksDesktop/homeCurrency.js';
import {
  buildHomeCurrencyRowProjection,
  normalizeReportHomeCurrencyValues,
} from '../homeCurrency.js';

export interface AccountsReceivableAgingFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface AccountsReceivableAgingInvoice {
  date: Date;
  number: string;
  currency: string;
  amount: number;
  payments: number;
  balance: number;
  daysOverdue: number | null;
  agingCategory: 'al-dia' | 'pendiente' | 'vencido' | 'fuera-de-rango' | 'sin-vencimiento';
}

export interface AccountsReceivableAgingRow {
  customer: string;
  consolidatedCustomer: string | null;
  currency: string;
  invoices: AccountsReceivableAgingInvoice[];
  totalAmount: number;
  totalPayments: number;
  totalBalance: number;
  _homeCurrency?: ReportHomeCurrencyValues;
}

interface RawInvoice extends Omit<AccountsReceivableAgingInvoice, 'daysOverdue' | 'agingCategory'> {
  customerId: string | null;
  customer: string;
  dueDate: Date | null;
  _homeCurrency: ReportHomeCurrencyValues;
}

function classifyAging(
  daysOverdue: number | null
): AccountsReceivableAgingInvoice['agingCategory'] {
  if (daysOverdue === null) return 'sin-vencimiento';
  if (daysOverdue <= 30) return 'al-dia';
  if (daysOverdue <= 60) return 'pendiente';
  if (daysOverdue <= 90) return 'vencido';
  return 'fuera-de-rango';
}

const accountsReceivableAgingReportStrategy: ReportStrategy<
  AccountsReceivableAgingFilters,
  AccountsReceivableAgingRow
> = {
  definition: {
    key: 'accounts-receivable-aging',
    name: 'accounts-receivable-aging',
    endpoint: '/reports/accounts-receivable-aging/run',
    requiredSourceTable: 'Invoice',
    parameterTables: ['Invoice'],
    columns: [
      { key: 'customer', label: 'Customer' },
      { key: 'invoices', label: 'Invoices' },
      { key: 'totalAmount', label: 'Total amount', type: 'number' },
      {
        key: 'totalPayments',
        label: getServerTexts().REPORT_COLUMN_LABELS.totalPayments,
        type: 'number',
      },
      { key: 'totalBalance', label: 'Total balance', type: 'number' },
    ],
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  },

  validateFilters(filters, lang) {
    return validateDateRangeFilters(filters, lang);
  },

  async execute(filters, context) {
    const table = context.externalDb.tables.find(item => item.name === 'Invoice');
    assertOrThrow(table, 404, getServerTexts(context.lang).ERR_TABLE_NOT_FOUND('Invoice'));

    const model = getReportDynamicModel(context.externalDb, context.tenantConnection, table);
    const companyCurrency = getCompanyCurrencyForSource(
      context.companySettings,
      String(context.externalDb._id)
    );
    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const numberExpression = (field: string) => ({
      $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
    });
    const [{ consolidation: customerConsolidation, hierarchy }, rawInvoices] = await Promise.all([
      loadCustomerMetadata(context.externalDb, context.tenantConnection, context),
      model
        .aggregate<RawInvoice>([
          {
            $match: {
              TxnDate: { $gte: startDate, $lt: endExclusive },
              IsPaid: false,
              BalanceRemaining: { $gt: 0 },
            },
          },
          ...buildQuickBooksHomeCurrencyFields(
            'Invoice',
            {
              totalAmount: recoverQuickBooksAmountInput('TotalAmount'),
              totalBalance: recoverQuickBooksAmountInput('BalanceRemaining'),
            },
            context.lang,
            undefined,
            { totalBalance: 'BalanceRemainingInHomeCurrency' },
            companyCurrency
          ).map(fields => ({ $addFields: fields })),
          ...(companyCurrency ? [{ $match: { _reportCurrencyAllowed: true } }] : []),
          {
            $addFields: {
              _home_totalPayments: {
                // AppliedAmount mezcla pagos y creditos: su equivalente exige las aplicaciones y sus tasas.
                $cond: [
                  { $eq: ['$_reportCurrency', companyCurrency?.settings.baseCurrency ?? 'CRC'] },
                  recoverQuickBooksAmountInput('AppliedAmount'),
                  null,
                ],
              },
              _homeFailure_totalPayments: {
                $cond: [{ $eq: ['$_reportCurrency', companyCurrency?.settings.baseCurrency ?? 'CRC'] }, 1, 2],
              },
            },
          },
          {
            $project: {
              _id: 0,
              _homeCurrency: buildHomeCurrencyRowProjection(
                ['totalAmount', 'totalPayments', 'totalBalance'],
                companyCurrency?.settings.baseCurrency
              ),
              date: '$TxnDate',
              number: { $ifNull: ['$RefNumber', 'Sin número'] },
              customerId: { $ifNull: ['$CustomerId', null] },
              customer: { $ifNull: ['$CustomerName', 'Sin cliente'] },
              currency: '$_reportCurrency',
              dueDate: { $ifNull: ['$DueDate', null] },
              amount: { $add: [numberExpression('Subtotal'), numberExpression('SalesTaxTotal')] },
              payments: numberExpression('AppliedAmount'),
              balance: numberExpression('BalanceRemaining'),
            },
          },
          { $sort: { customer: 1, date: 1, number: 1 } },
        ])
        .exec(),
    ]);
    const customers = new Map<string, { row: AccountsReceivableAgingRow; customerId: string | null }>();
    for (const invoice of rawInvoices) {
      const currency = normalizeCurrency(invoice.currency, context.lang);
      const daysOverdue = invoice.dueDate
        ? Math.max(
            0,
            Math.floor((endDate.getTime() - new Date(invoice.dueDate).getTime()) / 86_400_000)
          )
        : null;
      const agingInvoice: AccountsReceivableAgingInvoice = {
        date: invoice.date,
        number: invoice.number,
        currency,
        amount: invoice.amount,
        payments: invoice.payments,
        balance: invoice.balance,
        daysOverdue,
        agingCategory: classifyAging(daysOverdue),
      };
      const setting = context.companySettings?.consolidatedCustomer;
      const customerId = normalizeCustomerLookup(invoice.customerId);
      const consolidatedCustomer = setting === false
        ? null
        : resolveCustomerConsolidation(
            customerConsolidation,
            invoice.customerId,
            setting === true && customerId ? undefined : invoice.customer
          );
      const customer = setting === true && consolidatedCustomer
        ? consolidatedCustomer
        : invoice.customer;
      const rowKey = setting === undefined
        ? `${invoice.customer}|${currency}`
        : JSON.stringify([
            setting === true && consolidatedCustomer ? 'group' : customerId ? 'id' : 'name',
            setting === true && consolidatedCustomer ? consolidatedCustomer : customerId ?? invoice.customer,
            currency,
          ]);
      const individualId = setting === true && consolidatedCustomer ? null : invoice.customerId;
      const existing = customers.get(rowKey);
      const row: AccountsReceivableAgingRow = existing?.row ?? {
        customer,
        consolidatedCustomer,
        currency,
        invoices: [],
        totalAmount: 0,
        totalPayments: 0,
        totalBalance: 0,
      };
      row._homeCurrency = sumReportHomeCurrencyRows([
        { _homeCurrency: row._homeCurrency },
        { _homeCurrency: normalizeReportHomeCurrencyValues(invoice._homeCurrency) },
      ]);
      row.invoices.push(agingInvoice);
      row.totalAmount += invoice.amount;
      row.totalPayments += invoice.payments;
      row.totalBalance += invoice.balance;
      customers.set(rowKey, {
        row,
        customerId: existing && existing.customerId !== individualId ? null : individualId,
      });
    }

    const data = [...customers.values()].sort((a, b) => hierarchy.compare(a.customerId, b.customerId))
      .map(({ row, customerId }) => ({
        ...row,
        ...(customerId ? {
          customerHierarchy: hierarchy.label(customerId, context.lang),
          ...hierarchy.fields(customerId, String(context.externalDb._id)),
        } : row.consolidatedCustomer && context.companySettings?.consolidatedCustomer === true
          ? { customerFamilyGrouped: true } : {}),
      }));
    return { report: this.definition.key, filters, data };
  },
};

export default accountsReceivableAgingReportStrategy;

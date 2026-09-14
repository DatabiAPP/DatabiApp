import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate } from '../dateUtils.js';

export interface AccountsReceivableAgingFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface AccountsReceivableAgingInvoice {
  date: Date;
  number: string;
  amount: number;
  payments: number;
  balance: number;
  daysOverdue: number | null;
  agingCategory: 'al-dia' | 'pendiente' | 'vencido' | 'fuera-de-rango' | 'sin-vencimiento';
}

export interface AccountsReceivableAgingRow {
  customer: string;
  invoices: AccountsReceivableAgingInvoice[];
  totalAmount: number;
  totalPayments: number;
  totalBalance: number;
}

interface RawInvoice extends Omit<AccountsReceivableAgingInvoice, 'daysOverdue' | 'agingCategory'> {
  customer: string;
  dueDate: Date | null;
}

function getDynamicModel(
  externalDb: IExternalDb,
  tenantConnection: import('mongoose').Connection,
  table: NonNullable<IExternalDb['tables']>[number]
) {
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
    table.name,
    String(externalDb._id)
  );
  return DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConnection,
    collectionName,
    table.params
  );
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
      { key: 'totalPayments', label: 'Total payments', type: 'number' },
      { key: 'totalBalance', label: 'Total balance', type: 'number' },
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
      ...filters,
      startDate: filters.startDate as string,
      endDate: filters.endDate as string,
    };
  },

  async execute(filters, context) {
    const table = context.externalDb.tables.find(item => item.name === 'Invoice');
    assertOrThrow(table, 404, getServerTexts(context.lang).ERR_TABLE_NOT_FOUND('Invoice'));

    const model = getDynamicModel(context.externalDb, context.tenantConnection, table);
    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

    const numberExpression = (field: string) => ({
      $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
    });
    const rawInvoices = await model
      .aggregate<RawInvoice>([
        {
          $match: {
            TxnDate: { $gte: startDate, $lt: endExclusive },
            IsPaid: false,
            BalanceRemaining: { $gt: 0 },
          },
        },
        {
          $project: {
            _id: 0,
            date: '$TxnDate',
            number: { $ifNull: ['$RefNumber', 'Sin número'] },
            customer: { $ifNull: ['$CustomerName', 'Sin cliente'] },
            dueDate: { $ifNull: ['$DueDate', null] },
            amount: { $add: [numberExpression('Subtotal'), numberExpression('SalesTaxTotal')] },
            payments: numberExpression('AppliedAmount'),
            balance: numberExpression('BalanceRemaining'),
          },
        },
        { $sort: { customer: 1, date: 1, number: 1 } },
      ])
      .exec();

    const customers = new Map<string, AccountsReceivableAgingRow>();
    for (const invoice of rawInvoices) {
      const daysOverdue = invoice.dueDate
        ? Math.max(
            0,
            Math.floor((endDate.getTime() - new Date(invoice.dueDate).getTime()) / 86_400_000)
          )
        : null;
      const agingInvoice: AccountsReceivableAgingInvoice = {
        date: invoice.date,
        number: invoice.number,
        amount: invoice.amount,
        payments: invoice.payments,
        balance: invoice.balance,
        daysOverdue,
        agingCategory: classifyAging(daysOverdue),
      };
      const row: AccountsReceivableAgingRow = customers.get(invoice.customer) ?? {
        customer: invoice.customer,
        invoices: [],
        totalAmount: 0,
        totalPayments: 0,
        totalBalance: 0,
      };
      row.invoices.push(agingInvoice);
      row.totalAmount += invoice.amount;
      row.totalPayments += invoice.payments;
      row.totalBalance += invoice.balance;
      customers.set(invoice.customer, row);
    }

    return { report: this.definition.key, filters, data: [...customers.values()] };
  },
};

export default accountsReceivableAgingReportStrategy;

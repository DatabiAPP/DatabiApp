import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { getReportDynamicModel, loadReportLogicalRules } from '../reportModelUtils.js';
import { activeAnalysisMatch } from '../noSalesReportUtils.js';
import { compileCalculatedField } from '../../utils/logicalRuleCompiler.js';
import { quickBooksAmountCompilation } from '../origins/quickbooksDesktop/homeCurrency.js';

export interface CustomersWithoutSalesFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface CustomersWithoutSalesRow {
  alias: string | null;
  customerName: string | null;
  consolidatedCustomer: string | null;
  executive: string | null;
  lastPurchaseDate: Date | null;
  lastPurchaseAmount: number | null;
}

interface CustomerActivity {
  _id: {
    customerId?: string;
    customerName?: string;
  };
  lastPurchaseDate: Date;
  lastPurchaseAmount: number | null;
  soldInPeriod: boolean;
}

const customersWithoutSalesReportStrategy: ReportStrategy<
  CustomersWithoutSalesFilters,
  CustomersWithoutSalesRow
> = {
  definition: {
    key: 'customers-without-sales',
    name: 'customers-without-sales',
    endpoint: '/reports/customers-without-sales/run',
    requiredSourceTable: 'Customer',
    parameterTables: ['Customer'],
    viewFeatures: { totals: false, pivot: false, ranking: false },
    columns: [
      { key: 'alias', label: 'Alias' },
      { key: 'customerName', label: 'Customer' },
      { key: 'lastPurchaseDate', label: 'Last purchase', type: 'date' },
      { key: 'lastPurchaseAmount', label: 'Last purchase amount', type: 'number', format: 'currency' },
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
    const t = getServerTexts(context.lang);
    const customerTable = context.externalDb.tables.find(table => table.name === 'Customer');
    const invoiceTable = context.externalDb.tables.find(table => table.name === 'Invoice');
    assertOrThrow(customerTable, 404, t.ERR_TABLE_NOT_FOUND('Customer'));
    assertOrThrow(invoiceTable, 404, t.ERR_TABLE_NOT_FOUND('Invoice'));

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const customerModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      customerTable
    );
    const salesTables = [invoiceTable, context.externalDb.tables.find(table => table.name === 'SalesReceipt')]
      .filter((table): table is typeof invoiceTable => Boolean(table));
    const rules = (await loadReportLogicalRules([context.externalDb], salesTables.map(table => table.name)))
      .get(String(context.externalDb._id))!;
    const [customers, activityByTable] = await Promise.all([
      customerModel
        .aggregate<CustomersWithoutSalesRow & { customerId: string }>([
          { $match: activeAnalysisMatch },
          {
            $project: {
              _id: 0,
              customerId: '$Id',
              alias: { $ifNull: ['$alias', null] },
              customerName: { $ifNull: ['$FullName', null] },
              consolidatedCustomer: { $ifNull: ['$consolidatedCustomer', null] },
              executive: { $ifNull: ['$SalesRepName', null] },
            },
          },
          { $sort: { customerName: 1, alias: 1 } },
        ])
        .exec(),
      Promise.all(salesTables.map(table => {
        const amount = compileCalculatedField(
          table.name === 'Invoice' ? 'invoiceBilling' : 'salesReceiptBilling',
          rules.get(table.name)!,
          { databaseId: String(context.externalDb._id), tableName: table.name, ...quickBooksAmountCompilation }
        );
        return getReportDynamicModel(context.externalDb, context.tenantConnection, table)
          .aggregate<CustomerActivity>([
            { $match: { TxnDate: { $lt: endExclusive } } },
            { $sort: { TxnDate: -1, Id: -1 } },
            {
              $group: {
                _id: { customerId: '$CustomerId', customerName: '$CustomerName' },
                soldInPeriod: { $max: { $gte: ['$TxnDate', startDate] } },
                lastPurchaseDate: { $first: '$TxnDate' },
                lastPurchaseAmount: { $first: { $convert: { input: amount, to: 'double', onError: null, onNull: null } } },
              },
            },
          ]).exec();
      })),
    ]);

    const activity = activityByTable.flat();
    const periodSaleKeys = new Set(
      activity.filter(sale => sale.soldInPeriod)
        .flatMap(sale => [sale._id.customerId, sale._id.customerName])
        .filter((key): key is string => Boolean(key))
    );
    const previousSales = new Map<string, CustomerActivity>();
    for (const sale of activity) {
      for (const key of new Set([sale._id.customerId, sale._id.customerName])) {
        if (key && (!previousSales.has(key) || sale.lastPurchaseDate > previousSales.get(key)!.lastPurchaseDate)) {
          previousSales.set(key, sale);
        }
      }
    }

    const data = customers
      .filter(customer => {
        return !periodSaleKeys.has(customer.customerId) &&
          !periodSaleKeys.has(customer.customerName ?? '');
      })
      .map(({ customerId, ...customer }) => {
        const last = previousSales.get(customerId) ?? previousSales.get(customer.customerName ?? '');
        return { ...customer, lastPurchaseDate: last?.lastPurchaseDate ?? null, lastPurchaseAmount: last?.lastPurchaseAmount ?? null };
      });

    return { report: this.definition.key, filters, data };
  },
};

export default customersWithoutSalesReportStrategy;

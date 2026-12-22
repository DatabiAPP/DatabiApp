import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { getReportDynamicModel, loadCustomerHierarchy, loadReportLogicalRules, normalizeCustomerLookup } from '../reportModelUtils.js';
import { activeAnalysisMatch } from '../noSalesReportUtils.js';
import { compileCalculatedField } from '../../utils/logicalRuleCompiler.js';
import { quickBooksAmountCompilation } from '../origins/quickbooksDesktop/homeCurrency.js';
import { buildCompanyCurrencyExpressions, getCompanyCurrencyForSource } from '../currency.js';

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
  currency?: string | null;
}

interface CustomerActivity {
  _id: {
    customerId?: string;
    customerName?: string;
  };
  lastPurchaseDate: Date;
  lastPurchaseAmount: number | null;
  currency?: string | null;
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
    const companyCurrency = getCompanyCurrencyForSource(context.companySettings, String(context.externalDb._id));
    const currencyExpressions = companyCurrency
      ? buildCompanyCurrencyExpressions(
          { $ifNull: ['$CurrencyName', '$CurrencyId'] },
          companyCurrency.settings,
          context.lang
        )
      : undefined;
    const [customers, activityByTable, hierarchy] = await Promise.all([
      customerModel
        .aggregate<CustomersWithoutSalesRow & { customerId: string }>([
          { $match: activeAnalysisMatch },
          {
            $project: {
              _id: 0,
              customerId: '$Id',
              alias: { $ifNull: ['$alias', null] },
              customerName: { $ifNull: ['$FullName', null] },
              consolidatedCustomer: context.companySettings?.consolidatedCustomer === false
                ? { $literal: null }
                : { $ifNull: ['$consolidatedCustomer', null] },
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
            ...(currencyExpressions ? [
              { $addFields: { _reportCurrency: currencyExpressions.currency, _reportCurrencyAllowed: currencyExpressions.allowed } },
              { $match: { _reportCurrencyAllowed: true } },
            ] : []),
            { $sort: { TxnDate: -1, Id: -1 } },
            {
              $group: {
                _id: { customerId: '$CustomerId', customerName: '$CustomerName' },
                soldInPeriod: { $max: { $gte: ['$TxnDate', startDate] } },
                lastPurchaseDate: { $first: '$TxnDate' },
                lastPurchaseAmount: { $first: { $convert: { input: amount, to: 'double', onError: null, onNull: null } } },
                ...(currencyExpressions ? { currency: { $first: '$_reportCurrency' } } : {}),
              },
            },
          ]).exec();
      })),
      loadCustomerHierarchy(context.externalDb, context.tenantConnection),
    ]);

    const activityById = new Map<string, CustomerActivity>();
    const activityWithoutId = new Map<string, CustomerActivity>();
    const mergeActivity = (first?: CustomerActivity, second?: CustomerActivity) => {
      if (!first) return second;
      if (!second) return first;
      const latest = second.lastPurchaseDate > first.lastPurchaseDate ? second : first;
      return { ...latest, soldInPeriod: first.soldInPeriod || second.soldInPeriod };
    };
    for (const sale of activityByTable.flat()) {
      const id = normalizeCustomerLookup(sale._id.customerId);
      const name = normalizeCustomerLookup(sale._id.customerName);
      const map = id ? activityById : activityWithoutId;
      const key = id ?? name;
      if (key) map.set(key, mergeActivity(map.get(key), sale)!);
    }

    const groupsByName = new Map<string, Set<string>>();
    const customerGroups = customers.map((customer, index) => {
      const consolidatedCustomer = context.companySettings?.consolidatedCustomer === true &&
        typeof customer.consolidatedCustomer === 'string'
        ? customer.consolidatedCustomer.trim()
        : '';
      const key = consolidatedCustomer ? `group:${consolidatedCustomer}` : `customer:${index}`;
      const name = normalizeCustomerLookup(customer.customerName);
      if (name) {
        const keys = groupsByName.get(name) ?? new Set<string>();
        keys.add(key);
        groupsByName.set(name, keys);
      }
      return { consolidatedCustomer, key };
    });

    const groups = new Map<string, { row: CustomersWithoutSalesRow; activity?: CustomerActivity; customerId?: string }>();
    customers.forEach(({ customerId, ...customer }, index) => {
      const id = normalizeCustomerLookup(customerId);
      const name = normalizeCustomerLookup(customer.customerName);
      // Solo un nombre inequívoco entre grupos puede atribuir una venta sin ID.
      const sales = mergeActivity(
        id ? activityById.get(id) : undefined,
        name && groupsByName.get(name)?.size === 1 ? activityWithoutId.get(name) : undefined
      );
      const { consolidatedCustomer, key } = customerGroups[index];
      const group = groups.get(key);
      if (group) {
        group.activity = mergeActivity(group.activity, sales);
      } else {
        groups.set(key, {
          row: consolidatedCustomer
            ? { ...customer, alias: null, executive: null, customerName: consolidatedCustomer, consolidatedCustomer }
            : customer,
          activity: sales,
          customerId: consolidatedCustomer ? undefined : customerId,
        });
      }
    });

    const data = [...groups.values()]
      .filter(group => !group.activity?.soldInPeriod)
      .sort((a, b) => hierarchy.compare(a.customerId, b.customerId))
      .map(({ row, activity, customerId }) => ({
        ...row,
        ...(customerId ? {
          customerHierarchy: hierarchy.label(customerId, context.lang),
          ...hierarchy.fields(customerId, String(context.externalDb._id)),
        } : row.consolidatedCustomer && context.companySettings?.consolidatedCustomer === true
          ? { customerFamilyGrouped: true } : {}),
        lastPurchaseDate: activity?.lastPurchaseDate ?? null,
        lastPurchaseAmount: activity?.lastPurchaseAmount ?? null,
        ...(currencyExpressions ? { currency: activity?.currency ?? null } : {}),
      }));

    return { report: this.definition.key, filters, data };
  },
};

export default customersWithoutSalesReportStrategy;

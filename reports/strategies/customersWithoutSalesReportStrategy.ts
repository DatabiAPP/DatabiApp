import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';

export interface CustomersWithoutSalesFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface CustomersWithoutSalesRow {
  alias: string | null;
  customerName: string | null;
  executive: string | null;
  lastPurchaseDate: Date | null;
}

interface CustomerActivity {
  _id: {
    customerId?: string;
    customerName?: string;
  };
  lastPurchaseDate: Date;
}

function parseDate(value: unknown, fieldName: string, lang?: string): Date {
  const t = getServerTexts(lang);
  assertOrThrow(
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    400,
    t.REPORT_DATE_FORMAT(fieldName)
  );
  const date = new Date(`${value}T00:00:00.000Z`);
  assertOrThrow(!Number.isNaN(date.getTime()), 400, t.REPORT_DATE_INVALID(fieldName));
  return date;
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

function activityKey(customerId?: string, customerName?: string): string | undefined {
  return customerId || customerName;
}

const customersWithoutSalesReportStrategy: ReportStrategy<
  CustomersWithoutSalesFilters,
  CustomersWithoutSalesRow
> = {
  definition: {
    key: 'customers-without-sales',
    label: 'Clientes sin ventas',
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  },

  validateFilters(filters, lang) {
    const t = getServerTexts(lang);
    const startDate = parseDate(filters.startDate, 'startDate', lang);
    const endDate = parseDate(filters.endDate, 'endDate', lang);
    assertOrThrow(startDate <= endDate, 400, t.REPORT_DATE_RANGE_INVALID);

    return {
      ...filters,
      startDate: filters.startDate as string,
      endDate: filters.endDate as string,
    };
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const customerTable = context.externalDb.tables.find(table => table.name === 'Customer');
    const invoiceTable = context.externalDb.tables.find(table => table.name === 'Invoice');
    assertOrThrow(customerTable, 404, t.ERR_TABLE_NOT_FOUND('Customer'));
    assertOrThrow(invoiceTable, 404, t.ERR_TABLE_NOT_FOUND('Invoice'));

    const startDate = parseDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const customerModel = getDynamicModel(
      context.externalDb,
      context.tenantConnection,
      customerTable
    );
    const invoiceModel = getDynamicModel(
      context.externalDb,
      context.tenantConnection,
      invoiceTable
    );

    const [customers, periodSales, previousSales] = await Promise.all([
      customerModel
        .aggregate<CustomersWithoutSalesRow & { customerId: string }>([
          {
            $project: {
              _id: 0,
              customerId: '$Id',
              alias: { $ifNull: ['$alias', null] },
              customerName: { $ifNull: ['$FullName', null] },
              executive: { $ifNull: ['$SalesRepName', null] },
            },
          },
          { $sort: { customerName: 1, alias: 1 } },
        ])
        .exec(),
      invoiceModel
        .aggregate<CustomerActivity>([
          { $match: { TxnDate: { $gte: startDate, $lt: endExclusive } } },
          {
            $group: {
              _id: {
                customerId: '$CustomerId',
                customerName: '$CustomerName',
              },
              lastPurchaseDate: { $max: '$TxnDate' },
            },
          },
        ])
        .exec(),
      invoiceModel
        .aggregate<CustomerActivity>([
          { $match: { TxnDate: { $lt: startDate } } },
          {
            $group: {
              _id: {
                customerId: '$CustomerId',
                customerName: '$CustomerName',
              },
              lastPurchaseDate: { $max: '$TxnDate' },
            },
          },
        ])
        .exec(),
    ]);

    const periodSaleKeys = new Set(
      periodSales
        .map(sale => activityKey(sale._id.customerId, sale._id.customerName))
        .filter((key): key is string => Boolean(key))
    );
    const previousSaleDates = new Map<string, Date>();
    for (const sale of previousSales) {
      const key = activityKey(sale._id.customerId, sale._id.customerName);
      if (key) previousSaleDates.set(key, sale.lastPurchaseDate);
    }

    const data = customers
      .filter(customer => {
        const customerKey = activityKey(customer.customerId, customer.customerName ?? undefined);
        return !customerKey || !periodSaleKeys.has(customerKey);
      })
      .map(({ customerId, ...customer }) => ({
        ...customer,
        lastPurchaseDate:
          previousSaleDates.get(customerId) ??
          previousSaleDates.get(customer.customerName ?? '') ??
          null,
      }));

    return { report: this.definition.key, filters, data };
  },
};

export default customersWithoutSalesReportStrategy;

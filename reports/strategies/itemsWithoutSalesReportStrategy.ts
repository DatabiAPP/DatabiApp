import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';

export interface ItemsWithoutSalesFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface ItemsWithoutSalesRow {
  code: string | null;
  description: string | null;
  lastSaleDate: Date | null;
}

interface ItemActivity {
  _id: {
    itemId?: string;
    itemName?: string;
  };
  lastSaleDate: Date;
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

function activityKey(itemId?: string, itemName?: string): string | undefined {
  return itemId || itemName;
}

const itemsWithoutSalesReportStrategy: ReportStrategy<
  ItemsWithoutSalesFilters,
  ItemsWithoutSalesRow
> = {
  definition: {
    key: 'items-without-sales',
    label: 'Artículos sin ventas',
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
    const itemTable = context.externalDb.tables.find(table => table.name === 'ItemInventory');
    const lineTable = context.externalDb.tables.find(table => table.name === 'InvoiceLineItem');
    const invoiceTable = context.externalDb.tables.find(table => table.name === 'Invoice');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);
    assertOrThrow(lineTable, 404, t.REPORT_INVOICE_LINE_TABLE_NOT_FOUND);
    assertOrThrow(invoiceTable, 404, t.REPORT_INVOICE_TABLE_NOT_FOUND);

    const startDate = parseDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const itemModel = getDynamicModel(context.externalDb, context.tenantConnection, itemTable);
    const lineModel = getDynamicModel(context.externalDb, context.tenantConnection, lineTable);
    const invoiceCollection = DynamicModelRegistry.getInstance().getCollectionName(
      invoiceTable.name,
      String(context.externalDb._id)
    );

    const activityPipeline = (dateFilter: Record<string, unknown>) => [
      {
        $lookup: {
          from: invoiceCollection,
          localField: 'InvoiceId',
          foreignField: 'Id',
          as: 'invoice',
        },
      },
      { $unwind: '$invoice' },
      { $match: { 'invoice.TxnDate': dateFilter } },
      {
        $group: {
          _id: { itemId: '$ItemId', itemName: '$ItemName' },
          lastSaleDate: { $max: '$invoice.TxnDate' },
        },
      },
    ];

    const [items, periodSales, previousSales] = await Promise.all([
      itemModel
        .aggregate<ItemsWithoutSalesRow & { itemId: string }>([
          {
            $project: {
              _id: 0,
              itemId: '$Id',
              code: { $ifNull: ['$Name', null] },
              description: { $ifNull: ['$SalesDesc', null] },
            },
          },
          { $sort: { code: 1 } },
        ])
        .exec(),
      lineModel
        .aggregate<ItemActivity>(activityPipeline({ $gte: startDate, $lt: endExclusive }))
        .exec(),
      lineModel.aggregate<ItemActivity>(activityPipeline({ $lt: startDate })).exec(),
    ]);

    const periodSaleKeys = new Set(
      periodSales
        .map(sale => activityKey(sale._id.itemId, sale._id.itemName))
        .filter((key): key is string => Boolean(key))
    );
    const previousSaleDates = new Map<string, Date>();
    for (const sale of previousSales) {
      const key = activityKey(sale._id.itemId, sale._id.itemName);
      if (key) previousSaleDates.set(key, sale.lastSaleDate);
    }

    const data = items
      .filter(item => !periodSaleKeys.has(activityKey(item.itemId, item.code ?? undefined) ?? ''))
      .map(({ itemId, ...item }) => ({
        ...item,
        lastSaleDate:
          previousSaleDates.get(itemId) ?? previousSaleDates.get(item.code ?? '') ?? null,
      }));

    return { report: this.definition.key, filters, data };
  },
};

export default itemsWithoutSalesReportStrategy;

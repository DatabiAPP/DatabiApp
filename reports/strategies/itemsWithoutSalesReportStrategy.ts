import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { getReportDynamicModel } from '../reportModelUtils.js';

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

function activityKey(itemId?: string, itemName?: string): string | undefined {
  return itemId || itemName;
}

const itemsWithoutSalesReportStrategy: ReportStrategy<
  ItemsWithoutSalesFilters,
  ItemsWithoutSalesRow
> = {
  definition: {
    key: 'items-without-sales',
    name: 'items-without-sales',
    endpoint: '/reports/items-without-sales/run',
    requiredSourceTable: 'ItemInventory',
    parameterTables: ['ItemInventory'],
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'description', label: 'Description' },
      { key: 'lastSaleDate', label: 'Last sale', type: 'date' },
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
    const itemTable = context.externalDb.tables.find(table => table.name === 'ItemInventory');
    const lineTable = context.externalDb.tables.find(table => table.name === 'InvoiceLineItem');
    const invoiceTable = context.externalDb.tables.find(table => table.name === 'Invoice');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);
    assertOrThrow(lineTable, 404, t.REPORT_INVOICE_LINE_TABLE_NOT_FOUND);
    assertOrThrow(invoiceTable, 404, t.REPORT_INVOICE_TABLE_NOT_FOUND);

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const itemModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      itemTable
    );
    const lineModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      lineTable
    );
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

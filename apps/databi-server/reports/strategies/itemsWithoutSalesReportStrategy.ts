import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import { getReportDynamicModel } from '../reportModelUtils.js';
import {
  activeAnalysisMatch,
  queryItemDocumentActivity,
  getLatestItemActivity,
  loadItemReferenceLookup,
} from '../noSalesReportUtils.js';
import { buildEnabledItemTypeFilter } from '../../services/itemTypeReadService.js';

export interface ItemsWithoutSalesFilters extends Record<string, unknown> {
  startDate: string;
  endDate: string;
}

export interface ItemsWithoutSalesRow {
  code: string | null;
  description: string | null;
  lastSaleDate: Date | null;
  lastSaleQuantity: number | null;
  lastPurchaseDate: Date | null;
  lastPurchaseQuantity: number | null;
}

const itemsWithoutSalesReportStrategy: ReportStrategy<
  ItemsWithoutSalesFilters,
  ItemsWithoutSalesRow
> = {
  definition: {
    key: 'items-without-sales',
    name: 'items-without-sales',
    endpoint: '/reports/items-without-sales/run',
    requiredSourceTable: 'Items',
    parameterTables: ['Items'],
    viewFeatures: { totals: false, pivot: false, ranking: false },
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'description', label: 'Description' },
      { key: 'lastSaleDate', label: 'Last sale', type: 'date' },
      { key: 'lastSaleQuantity', label: 'Last sale quantity', type: 'number', format: 'number' },
      { key: 'lastPurchaseDate', label: 'Last purchase', type: 'date' },
      { key: 'lastPurchaseQuantity', label: 'Last purchase quantity', type: 'number', format: 'number' },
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
    const itemTable = context.externalDb.tables.find(table => table.name === 'Items');
    const lineTable = context.externalDb.tables.find(table => table.name === 'InvoiceLineItem');
    const invoiceTable = context.externalDb.tables.find(table => table.name === 'Invoice');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);
    assertOrThrow(lineTable, 404, t.REPORT_INVOICE_LINE_TABLE_NOT_FOUND);
    assertOrThrow(invoiceTable, 404, t.REPORT_INVOICE_TABLE_NOT_FOUND);
    const itemFilter = buildEnabledItemTypeFilter(
      context.companySettings && { configured: true, settings: context.companySettings }
    );

    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const itemModel = getReportDynamicModel(
      context.externalDb,
      context.tenantConnection,
      itemTable
    );
    const itemLookup = await loadItemReferenceLookup(context);
    const [items, invoiceActivity, receiptActivity, purchaseActivity] = await Promise.all([
      itemModel
        .aggregate<ItemsWithoutSalesRow & { itemId: string }>([
          ...(Object.keys(itemFilter).length ? [{ $match: itemFilter }] : []),
          { $match: activeAnalysisMatch },
          { $match: { $expr: { $gt: [{ $convert: { input: '$QuantityOnHand', to: 'double', onError: null, onNull: null } }, 0] } } },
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
      queryItemDocumentActivity(context, 'Invoice', 'InvoiceLineItem', 'InvoiceId', startDate, endExclusive, true, itemLookup),
      queryItemDocumentActivity(context, 'SalesReceipt', 'SalesReceiptLineItem', 'SalesReceiptId', startDate, endExclusive, true, itemLookup),
      queryItemDocumentActivity(context, 'Bill', 'BillLineItem', 'BillId', startDate, endExclusive, false, itemLookup),
    ]);

    const sales = getLatestItemActivity([...invoiceActivity, ...receiptActivity]);
    const purchases = getLatestItemActivity(purchaseActivity);

    const data = items
      .filter(item => !(sales.get(item.itemId) ?? sales.get(item.code ?? ''))?.soldInPeriod)
      .map(({ itemId, ...item }) => {
        const sale = sales.get(itemId) ?? sales.get(item.code ?? '');
        const purchase = purchases.get(itemId) ?? purchases.get(item.code ?? '');
        return {
          ...item,
          lastSaleDate: sale?.lastDate ?? null,
          lastSaleQuantity: sale?.lastQuantity ?? null,
          lastPurchaseDate: purchase?.lastDate ?? null,
          lastPurchaseQuantity: purchase?.lastQuantity ?? null,
        };
      });

    return { report: this.definition.key, filters, data };
  },
};

export default itemsWithoutSalesReportStrategy;

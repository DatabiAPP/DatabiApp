import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { getReportDynamicModel } from '../reportModelUtils.js';

export type ItemListReportFilters = Record<string, unknown>;

export interface ItemListReportRow {
  code: string | null;
  salesDescription: string | null;
  availableQuantity: number;
  price: number;
  suggestedPrice: number | null;
  iva: string | null;
}

const itemListReportStrategy: ReportStrategy<ItemListReportFilters, ItemListReportRow> = {
  definition: {
    key: 'item-list',
    name: 'item-list',
    endpoint: '/reports/item-list/run',
    requiredSourceTable: 'ItemInventory',
    parameterTables: ['ItemInventory'],
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'salesDescription', label: 'Description' },
      { key: 'availableQuantity', label: 'Available quantity', type: 'number' },
      { key: 'price', label: 'Price', type: 'number' },
      { key: 'suggestedPrice', label: 'Suggested price', type: 'number' },
      { key: 'iva', label: 'VAT', type: 'number' },
    ],
    filters: [],
  },

  validateFilters(filters) {
    return { ...filters };
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const itemTable = context.externalDb.tables.find(table => table.name === 'ItemInventory');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);

    const model = getReportDynamicModel(context.externalDb, context.tenantConnection, itemTable);
    const numberExpression = (field: string) => ({
      $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
    });

    const data = await model
      .aggregate<ItemListReportRow>([
        {
          $project: {
            _id: 0,
            code: { $ifNull: ['$Name', null] },
            salesDescription: { $ifNull: ['$SalesDesc', null] },
            availableQuantity: numberExpression('QuantityOnHand'),
            price: numberExpression('SalesPrice'),
            suggestedPrice: {
              $cond: [
                { $ne: [{ $type: '$publicPrice' }, 'missing'] },
                numberExpression('publicPrice'),
                null,
              ],
            },
            iva: { $ifNull: ['$SalesTaxCodeName', null] },
          },
        },
        { $sort: { code: 1 } },
      ])
      .exec();

    return { report: this.definition.key, filters, data };
  },
};

export default itemListReportStrategy;

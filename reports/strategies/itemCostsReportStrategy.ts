import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';
import { getReportDynamicModel } from '../reportModelUtils.js';
import { buildEnabledItemTypeFilter } from '../../services/itemTypeReadService.js';

export type ItemCostsReportFilters = Record<string, unknown>;

export interface ItemCostsReportRow {
  code: string | null;
  salesDescription: string | null;
  availableQuantity: number;
  cost: number;
  inventoryValue: number;
}

const itemCostsReportStrategy: ReportStrategy<ItemCostsReportFilters, ItemCostsReportRow> = {
  definition: {
    key: 'item-costs',
    name: 'item-costs',
    endpoint: '/reports/item-costs/run',
    requiredSourceTable: 'Items',
    parameterTables: ['Items'],
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'salesDescription', label: 'Description' },
      { key: 'availableQuantity', label: 'Available quantity', type: 'number', format: 'number' },
      { key: 'cost', label: 'Cost', type: 'number' },
      { key: 'inventoryValue', label: 'Inventory value', type: 'number' },
    ],
    filters: [],
  },

  validateFilters(filters) {
    return { ...filters };
  },

  async execute(filters, context) {
    const t = getServerTexts(context.lang);
    const itemTable = context.externalDb.tables.find(table => table.name === 'Items');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);

    const model = getReportDynamicModel(context.externalDb, context.tenantConnection, itemTable);
    const itemFilter = buildEnabledItemTypeFilter(
      context.companySettings && { configured: true, settings: context.companySettings }
    );
    const numberExpression = (field: string) => ({
      $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
    });
    const availableQuantity = numberExpression('QuantityOnHand');
    const cost = numberExpression('PurchaseCost');

    const data = await model
      .aggregate<ItemCostsReportRow>([
        ...(Object.keys(itemFilter).length ? [{ $match: itemFilter }] : []),
        { $match: { QuantityOnHand: { $type: 'number' }, PurchaseCost: { $type: 'number' } } },
        {
          $project: {
            _id: 0,
            code: { $ifNull: ['$Name', null] },
            salesDescription: { $ifNull: ['$SalesDesc', null] },
            availableQuantity,
            cost,
            inventoryValue: { $multiply: [availableQuantity, cost] },
          },
        },
        { $sort: { code: 1 } },
      ])
      .exec();

    return { report: this.definition.key, filters, data };
  },
};

export default itemCostsReportStrategy;

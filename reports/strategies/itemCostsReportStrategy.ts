import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';
import DynamicModelRegistry from '../../utils/dynamicModelRegistry.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import type { ReportStrategy } from '../reportTypes.js';

export type ItemCostsReportFilters = Record<string, unknown>;

export interface ItemCostsReportRow {
  code: string | null;
  salesDescription: string | null;
  availableQuantity: number;
  cost: number;
  inventoryValue: number;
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

const itemCostsReportStrategy: ReportStrategy<ItemCostsReportFilters, ItemCostsReportRow> = {
  definition: {
    key: 'item-costs',
    name: 'item-costs',
    endpoint: '/reports/item-costs/run',
    requiredSourceTable: 'ItemInventory',
    parameterTables: ['ItemInventory'],
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'salesDescription', label: 'Description' },
      { key: 'availableQuantity', label: 'Available quantity', type: 'number' },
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
    const itemTable = context.externalDb.tables.find(table => table.name === 'ItemInventory');
    assertOrThrow(itemTable, 404, t.REPORT_ITEM_TABLE_NOT_FOUND);

    const model = getDynamicModel(context.externalDb, context.tenantConnection, itemTable);
    const numberExpression = (field: string) => ({
      $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
    });
    const availableQuantity = numberExpression('QuantityOnHand');
    const cost = numberExpression('PurchaseCost');

    const data = await model
      .aggregate<ItemCostsReportRow>([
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

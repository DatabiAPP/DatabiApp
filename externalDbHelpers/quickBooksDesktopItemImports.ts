import { itemsTableSchema, quickBooksDesktopItemImports, requiredItemFields } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import type { TableImport } from './originStrategyHandlers.js';

const stockFields = [
  'QuantityOnHand',
  'QuantityOnOrder',
  'QuantityOnSalesOrder',
  'ReorderPoint',
  'TotalValue',
  'InventoryDate',
  'AverageCost',
  'Max',
];

export const itemImports: readonly TableImport[] = Object.entries(quickBooksDesktopItemImports).map(
  ([name, route]) => {
    const tracksStock = route.itemType === 'inventory' || route.itemType === 'inventory_assembly';
    const inapplicableFields = tracksStock ? [] : stockFields;
    return {
      storageTable: route.storageTable,
      source: { name, params: [], progressiveSyncField: 'TimeModified', initiallySynced: false },
      inapplicableFields,
      discriminatorField: 'ItemType',
      normalize(record) {
        const item: Record<string, unknown> = {};
        for (const field of itemsTableSchema.fields) {
          if (inapplicableFields.includes(field.name)) continue;
          const value =
            record[field.name] ??
            (field.name === 'SalesDesc' && route.itemType === 'group'
              ? record.ItemDesc
              : undefined);
          if (value == null) continue;
          if (field.name === 'ItemLines' && typeof value === 'object') {
            item[field.name] = JSON.stringify(value);
          } else {
            item[field.name] = value;
          }
        }
        item.ItemType = route.itemType;
        for (const field of requiredItemFields) {
          const value = item[field];
          if (typeof value !== 'string' || !value.trim()) {
            throw new Error(getServerTexts().ERR_ITEM_IMPORT_INVALID(field));
          }
        }
        return item;
      },
    };
  }
);

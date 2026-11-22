import type { ITableImportDefinition, ITablexParamsSuggestions } from "./defaultTablesByExternalDb";
import type { IParam } from "./externalDb";

export const itemTypes = [
  "inventory",
  "inventory_assembly",
  "non_inventory",
  "service",
  "other_charge",
  "group",
] as const;

export type ItemType = (typeof itemTypes)[number];

export const requiredItemFields = ["Id", "Name", "ItemType"] as const;

export const itemInventoryFields: IParam[] = [
  { name: "Id", type: "string", isKey: true, visible: true },
  { name: "TimeCreated", type: "date" },
  { name: "TimeModified", configurationParam: true, type: "date" },
  { name: "EditSequence", configurationParam: true, type: "string" },
  { name: "Name", type: "string", visible: true },
  { name: "FullName", type: "string" },
  { name: "BarCode", configurationParam: true, type: "string" },
  { name: "IsActive", type: "boolean" },
  { name: "ClassId", configurationParam: true, type: "string" },
  { name: "ClassName", configurationParam: true, type: "string" },
  { name: "ParentId", configurationParam: true, type: "string" },
  { name: "ParentName", configurationParam: true, type: "string" },
  { name: "Sublevel", type: "number" },
  { name: "ManufacturerPartNumber", configurationParam: true, type: "string" },
  { name: "UnitOfMeasureSetId", configurationParam: true, type: "string" },
  { name: "UnitOfMeasureSetName", type: "string" },
  { name: "IsTaxIncluded", configurationParam: true, type: "boolean" },
  { name: "SalesTaxCodeId", configurationParam: true, type: "string" },
  { name: "SalesTaxCodeName", type: "string" },
  { name: "SalesDesc", type: "string", visible: true },
  { name: "SalesPrice", type: "number", visible: true },
  { name: "IncomeAccountId", configurationParam: true, type: "string" },
  { name: "IncomeAccountName", type: "string" },
  { name: "PurchaseDesc", type: "string" },
  { name: "PurchaseCost", type: "number" },
  { name: "PurchaseTaxCodeId", configurationParam: true, type: "string" },
  { name: "PurchaseTaxCodeName", configurationParam: true, type: "string" },
  { name: "COGSAccountId", configurationParam: true, type: "string" },
  { name: "COGSAccountName", configurationParam: true, type: "string" },
  { name: "PrefVendorId", configurationParam: true, type: "string" },
  { name: "PrefVendorName", configurationParam: true, type: "string" },
  { name: "AssetAccountId", configurationParam: true, type: "string" },
  { name: "AssetAccountName", type: "string" },
  { name: "ReorderPoint", type: "number" },
  { name: "QuantityOnHand", type: "number", visible: true },
  { name: "TotalValue", type: "number" },
  { name: "InventoryDate", configurationParam: true, type: "date" },
  { name: "AverageCost", type: "number" },
  { name: "QuantityOnOrder", type: "number" },
  { name: "QuantityOnSalesOrder", type: "number" },
];

export const itemsTableSchema: ITablexParamsSuggestions = {
  table: "Items",
  alias: "Artículos",
  visible: true,
  detailPresentation: { inlineEdit: true, trailingParameters: ["VATRate", "clientMargin"] },
  fields: [
    ...itemInventoryFields.map((field) => ({ ...field })),
    { name: "ItemType", type: "string", visible: true },
    { name: "ExternalGUID", type: "string", configurationParam: true },
    { name: "AccountId", type: "string", configurationParam: true },
    { name: "AccountName", type: "string" },
    { name: "ExpenseAccountId", type: "string", configurationParam: true },
    { name: "ExpenseAccountName", type: "string" },
    { name: "SpecialItemType", type: "string" },
    { name: "Price", type: "number" },
    { name: "PricePercent", type: "number" },
    { name: "IsPrintItemsInGroup", type: "boolean" },
    { name: "ItemLines", type: "string" },
  ],
};

export const quickBooksDesktopItemImports = {
  ItemInventory: { storageTable: itemsTableSchema.table, itemType: "inventory" },
  ItemInventoryAssembly: { storageTable: itemsTableSchema.table, itemType: "inventory_assembly" },
  ItemNonInventory: { storageTable: itemsTableSchema.table, itemType: "non_inventory" },
  ItemService: { storageTable: itemsTableSchema.table, itemType: "service" },
  ItemOtherCharge: { storageTable: itemsTableSchema.table, itemType: "other_charge" },
  ItemGroup: { storageTable: itemsTableSchema.table, itemType: "group" },
} as const satisfies Record<string, ITableImportDefinition & { itemType: ItemType }>;

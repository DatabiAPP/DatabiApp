const assert = require("node:assert/strict");
const test = require("node:test");
const {
  defaultTablesByExternalDb,
  getTableAliasEntry,
  getTableValueAlias,
  itemsTableSchema,
  itemTypes,
  requiredItemFields,
  quickBooksDesktopItemImports,
} = require("../dist/index.js");
const { TypeOfOriginEnum } = require("../dist/externalDb.js");
const { itemInventoryFields } = require("../dist/itemsTableSchema.js");

test("Items has Spanish labels for all fields and all six article types", () => {
  const entry = getTableAliasEntry(TypeOfOriginEnum.quickbooks_desktop, itemsTableSchema.table, "es");
  for (const field of itemsTableSchema.fields) {
    assert.ok(entry.fields[field.name], field.name);
  }
  assert.deepEqual(Object.keys(entry.valueAliases.ItemType).sort(), [...itemTypes].sort());
  assert.equal(getTableValueAlias(entry.valueAliases.ItemType, "inventory_assembly"), "Ensamblaje de inventario");
  assert.equal(getTableValueAlias(entry.valueAliases.ItemType, "unknown"), undefined);
  assert.equal(getTableValueAlias(entry.valueAliases.ItemType, "constructor"), undefined);
});

test("Items preserves inventory fields and declares the fields needed by other subtypes", () => {
  const nativeTables = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop];
  const fieldsByName = new Map(itemsTableSchema.fields.map((field) => [field.name, field]));

  assert.equal(itemsTableSchema.table, "Items");
  assert.equal(fieldsByName.size, itemsTableSchema.fields.length);
  for (const field of itemInventoryFields) {
    assert.deepEqual(fieldsByName.get(field.name), field);
  }
  assert.deepEqual(
    Object.fromEntries(itemsTableSchema.fields.slice(itemInventoryFields.length).map(({ name, type }) => [name, type])),
    {
      ItemType: "string",
      ExternalGUID: "string",
      AccountId: "string",
      AccountName: "string",
      ExpenseAccountId: "string",
      ExpenseAccountName: "string",
      SpecialItemType: "string",
      Price: "number",
      PricePercent: "number",
      IsPrintItemsInGroup: "boolean",
      ItemLines: "string",
    },
  );
  assert.deepEqual(itemsTableSchema.fields.filter(({ isKey }) => isKey).map(({ name }) => name), ["Id"]);
  assert.deepEqual(requiredItemFields, ["Id", "Name", "ItemType"]);
  assert.deepEqual(itemTypes, ["inventory", "inventory_assembly", "non_inventory", "service", "other_charge", "group"]);
  assert.equal(itemsTableSchema.progressiveSyncField, undefined);
  assert.equal(nativeTables.filter(({ table }) => table === itemsTableSchema.table).length, 1);
  assert.ok(nativeTables.every(({ table }) => !Object.hasOwn(quickBooksDesktopItemImports, table)));
});

test("all six native route definitions target Items and stay separate from the visible catalog", () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(quickBooksDesktopItemImports).map(([table, route]) => [table, route.itemType])),
    {
      ItemInventory: "inventory",
      ItemInventoryAssembly: "inventory_assembly",
      ItemNonInventory: "non_inventory",
      ItemService: "service",
      ItemOtherCharge: "other_charge",
      ItemGroup: "group",
    },
  );
  for (const route of Object.values(quickBooksDesktopItemImports)) {
    assert.equal(route.storageTable, itemsTableSchema.table);
  }
  const nativeTables = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop];
  assert.ok(nativeTables.every(({ storageTable }) => storageTable === undefined));
});

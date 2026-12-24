const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  BASE_CURRENCY_AMOUNT_ALIAS_ES,
  TypeOfOriginEnum,
  defaultTablesByExternalDb,
  formatBaseCurrencyAmountLabel,
  getTableAliasEntry,
  getTableFieldAlias,
  quickBooksDesktopBaseCurrencySalesTables,
} = require("../dist/index.js");

test("Stage 1 sales tables expose read-only base-currency field alias without defaultParams", () => {
  assert.equal(AMOUNT_IN_BASE_CURRENCY_FIELD, "amountInBaseCurrency");
  assert.equal(BASE_CURRENCY_AMOUNT_ALIAS_ES, "Monto en Moneda Base");
  assert.deepEqual(quickBooksDesktopBaseCurrencySalesTables, [
    "Invoice",
    "InvoiceLineItem",
    "CreditMemo",
    "CreditMemoLineItem",
    "SalesReceipt",
    "SalesReceiptLineItem",
  ]);

  const tables = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop];
  for (const tableName of quickBooksDesktopBaseCurrencySalesTables) {
    const entry = getTableAliasEntry(TypeOfOriginEnum.quickbooks_desktop, tableName);
    assert.equal(entry?.fields?.[AMOUNT_IN_BASE_CURRENCY_FIELD], BASE_CURRENCY_AMOUNT_ALIAS_ES, tableName);
    assert.equal(
      getTableFieldAlias(TypeOfOriginEnum.quickbooks_desktop, tableName, AMOUNT_IN_BASE_CURRENCY_FIELD),
      BASE_CURRENCY_AMOUNT_ALIAS_ES,
      tableName
    );
    const schema = tables.find((table) => table.table === tableName);
    assert.ok(schema, `Missing catalog entry for ${tableName}`);
    assert.equal(
      (schema.defaultParams ?? []).some((param) => param.name === AMOUNT_IN_BASE_CURRENCY_FIELD),
      false,
      `${tableName} must not expose ${AMOUNT_IN_BASE_CURRENCY_FIELD} as an editable defaultParam`
    );
  }

  assert.equal(formatBaseCurrencyAmountLabel("CRC"), "Monto CRC");
  assert.equal(formatBaseCurrencyAmountLabel("usd"), "Monto USD");
  assert.equal(formatBaseCurrencyAmountLabel("EUR"), "Monto EUR");
  assert.equal(formatBaseCurrencyAmountLabel(""), BASE_CURRENCY_AMOUNT_ALIAS_ES);
  assert.equal(formatBaseCurrencyAmountLabel(undefined), BASE_CURRENCY_AMOUNT_ALIAS_ES);
});

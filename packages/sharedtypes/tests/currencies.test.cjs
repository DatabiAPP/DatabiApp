const assert = require("node:assert/strict");
const test = require("node:test");
const currencies = require("../dist/currencies.js");
const publicApi = require("@dyland.blue/databi-sharedtypes");

for (const [name, api] of [["module", currencies], ["public API", publicApi]]) {
  test(`${name} normalizes EUR codes and names and exposes the euro symbol`, () => {
    for (const value of ["EUR", " eur ", "Euro", "euros"]) {
      assert.equal(api.normalizeCurrencyCode(value), "EUR", value);
      assert.equal(api.getCurrencySymbol(value), "€", value);
    }
  });

  test(`${name} preserves existing currency recognition`, () => {
    for (const [value, code, symbol] of [
      ["CRC", "CRC", "₡"],
      [" colón costarricense ", "CRC", "₡"],
      ["Costa Rica", "CRC", "₡"],
      ["USD", "USD", "$"],
      [" dólar ", "USD", "$"],
      ["US Dollar", "USD", "$"],
      ["Colón y dólar", "CRC", "₡"],
      ["otra", undefined, ""],
      ["neuro", undefined, ""],
      [null, undefined, ""],
    ]) {
      assert.equal(api.normalizeCurrencyCode(value), code, String(value));
      assert.equal(api.getCurrencySymbol(value), symbol, String(value));
    }
  });

  test(`${name} exposes a pattern usable to recognize EUR in data queries`, () => {
    const eur = api.currencyDefinitions.find(({ code }) => code === "EUR");
    assert.ok(eur);
    assert.match("Euros", new RegExp(eur.pattern, "i"));
  });
}

test("public report helpers recognize and format EUR using the shared definitions", () => {
  const row = { currency: " Euro " };
  assert.equal(publicApi.currencyCode(row), "EUR");
  assert.equal(publicApi.currencySymbol(row), "€");
  assert.equal(publicApi.excelNumberFormat("currency", row), '"€"#,##0.00');
  assert.equal(publicApi.currencyCode({ currency: "dólar" }), "USD");
  assert.equal(publicApi.currencySymbol({ currency: "colón" }), "₡");
});

test("the workspace package exposes the same runtime API to import and require", async () => {
  const esmApi = await import("@dyland.blue/databi-sharedtypes");
  for (const name of Object.keys(publicApi)) {
    assert.ok(name in esmApi, `Missing ESM export: ${name}`);
  }
  assert.equal(esmApi.getCurrencySymbol("EUR"), publicApi.getCurrencySymbol("EUR"));
});

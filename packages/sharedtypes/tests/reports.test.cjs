const assert = require("node:assert/strict");
const test = require("node:test");
const {
  getReportActiveGroups,
  getReportFilterOperators,
  isValidReportFilter,
  normalizeReportViewConfiguration,
  ReportFilterOperatorEnum,
  ReportPivotAggregationEnum,
  sumReportHomeCurrencyRows,
} = require("../dist/reports.js");
const {
  getTableFieldAlias,
  getTableAliasesForOrigin,
  getModelAliasEntry,
} = require("../dist/tableAliases.js");
const { defaultTablesByExternalDb } = require("../dist/defaultTablesByExternalDb.js");
const { TypeOfOriginEnum } = require("../dist/externalDb.js");
const { getReportTexts } = require("../dist/reportTexts.js");
const { excelNumberFormat, splitComparisonColumns } = require("../dist/reportExport.js");
const { getCurrencySymbol } = require("../dist/currencies.js");

test("customer type labels distinguish the native and virtual fields", () => {
  const origin = TypeOfOriginEnum.quickbooks_desktop;
  assert.equal(getTableFieldAlias(origin, "Customer", "clientType"), "Tipo de Cliente");
  assert.equal(getTableFieldAlias(origin, "Customer", "CustomerTypeName"), "Tipo de Cliente (QuickBooks)");
});

test("saved option filters round trip alongside legacy scalar conditions", () => {
  const legacy = { key: "brand", operator: "equals", value: "DC" };
  const filterBy = [
    legacy,
    { key: "province", operator: "notEquals", values: ["Heredia", "Cartago", "Heredia"] },
    { key: "active", operator: "equals", values: [] },
  ];
  const normalized = normalizeReportViewConfiguration({ filterBy }).filterBy;
  assert.deepEqual(normalized, [
    legacy,
    { key: "province", operator: "notEquals", value: "", values: ["Heredia", "Cartago"] },
    { key: "active", operator: "equals", value: "", values: [] },
  ]);
  assert.equal(isValidReportFilter({ ...normalized[2], values: ["yes"] }, "boolean"), false);
});

test("report vocabulary is shared and keeps labels specific to each report", () => {
  const texts = getReportTexts("es");
  assert.equal(getReportTexts(), texts);
  assert.equal(getReportTexts("unknown"), texts);
  assert.equal(texts.reportAliases.invoices.columns.iva, "IVA");
  assert.equal(texts.reportAliases["total-billing"].columns.iva, "Notas de crédito");
  assert.equal(texts.columnLabels.invoiceBilling, texts.reportAliases.invoices.name);
  assert.equal(
    texts.consolidatedHomeCurrencyApproximateCalculation("Σ(Total)"),
    "Σ(Total) − Σ(Excluidos)"
  );
});

test("QuickBooks exposes ReceivePayment fields required by billing and payments", () => {
  const definition = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop]
    .find(({ table }) => table === "ReceivePayment");
  assert.ok(definition);
  assert.deepEqual(
    definition.fields
      .filter(({ name }) => [
        "TxnDate",
        "CustomerId",
        "CustomerName",
        "TotalAmount",
        "CurrencyName",
        "ExchangeRate",
        "TotalAmountInHomeCurrency",
      ].includes(name))
      .map(({ name }) => name),
    [
      "CustomerId",
      "CustomerName",
      "TxnDate",
      "TotalAmount",
      "CurrencyName",
      "ExchangeRate",
      "TotalAmountInHomeCurrency",
    ]
  );
  const aliases = getTableAliasesForOrigin(TypeOfOriginEnum.quickbooks_desktop).ReceivePayment;
  assert.equal(aliases.alias, "Pago recibido");
  for (const field of definition.fields) assert.ok(aliases.fields[field.name], field.name);
});

test("export currency symbols and Excel formats use the same currency definitions", () => {
  for (const [currency, symbol] of [
    ["CRC", "₡"],
    [" usd ", "$"],
    ["Colón", "₡"],
    ["otra", ""],
  ]) {
    assert.equal(getCurrencySymbol(currency), symbol);
    assert.equal(
      excelNumberFormat("currency", { currency }),
      symbol ? `"${symbol}"#,##0.00` : "#,##0.00"
    );
  }
  assert.equal(getCurrencySymbol(null), "");
  assert.equal(excelNumberFormat("number", {}), "#,##0.00");
  assert.equal(excelNumberFormat("percent", {}), '0.00"%"');
});

test("comparison export groups measures without mutating columns", () => {
  const columns = [
    { key: "customer", label: "Cliente" },
    { key: "current_total", label: "Total · 2026" },
    { key: "previous_total_2025", label: "Total · 2025" },
    { key: "change_iva_2025", label: "IVA · Diferencia" },
  ];
  const original = structuredClone(columns);
  assert.deepEqual(splitComparisonColumns(columns), [
    {
      title: "Total",
      columns: [columns[0], { ...columns[1], label: "2026" }, { ...columns[2], label: "2025" }],
    },
    { title: "IVA", columns: [columns[0], { ...columns[3], label: "Diferencia" }] },
  ]);
  assert.deepEqual(columns, original);
  assert.deepEqual(splitComparisonColumns([columns[0]]), [{ columns: [columns[0]] }]);
});

test("geographic field labels omit the location prefix", () => {
  const origin = TypeOfOriginEnum.quickbooks_desktop;
  for (const [field, label] of [
    ["provincia", "Provincia"],
    ["canton", "Cantón"],
    ["distrito", "Distrito"],
  ]) {
    assert.equal(getTableFieldAlias(origin, "Customer", `location.${field}`), label);
    assert.equal(
      getTableAliasesForOrigin(origin).Customer.paramAliases[`location.${field}`],
      label
    );
  }
  assert.equal(getTableFieldAlias(origin, "Customer", "location.provinceId"), "Id Provincia");
  for (const [originKey, tables] of Object.entries(defaultTablesByExternalDb)) {
    for (const table of tables) {
      for (const parameter of table.defaultParams ?? []) {
        if (parameter.parameterType !== "geolocation" || !parameter.name) continue;
        for (const [field, label] of Object.entries(getModelAliasEntry("GeoRef").fields)) {
          assert.equal(
            getTableFieldAlias(Number(originKey), table.table, `${parameter.name}.${field}`),
            label
          );
        }
      }
    }
  }
});

test("report operator enums retain persisted values and determine valid choices", () => {
  const operators = new Set(Object.values(ReportFilterOperatorEnum));
  for (const type of ["number", "text", "boolean", "numeric_discrete"]) {
    assert.ok(getReportFilterOperators(type).every((operator) => operators.has(operator)));
  }
  assert.equal(ReportFilterOperatorEnum.between, "between");
  assert.equal(ReportPivotAggregationEnum.sum, "sum");
  assert.equal(ReportPivotAggregationEnum.average, "average");
});

test("operators follow report parameter types", () => {
  for (const type of ["number", "numeric_discrete", "numeric_continuous", "decimal", "integer"]) {
    assert.ok(getReportFilterOperators(type).includes("between"));
    assert.ok(!getReportFilterOperators(type).includes("contains"));
  }
  assert.ok(getReportFilterOperators("string").includes("contains"));
  assert.deepEqual(getReportFilterOperators("boolean"), [
    "equals",
    "notEquals",
    "isEmpty",
    "isNotEmpty",
  ]);
});

test("conditions reject empty, incompatible and invalid numeric values", () => {
  for (const type of ["number", "boolean", "category", "geolocation"]) {
    assert.equal(isValidReportFilter({ key: "value", operator: "isEmpty", value: "" }, type), true);
    assert.equal(
      isValidReportFilter({ key: "value", operator: "isNotEmpty", value: "" }, type),
      true
    );
  }
  const filter = { key: "amount", operator: "equals", value: "" };
  assert.equal(isValidReportFilter(filter, "number"), false);
  assert.equal(isValidReportFilter({ ...filter, value: "abc" }, "number"), false);
  assert.equal(isValidReportFilter({ ...filter, value: "0" }, "number"), true);
  assert.equal(
    isValidReportFilter({ ...filter, operator: "contains", value: "10" }, "number"),
    false
  );
  assert.equal(isValidReportFilter({ ...filter, value: "false" }, "boolean"), true);
  assert.equal(isValidReportFilter({ ...filter, value: "yes" }, "boolean"), false);
});

test("intervals accept decimals and negatives but require ordered finite bounds", () => {
  const filter = { key: "amount", operator: "between", value: "-2.5", secondValue: "0" };
  assert.equal(isValidReportFilter(filter, "decimal"), true);
  for (const secondValue of ["", " ", "-3", "Infinity", "abc"]) {
    assert.equal(isValidReportFilter({ ...filter, secondValue }, "decimal"), false);
  }
});

test("pivot compatibility preserves group order and never groups its column dimension", () => {
  const groups = [
    { key: "region", direction: "desc" },
    { key: "category", direction: "asc" },
  ];
  assert.deepEqual(
    getReportActiveGroups(groups, { key: "category", aggregation: "sum", rowMode: "detail" }),
    [groups[0]]
  );
  assert.deepEqual(
    getReportActiveGroups(groups, { key: "category", aggregation: "sum", rowMode: "columnTotals" }),
    []
  );
  assert.deepEqual(
    getReportActiveGroups(groups, { key: "", aggregation: "sum", rowMode: "columnTotals" }),
    groups
  );
  assert.equal(groups.length, 2);
});

test("template JSON round trip preserves hierarchy and repeated AND conditions", () => {
  const saved = {
    groupBy: [
      { key: "region", direction: "desc" },
      { key: "customer", direction: "asc" },
    ],
    filterBy: [
      { key: "amount", operator: "greaterThan", value: "-2" },
      { key: "amount", operator: "lessThan", value: "100" },
    ],
    pivotBy: "category",
    pivotAggregation: "sum",
    pivotRowMode: "detail",
  };
  const restored = normalizeReportViewConfiguration(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.groupBy, saved.groupBy);
  assert.deepEqual(restored.filterBy, saved.filterBy);
  assert.equal(restored.pivotBy, saved.pivotBy);
  assert.equal(restored.pivotRowMode, saved.pivotRowMode);
});

test("legacy and malformed templates normalize without unchecked casts", () => {
  const advanced = normalizeReportViewConfiguration({
    filterBy: [{ key: "country", operator: "isEmpty", value: "" }],
    ranking: { mode: "top", key: "amount", count: 3 },
    hiddenColumnKeys: ["phone", "phone", null],
    rowVisibility: "totals",
  });
  assert.equal(advanced.filterBy[0].operator, "isEmpty");
  assert.deepEqual(advanced.ranking, { mode: "top", key: "amount", count: 3 });
  assert.deepEqual(advanced.hiddenColumnKeys, ["phone"]);
  assert.equal(advanced.rowVisibility, "totals");
  assert.deepEqual(normalizeReportViewConfiguration({}).filterBy, []);
  const restored = normalizeReportViewConfiguration({
    groupBy: [
      null,
      { key: "region", direction: "asc" },
      { key: "region", direction: "desc" },
      { key: "", direction: "asc" },
    ],
    filterBy: [
      null,
      { key: "total", operator: "$where", value: "100" },
      { key: "total", operator: "between", value: "10" },
    ],
    pivotBy: {},
    pivotRowMode: "unknown",
    comparison: { years: [2024, 2024, "2023", null, 1.5, 9000] },
  });
  assert.deepEqual(restored.filterBy, []);
  assert.deepEqual(restored.comparisonYears, [2024]);
  assert.deepEqual(restored.groupBy, []);
  assert.equal(restored.pivotBy, "");
  assert.equal(restored.pivotRowMode, "detail");
});

test("restoring column totals or comparisons removes incompatible layout options", () => {
  const saved = {
    groupBy: [{ key: "region", direction: "asc" }],
    pivotBy: "category",
    pivotRowMode: "columnTotals",
  };
  assert.deepEqual(normalizeReportViewConfiguration(saved).groupBy, []);
  const comparison = normalizeReportViewConfiguration({
    ...saved,
    comparison: { enabled: true, years: [2025] },
  });
  assert.equal(comparison.pivotBy, "");
  assert.deepEqual(comparison.comparisonYears, [2025]);
});

test("home currency totals sum normalized decimal strings exactly", () => {
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { currency: "CRC", _homeCurrency: { currency: "CRC", values: { total: "100000" } } },
      { currency: "USD", _homeCurrency: { currency: "CRC", values: { total: "52000" } } },
      { currency: "USD", _homeCurrency: { currency: "CRC", values: { total: "25500" } } },
    ]),
    { currency: "CRC", values: { total: "177500" } }
  );
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { amount: "0.10" } } },
      { _homeCurrency: { currency: "CRC", values: { amount: "0.2" } } },
      { _homeCurrency: { currency: "CRC", values: { amount: "-0.003" } } },
    ]),
    { currency: "CRC", values: { amount: "0.297" } }
  );
});

test("home currency totals preserve zero and ignore synthetic summary rows", () => {
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { total: "0.00" } } },
      { rowType: "subtotal", _homeCurrency: { currency: "CRC", values: { total: "50" } } },
      { rowType: "summary", _homeCurrency: { currency: "CRC", values: { total: "60" } } },
      { rowType: "comparison-total", _homeCurrency: { currency: "CRC", values: { total: "70" } } },
    ]),
    { currency: "CRC", values: { total: "0" } }
  );
});

test("home currency totals propagate missing, invalid and incompatible values", () => {
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { total: "10" } } },
      {
        _homeCurrency: {
          currency: "CRC",
          values: { total: null },
          reasons: { total: "missing-data" },
        },
      },
    ]),
    {
      currency: "CRC",
      values: { total: "10" },
      reasons: { total: "missing-data" },
    }
  );
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { total: "1e3" } } },
    ]),
    { currency: "CRC", values: { total: null }, reasons: { total: "invalid-data" } }
  );
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { total: "10" } } },
      { _homeCurrency: { currency: "USD", values: { total: "20" } } },
    ]),
    { currency: "CRC", values: { total: null }, reasons: { total: "unsupported" } }
  );
  assert.equal(sumReportHomeCurrencyRows([]), undefined);
});

test("home currency totals reject excessive precision and magnitude", () => {
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { total: `1.${"1".repeat(31)}` } } },
    ]),
    { currency: "CRC", values: { total: null }, reasons: { total: "invalid-data" } }
  );
  assert.deepEqual(
    sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "CRC", values: { total: "9".repeat(128) } } },
      { _homeCurrency: { currency: "CRC", values: { total: "1" } } },
    ]),
    { currency: "CRC", values: { total: null }, reasons: { total: "invalid-data" } }
  );
});

test("home currency totals use neutral currencies and measures without mutating rows", () => {
  const rows = [
    { _homeCurrency: { currency: "EUR", values: { net: "1.25", tax: "0.25" } } },
    { _homeCurrency: { currency: "EUR", values: { net: "-0.2", other: "0" } } },
    { description: "No applicable home currency measures" },
  ];
  const original = structuredClone(rows);
  const result = sumReportHomeCurrencyRows(rows);
  assert.deepEqual(result, {
    currency: "EUR",
    values: { net: "1.05", tax: "0.25", other: "0" },
  });
  assert.deepEqual(rows, original);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
});

test("home currency totals preserve arbitrary own keys and ignore inherited reasons", () => {
  const result = sumReportHomeCurrencyRows([
    { _homeCurrency: {
      currency: "JPY",
      values: JSON.parse('{"__proto__":"2","constructor":null,"toString":"3"}'),
    } },
    { _homeCurrency: {
      currency: "JPY",
      values: JSON.parse('{"__proto__":"4","toString":"-1"}'),
    } },
  ]);
  assert.deepEqual(result, {
    currency: "JPY",
    values: JSON.parse('{"__proto__":"6","constructor":null,"toString":"2"}'),
    reasons: { constructor: "missing-data" },
  });
  assert.equal(Object.getPrototypeOf(result.values), Object.prototype);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);

  const nullResult = sumReportHomeCurrencyRows([{ _homeCurrency: {
    currency: "JPY",
    values: JSON.parse('{"__proto__":null}'),
    reasons: JSON.parse('{"__proto__":"unsupported"}'),
  } }]);
  assert.deepEqual(nullResult.reasons, JSON.parse('{"__proto__":"unsupported"}'));
  assert.equal(Object.getPrototypeOf(nullResult.reasons), Object.prototype);

  assert.deepEqual(sumReportHomeCurrencyRows([{ _homeCurrency: {
    currency: "EUR",
    values: { amount: null },
    reasons: Object.create({ amount: "unsupported" }),
  } }]).reasons, { amount: "missing-data" });
});

test("home currency totals reject incomplete decimal matches and noncanonical syntax", () => {
  for (const amount of ["1\n", "1\r\n", " 1", "1 ", "+1", "01", ".1", "1.", "1,5", "NaN"]) {
    assert.deepEqual(sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "EUR", values: { amount } } },
    ]), {
      currency: "EUR",
      values: { amount: null },
      reasons: { amount: "invalid-data" },
    }, JSON.stringify(amount));
  }
});

test("home currency output respects the same serialized length limit as input", () => {
  for (const amounts of [
    ["9".repeat(127), "0.1"],
    [`-${"9".repeat(127)}`, "-1"],
  ]) {
    assert.deepEqual(sumReportHomeCurrencyRows(amounts.map(amount => ({
      _homeCurrency: { currency: "EUR", values: { amount } },
    }))), {
      currency: "EUR",
      values: { amount: null },
      reasons: { amount: "invalid-data" },
    });
  }
  for (const amount of ["9".repeat(128), `-${"9".repeat(127)}`, `${"9".repeat(126)}.1`, `0.${"1".repeat(30)}`]) {
    const result = sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "EUR", values: { amount } } },
    ]);
    assert.equal(result.values.amount, amount);
    assert.deepEqual(sumReportHomeCurrencyRows([{ _homeCurrency: result }]), result);
  }
  assert.deepEqual(sumReportHomeCurrencyRows([
    { _homeCurrency: { currency: "EUR", values: { amount: "9".repeat(128) } } },
    { _homeCurrency: { currency: "EUR", values: { amount: "0.1" } } },
    { _homeCurrency: { currency: "EUR", values: { amount: "-0.1" } } },
  ]), { currency: "EUR", values: { amount: "9".repeat(128) } });
});

test("home currency failure reasons are valid and independent of row order", () => {
  const missing = { _homeCurrency: { currency: "EUR", values: { amount: null } } };
  const unsupported = { _homeCurrency: {
    currency: "EUR", values: { amount: null }, reasons: { amount: "unsupported" },
  } };
  const invalid = { _homeCurrency: { currency: "EUR", values: { amount: "1e3" } } };
  for (const rows of [[missing, unsupported], [unsupported, missing]]) {
    assert.deepEqual(sumReportHomeCurrencyRows(rows).reasons, { amount: "unsupported" });
  }
  for (const rows of [[missing, unsupported, invalid], [invalid, unsupported, missing]]) {
    assert.deepEqual(sumReportHomeCurrencyRows(rows).reasons, { amount: "invalid-data" });
  }
  for (const reason of ["unknown", null, undefined, "invalid-data"]) {
    assert.deepEqual(sumReportHomeCurrencyRows([{ _homeCurrency: {
      currency: "EUR", values: { amount: null }, reasons: { amount: reason },
    } }]).reasons, { amount: "invalid-data" });
  }
});

test("home currency totals invalidate malformed value maps without throwing", () => {
  for (const values of [null, undefined, "10", ["10"], 10]) {
    assert.deepEqual(sumReportHomeCurrencyRows([
      { _homeCurrency: { currency: "EUR", values: { amount: "10" } } },
      { _homeCurrency: { currency: "EUR", values } },
    ]), {
      currency: "EUR",
      values: { amount: "10" },
      reasons: { amount: "invalid-data" },
    });
  }
});

test("the root package exposes the home currency helper to ESM consumers", async () => {
  const sharedTypes = await import("../dist/index.js");
  assert.equal(sharedTypes.sumReportHomeCurrencyRows, sumReportHomeCurrencyRows);
});


test('partial home currency totals survive regrouping and distinguish zero from no values', () => {
  const row = (value, reason) => ({ _homeCurrency: { currency: 'CRC', values: { total: value }, ...(reason ? { reasons: { total: reason } } : {}) } });
  const partial = sumReportHomeCurrencyRows([row('0'), row(null, 'missing-data')]);
  assert.deepEqual(partial, { currency: 'CRC', values: { total: '0' }, reasons: { total: 'missing-data' } });
  assert.deepEqual(sumReportHomeCurrencyRows([{ _homeCurrency: partial }, row('2.5')]), {
    currency: 'CRC', values: { total: '2.5' }, reasons: { total: 'missing-data' },
  });
  assert.deepEqual(sumReportHomeCurrencyRows([row(null, 'missing-data'), row('bad')]), {
    currency: 'CRC', values: { total: null }, reasons: { total: 'invalid-data' },
  });
});


test("CreditMemo propone la tasa del documento y no un total local que el conector no admite", () => {
  const creditMemo = defaultTablesByExternalDb[TypeOfOriginEnum.quickbooks_desktop].find(table => table.table === "CreditMemo");
  assert.ok(creditMemo.fields.some(field => field.name === "ExchangeRate" && field.type === "number"));
  assert.ok(!creditMemo.fields.some(field => field.name === "TotalAmountInHomeCurrency"));
});

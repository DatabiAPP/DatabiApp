const assert = require("node:assert/strict");
const test = require("node:test");
const {
  getReportActiveGroups,
  getReportFilterOperators,
  isValidReportFilter,
  normalizeReportViewConfiguration,
  ReportFilterOperatorEnum,
  ReportPivotAggregationEnum,
} = require("../dist/reports.js");
const {
  getTableFieldAlias,
  getTableAliasesForOrigin,
  getModelAliasEntry,
} = require("../dist/tableAliases.js");
const { defaultTablesByExternalDb } = require("../dist/defaultTablesByExternalDb.js");
const { TypeOfOriginEnum } = require("../dist/externalDb.js");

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

# Validation: Report Execution Performance and Scalability

> Record evidence for the canonical monorepo specification. Separate completed checks from planned checks.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

- **Specification authoring & documentation integrity:** Drafted and implemented on 2026-12-27 (Packages 1A, 1B, and 1C). Documentation index and cross-package link tests executed below.
- **Implementation validation:** **Verified locally (automated suites green)** — awaiting live authenticated browser timing benchmark on a real tenant dataset.

## Executed evidence

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| Server typecheck & ESLint (including post-hardening re-check) | `npm --prefix apps/databi-server run typecheck`; `npx eslint` on 26 touched server files + re-run on `reports/reportExecutionCache.ts` and `services/reportService.ts` | **PASS** — `0` TS errors, `0` ESLint errors/warnings | Static verification only. |
| Server performance, cache, indexing & `422` suite | `node --import tsx --test tests/reportExecutionPerformance.test.ts` (MongoMemoryReplSet) | **PASS** — **6/6** (`InMemoryReportExecutionCacheStore` LRU/byte/TTL/single-flight/error-skip/isolation, `applyReportQuery` fast-path, `reportController` 1x strategy + 1x persisted `LogEvent` + `X-Databi-Report-Rev` + revision bump invalidation, `IXSCAN` tenant indexes, single-scan `loadCustomerMetadata`, `items-without-sales` `422 ITEM_REFERENCE_UNRESOLVED` + future-dated doc safety) | In-memory MongoDB replica set; production Atlas latency benchmark pending. |
| Server report regression suites | `node --import tsx --test --test-concurrency=2 tests/reportRegistry.test.ts tests/reportCustomerConsolidation.integration.test.ts tests/reportCustomerIdentity.integration.test.ts tests/reportCompanyCurrencyStrategies.test.ts tests/companyCurrencyReports.test.ts tests/reportComparison.test.ts tests/customersWithoutSalesConsolidation.integration.test.ts` + `tests/itemTypeReadFilter.test.ts` | **PASS** — **68/69** initially (1 failure in `itemTypeReadFilter` exposed raw `Settings.updateOne` bypassing `reportDataRevision`; fixed by adding `companySettings` into `buildReportCacheKey`), then **53/53** on re-run (`itemTypeReadFilter`, `reportExecutionPerformance`, `authorization`, `endpointGovernance`) | `reportCustomer*` suites pass without modifying strategy outputs. |
| Server authz, governance & audit logger suites | `node --import tsx --test --test-concurrency=2 tests/itemTypeReadFilter.test.ts tests/reportExecutionPerformance.test.ts tests/authorization.test.ts tests/endpointGovernance.test.ts` and `tests/loggersFeature.test.ts` | **PASS** — **53/53** and **46/46** | `VULN-10` and `ENDPOINT_GOVERNANCE_MANIFEST` parity intact. |
| Client typecheck, ESLint & UI invariant audit | `npm --prefix apps/databi-client run typecheck`; `npx eslint` on 7 touched files; `node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs` on 5 source files | **PASS** — `0` TS errors; `0` ESLint errors (`_omittedComparison` warning cleaned; 1 pre-existing `applyTemplate` `react-hooks/exhaustive-deps` warning left untouched); UI audit **0 errors, 0 warnings (`0/KLOC`)** | Static checks only. |
| Client RBAC, perf, cache & active-table suites | `node --test tests/rbacGovernanceGates.test.cjs`; `node --import ../databi-server/node_modules/tsx/dist/loader.mjs --test tests/tableViewerCache.test.ts` (tests 65–77); `ts-node` (`react-jsx`) `tests/reportActiveTable.test.ts` | **PASS** — `rbacGovernanceGates.test.cjs` **6/6**, `tableViewerCache.test.ts` **13/13** (incl. bounded LRU & `reportDataObserver` header + `BroadcastChannel`), `reportActiveTable.test.ts` **64/64** | Mocked HTTP layer; real browser timing pending. |
| Monorepo docs integrity & link resolution | `node --test tests/featureDocs.test.cjs` sequentially in `packages/sharedtypes`, `apps/databi-server`, and `apps/databi-client` (2026-12-27) | **PASS** — re-verified after marking TODOs complete (see final command log). | Verifies canonical folder structure, three required files, global index parity, and link resolution only. |

## Planned verification suite (post-implementation)

| Package | Planned Check | Target Command / Environment | Expected Evidence |
| --- | --- | --- | --- |
| **1A (BE)** | Single-flight execution cache, LRU/byte caps, `Company.reportDataRevision` invalidation, tenant isolation, continuation log dedup | `npm --prefix apps/databi-server run typecheck`; `npx eslint ...`; `node --import tsx --test tests/reportExecutionPerformance.test.ts tests/reportRegistry.test.ts tests/loggersFeature.test.ts tests/endpointGovernance.test.ts` | `strategy.execute()` called once across pages `1..N`, 1 `report.query.executed` log, instant invalidation after sync/param/settings/source write, zero cross-company cache hit, `100%` governance parity. |
| **1A (FE)** | `pageSize: 200`, bounded parallel batching (`concurrency = 4`), comparison omitted on `page > 1`, ordered merge, abort cleanup, deferred `fetchReportSnapshots` | `npx tsc --noEmit --incremental false`; `npx eslint ...`; `node --test tests/rbacGovernanceGates.test.cjs tests/reportActiveTable.test.ts` | Multi-page responses assembled in exact page order with `pageSize: 200`, `0` comparison flags on `page > 1`, `0` snapshot fetches while modal closed. |
| **1B (BE)** | Tenant collection indexes (`IXSCAN`), single `Customer` scan (`loadCustomerMetadata`), `O(N+M)` `items-without-sales` + `422 ITEM_REFERENCE_UNRESOLVED` parity, `sourceScope` lean context | `node --import tsx --test tests/reportRegistry.test.ts tests/reportCustomerConsolidation.integration.test.ts tests/reportCustomerIdentity.integration.test.ts tests/reportCompanyCurrencyStrategies.test.ts tests/companyCurrencyReports.test.ts tests/reportComparison.test.ts tests/reportExecutionPerformance.test.ts` | Zero regressions across all 10 report strategies; `explain('executionStats')` verifies `IXSCAN` on `TxnDate`, `IsPaid`/`BalanceRemaining`, line FKs, and `Items.ItemType`; `Customer` scan count = `1`/source; `422 ITEM_REFERENCE_UNRESOLVED` preserved. |
| **1C (BE + FE)** | `X-Databi-Report-Rev` header emission & observation, `BroadcastChannel('databi:report-data')`, bounded `report-result:` LRU in `scopedCache.ts`, `0ms` cached report re-selection, `applyReportQuery` unfiltered summary fast-path | `node --import tsx --test tests/reportExecutionPerformance.test.ts`; `node --test tests/rbacGovernanceGates.test.cjs` + new client observer/cache unit test; `npm --prefix apps/databi-client run audit:ui` | `0` network calls when revisiting a warm report with unchanged revision, immediate invalidation on revision bump or tenant switch, `0` UI invariant errors, identical summary numbers. |
| **E2E / Benchmark** | Live authenticated browser timing at `1280x800` & `390x844` on `/reportes/clientes` and `/reportes/articulos` (before vs after comparison on real tenant dataset) | Authenticated local server (`http://localhost:3000`) + Network timing capture | Measure wall-clock load time and request count on `customer-list`, `sales`, `invoices`, `item-list`, and `items-without-sales` (cold vs warm vs re-visit). |

## Acceptance matrix

| Requirement | FE evidence | BE evidence | SharedTypes evidence | Status |
| --- | --- | --- | --- | --- |
| Package 1A — `Company.reportDataRevision` + `ReportExecutionCacheStore` + continuation dedup | Verified (`rbacGovernanceGates.test.cjs` **6/6**) | Verified (`reportExecutionPerformance.test.ts` **6/6**, `loggersFeature.test.ts` **46/46**) | N/A | **PASS** |
| Package 1A — `pageSize: 200`, parallel batching (`concurrency = 4`), deferred snapshots | Verified (`rbacGovernanceGates.test.cjs` **6/6**) | N/A | N/A | **PASS** |
| Package 1B — Declarative tenant MongoDB indexes (`IXSCAN`) | N/A | Verified (`reportExecutionPerformance.test.ts` `IXSCAN` explain) | N/A | **PASS** |
| Package 1B — Single-scan `loadCustomerMetadata` & `customer-list` cleanup | N/A | Verified (`reportExecutionPerformance.test.ts`, `reportCustomer*` integration suites) | N/A | **PASS** |
| Package 1B — `O(N+M)` `items-without-sales` with `422 ITEM_REFERENCE_UNRESOLVED` parity | N/A | Verified (`reportRegistry.test.ts`, `itemTypeReadFilter.test.ts`, `reportExecutionPerformance.test.ts`) | N/A | **PASS** |
| Package 1B — Lean `resolveReportContext` & `sourceScope` | N/A | Verified (`reportExecutionPerformance.test.ts`, `authorization.test.ts`) | N/A | **PASS** |
| Package 1C — `X-Databi-Report-Rev`, bounded client `scopedCache`, `BroadcastChannel` | Verified (`tableViewerCache.test.ts` **13/13**, `rbacGovernanceGates.test.cjs` **6/6**) | Verified (`reportExecutionPerformance.test.ts` header + bump) | Additive header only | **PASS** |
| Package 1C — `applyReportQuery` unfiltered summary fast-path | N/A | Verified (`reportExecutionPerformance.test.ts`) | N/A | **PASS** |
| Governance — `VULN-10` preserved & `endpointGovernance.test.ts` pass | Verified (`rbacGovernanceGates.test.cjs` **6/6**) | Verified (`endpointGovernance.test.ts` **53/53** batch) | N/A | **PASS** |

## Cross-layer validation and remaining gaps

- [ ] [Reports](../2026-11-28-Reportes/validacion.md): Verify continuous loading UX (zero false empty flashes) and interactive filters/pivots/comparisons after Packages 1A–1C land.
- [ ] [RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/validacion.md): Re-verify `VULN-10` paginated `/run` + `report:export` isolation and `ENDPOINT_GOVERNANCE_MANIFEST` parity after Packages 1A–1C land.
- [ ] [Server constitution](../../../apps/databi-server/constitución.md): Measure a real tenant report in the test environment against SAD §10 latency goals once Packages 1A–1C are implemented.

# Plan: Report Execution Performance and Scalability

> Canonical monorepo specification for FE, BE, and SharedTypes. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

- **Status:** **Implemented and verified locally (2026-12-27 — awaiting live authenticated browser benchmark).**
- **Scope:** Eliminate the multi-page report loading bottleneck introduced by paginated `/reports/:reportKey/run` assembly (`VULN-10`), accelerate initial server-side report execution across MongoDB tenant collections and report strategies, add revision-backed client/server caching for instant switching, and establish future-proof scalability contracts (pluggable cache store, monotonic `Company.reportDataRevision`, declarative tenant index registry, and strategy performance guardrails) across **Packages 1A, 1B, and 1C**.
- **Non-goals (deferred to future Phase 2 when single-report datasets exceed ~50k rows):** Moving viewer-side pivot/grouping/advanced-filtering into server-only query engines, deploying a live Redis cluster today (only the `ReportExecutionCacheStore` adapter boundary is introduced now), or maintaining pre-aggregated materialized summary tables on sync.

## Decisions and dependencies

- **Preserve `VULN-10` security boundary unconditionally:** `POST /reports/:reportKey/run` MUST remain paginated (`{ paginate: true }`, bounded `pageSize <= 200`), every HTTP request MUST execute fresh `requireCompanyPermission('report', 'run', resolveExternalDbCompany)` authorization before touching any cache, and Excel/PDF/CSV/print exports MUST remain gated by `report:export` on `POST /reports/:reportKey/export-file` / `/export` ([RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md)).
- **Preserve 100% numeric, currency, hierarchy, and error semantics:** Optimizations MUST NOT alter calculation results, base-currency valuation rules ([Monetary consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md)), customer sublevel sorting ([Customer Sublevels](../2026-12-22-customer-sublevels/requerimientos.md)), or fail-closed `422 ITEM_REFERENCE_UNRESOLVED` validation ([Advanced Company Settings](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md)).
- **Preserve continuous viewer loading UX:** Never introduce false empty-state flashes or generic chrome skeletons; adhere to [Reports](../2026-11-28-Reportes/requerimientos.md) continuous loading rules and [Frontend performance and fluidity](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) guardrails.
- **Horizontal-scaling readiness via monotonic data revision (`Company.reportDataRevision`) + store interface:** Mirror the `Organization.authzRevision` / `X-Databi-Authz-Rev` observer pattern on `Company.reportDataRevision` / `X-Databi-Report-Rev`, behind a pluggable `ReportExecutionCacheStore` interface so single-instance Node uses a bounded in-memory LRU store today and future multi-instance/serverless deployments can swap in Redis without modifying `reportService.ts` or any strategy.
- **Cross-spec ownership:** Coordinates with [Reports](../2026-11-28-Reportes/requerimientos.md), [Report types](../2026-11-29-Tipos-de-reportes/requerimientos.md), [RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md), [Frontend performance and fluidity](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md), and [Activity logs](../2026-11-28-Loggers/requerimientos.md).

## Implementation steps

### Package 1A — Bounded Server Execution Cache, Fast Multi-Page Continuation & Deferred Snapshots (`P0`)

1. [x] **TODO-1A.1 [BE — Monotonic `Company.reportDataRevision` & Invalidation Hooks]:**
   - Add `reportDataRevision: { type: Number, default: 0 }` to `CompanySchema` in [companyModel.ts](../../../apps/databi-server/models/companyModel.ts) and export a lightweight `bumpCompanyReportDataRevision(companyId, session?)` helper that atomically increments `Company.reportDataRevision` and invokes local cache invalidation.
   - Wire `bumpCompanyReportDataRevision` into every report-affecting write boundary: sync writes/completion (`syncRunService.ts`: `finalizeSyncRun`, `failSyncRun` when rows were written, `recordInsertedRows` batch completion / post-sync hook), virtual parameter mutations (`virtualParamService.ts`: `createVirtualParam`, `updateVirtualParam`, `renameVirtualParameterCategory`, `deleteVirtualParam`, `startExcelUpload`, `processAllParamsUpload`, `updateRowParamValues`, `updateDataViewerParameterCell`, `updateDataViewerParameterBatch`), company advanced settings (`companyAdvancedSettingsService.ts`: `saveCompanyAdvancedSettings`, `saveSourceHomeCurrency`), and data source/table mutations (`externalDbService.ts`: `createExternalDb`, `updateExternalDb`, `deleteExternalDb`, `addTableToExternalDb`, `updateTableToExternalDb`, `removeTableFromExternalDb`, `upsertTablesBatch`, `createExternalDbWithTables`).
   - **Observable evidence:** Unit/integration tests confirm `Company.reportDataRevision` increments on each mutation class and invalidates cached report executions immediately.

2. [x] **TODO-1A.2 [BE — Pluggable `ReportExecutionCacheStore` & Single-Flight Strategy Caching in `reportService.ts`]:**
   - Create `apps/databi-server/reports/reportExecutionCache.ts` defining the `ReportExecutionCacheStore` contract (`get`, `set`, `getOrCompute`, `invalidateCompany`, `clear`, `getStats`) and a default bounded `InMemoryReportExecutionCacheStore` (`TTL = 45_000 ms`, configurable max entries e.g. `64`, max approximate byte budget e.g. `64 MB`, LRU eviction, single-flight in-flight deduplication, never caching rejected promises).
   - Integrate `ReportExecutionCacheStore` into [reportService.ts](../../../apps/databi-server/services/reportService.ts) keyed by `[companyId, reportDataRevision, reportKey, externalDbId, canonicalStrategyFilters, lang]` (excluding pagination/view-only params `page`, `pageSize`, `search`, `sortBy`, `sortDirection`, `currency`, `comparison`) so `strategy.execute()` runs **once** per logical query and pages `2..N` slice from cached strategy output in `< 5 ms`.
   - Suppress duplicate `report.query.executed` telemetry in [reportController.ts](../../../apps/databi-server/controllers/reportController.ts) for continuation page fetches (`page > 1`) while keeping fresh RBAC authorization on every HTTP request and keeping page-1 (`page === 1` or omitted) telemetry intact.
   - **Observable evidence:** Server test confirms requesting pages `1..5` of a paginated report invokes `strategy.execute()` exactly **once**, emits **1** `report.query.executed` log, isolates tenants across companies, and re-executes immediately after `bumpCompanyReportDataRevision`.

3. [x] **TODO-1A.3 [FE — `pageSize: 200`, Bounded Parallel Continuation, Comparison Stripping & Deferred Snapshots]:**
   - Update [ReportViewer.tsx](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) to send `pageSize: 200` on `runReport`, omit `comparison` from continuation requests (`page > 1`, since comparison results already arrive on page 1), and fetch pages `2..totalPages` in bounded parallel batches (`CONCURRENCY = 4`) respecting `AbortController.signal`.
   - Defer `fetchReportSnapshots(companyId)` in `ReportViewer.tsx` so it runs only when `isReportFilesOpen === true` or when a tracked snapshot has `status === 'pending'`, eliminating wasted mount-time network traffic and duplicate reopen calls.
   - **Observable evidence:** Client unit tests (`rbacGovernanceGates.test.cjs` and report viewer suites) confirm `pageSize: 200`, parallel batched assembly without re-sending `comparison` on `page > 1`, abort cleanup, and `0` snapshot fetches while `isReportFilesOpen === false`.

### Package 1B — Tenant MongoDB Indexing, Single-Scan Customer Metadata, `items-without-sales` Fix & Lean Context (`P0` / Core Server Speed)

4. [x] **TODO-1B.1 [BE — Declarative Tenant Table Index Registry in `dynamicModelRegistry.ts`]:**
   - Add a declarative, origin-aware index specification module (`apps/databi-server/reports/tenantIndexDefinitions.ts` or inside [dynamicModelRegistry.ts](../../../apps/databi-server/utils/dynamicModelRegistry.ts)) defining report-critical indexes keyed by table name and present schema fields:
     - Billing/payment tables (`Invoice`, `SalesReceipt`, `CreditMemo`, `Bill`, `ReceivePayment`, `Payment`, `CustomerPayment`): `{ TxnDate: 1 }` and `{ TxnDate: -1, Id: -1 }` (plus configured payment date field when distinct).
     - `Invoice` receivables aging compound index: `{ IsPaid: 1, BalanceRemaining: 1, TxnDate: 1 }`.
     - Line-item tables: `{ InvoiceId: 1 }` (`InvoiceLineItem`), `{ SalesReceiptId: 1 }` (`SalesReceiptLineItem`), `{ BillId: 1 }` (`BillLineItem`).
     - Master tables: `{ ItemType: 1, Name: 1 }` and `{ Name: 1 }` (`Items`), `{ FullName: 1 }` (`Customer`).
   - Ensure dynamic model registration attaches these indexes to the Mongoose schema and invokes idempotent, once-per-`(tenantDbName, collectionName)` background `createIndexes()` (cached in a `Set` per process, resilient to concurrent index creation races, never failing reads).
   - **Observable evidence:** Server integration test verifies expected indexes exist on synced/dynamic tenant collections and `explain('executionStats')` shows `IXSCAN` (not `COLLSCAN`) for date-range billing, aging, line-item, and `ItemType` queries.

5. [x] **TODO-1B.2 [BE — Unified Single-Scan Customer Metadata Loader (`loadCustomerMetadata`) & Parallel Strategy Execution]:**
   - Add `loadCustomerMetadata(externalDb, tenantConnection)` in [reportModelUtils.ts](../../../apps/databi-server/reports/reportModelUtils.ts) performing **one** projected read of `Customer` (`{ Id: 1, ParentId: 1, Sublevel: 1, Name: 1, FullName: 1, consolidatedCustomer: 1 }`) to construct both `consolidation` (`CustomerConsolidationMap`) and `hierarchy` (`buildCustomerHierarchy`), with optional short-lived cache keyed by `[companyId, reportDataRevision, externalDbId]`.
   - Update [customerListReportStrategy.ts](../../../apps/databi-server/reports/strategies/customerListReportStrategy.ts) to project `ParentId` and `Sublevel` directly inside its primary aggregation pipeline, build `buildCustomerHierarchy(detailRows)` in memory (eliminating the second full `Customer` scan), and remove the redundant MongoDB `$sort` that JS immediately replaces.
   - Update [invoiceReportStrategy.ts](../../../apps/databi-server/reports/strategies/invoiceReportStrategy.ts), [salesReportStrategy.ts](../../../apps/databi-server/reports/strategies/salesReportStrategy.ts), [billingPaymentsByCustomerReportStrategy.ts](../../../apps/databi-server/reports/strategies/billingPaymentsByCustomerReportStrategy.ts), and [accountsReceivableAgingReportStrategy.ts](../../../apps/databi-server/reports/strategies/accountsReceivableAgingReportStrategy.ts) to use `loadCustomerMetadata` once per source in parallel (`Promise.all`) with the primary document aggregations.
   - **Observable evidence:** All existing customer hierarchy, consolidation, and strategy integration tests pass with identical output while verifying `Customer` is read at most **once** per source per strategy run.

6. [x] **TODO-1B.3 [BE — Eliminate `O(N × M)` `$lookup` in `items-without-sales` (`noSalesReportUtils.ts`)]:**
   - Refactor `queryItemDocumentActivity` in [noSalesReportUtils.ts](../../../apps/databi-server/reports/noSalesReportUtils.ts) so it NEVER executes a per-line `$expr: { $cond: ... }` `$lookup` against `Items` across all historical line items.
   - Instead:
     1. Pre-resolve the compact `Items` lookup table (`{ Id: 1, Name: 1, ItemType: 1 }`) once per execution (shared across `InvoiceLineItem`, `SalesReceiptLineItem`, and `BillLineItem`) and enforce the exact fail-closed `422 ITEM_REFERENCE_UNRESOLVED` guard and `enabledItemTypes` filter in `O(1)` Map lookups in JS (or via index-backed `$match` where applicable).
     2. Drive document date filtering (`TxnDate < endExclusive`) using indexed document queries/lookups (`{ TxnDate: 1 }`, `{ InvoiceId: 1 }` / `{ SalesReceiptId: 1 }` / `{ BillId: 1 }`) before expanding/sorting line activity.
   - **Observable evidence:** Existing `items-without-sales` and `itemTypeReadService` tests (including `422 ITEM_REFERENCE_UNRESOLVED` for missing, duplicate, or unknown `ItemType` references) pass 100%, with benchmark verification showing linear `O(N + M)` runtime instead of `O(N × M)`.

7. [x] **TODO-1B.4 [BE — Lean `resolveReportContext` & Strategy Source-Scope Metadata]:**
   - Add optional `sourceScope?: 'singleSource' | 'companyOriginSources'` to `ReportStrategy['definition']` (default `'singleSource'`; `'companyOriginSources'` explicitly declared on `sales` and `total-billing`).
   - Pass middleware-verified `companyId` (`getAuthorizedCompanyId(res)`) into [reportService.ts](../../../apps/databi-server/services/reportService.ts) so authorized HTTP requests skip duplicate `AuthorizationAssignment.exists` lookups (retaining the direct-caller fallback guard when `authorizedCompanyId` is omitted), and query `ExternalDb.find({ companyId })` **only** when `sourceScope === 'companyOriginSources'`.
   - **Observable evidence:** Server tests verify `resolveReportContext` performs `0` multi-source `ExternalDb.find({ companyId })` queries for single-source strategies while direct service calls without pre-authorized scope remain strictly fail-closed (`403`).

### Package 1C — Client-Side Scoped Report Result Cache, Revision Observer & Summary Fast-Path (`P1` / Instant Navigation)

8. [x] **TODO-1C.1 [BE + FE — Monotonic `X-Databi-Report-Rev` Header & Cross-Tab Observer]:**
   - Emit response header `X-Databi-Report-Rev: <companyId>:<reportDataRevision>` on `/reports`, `/reports/:reportKey/run`, `/reports/:reportKey/comparison-years`, and report-data-mutating endpoints (sync status/finalize, virtual parameter mutations, table data parameter edits, company advanced settings, external DB mutations).
   - Add a lightweight observer module (`apps/databi-client/src/api/reportDataObserver.ts`, mirroring `authzObserver.ts`) hooked into [apiClient.ts](../../../apps/databi-client/src/api/apiClient.ts) that tracks `reportDataRevision` per `companyId`, invalidates `report-result:` and `reports-catalog:` prefixes in [scopedCache.ts](../../../apps/databi-client/src/api/scopedCache.ts) on revision change, and broadcasts `{ companyId, rev }` via `BroadcastChannel('databi:report-data')` to sibling tabs.
   - **Observable evidence:** Unit tests confirm header observation and cross-tab broadcast immediately invalidate cached report results when `reportDataRevision` advances and leave cache intact when unchanged.

9. [x] **TODO-1C.2 [FE — Bounded Scoped Cache for Assembled Report Results]:**
   - Add optional `maxEntries` / LRU eviction support to [scopedCache.ts](../../../apps/databi-client/src/api/scopedCache.ts) (e.g. a dedicated bounded namespace `report-result:` capped at `12` entries, `TTL = 60_000 ms`, purged immediately on `clearScopedCache()` / session switch / company switch / `X-Databi-Report-Rev` bump).
   - Route assembled viewer report execution in [ReportViewer.tsx](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) through `getScopedCached` keyed by `[userId, sessionExpiresAt, companyId, reportDataRevision, selectedSourceId, selectedReportKey, sourceSchemaKey, requestSignature]` so toggling between recently viewed reports/routes renders instantaneously (`0 ms`, `0` network calls).
   - **Observable evidence:** Client unit tests confirm cached reuse on returning to an already-loaded report, LRU eviction above cap, and zero cross-company/cross-session leakage on tenant switch.

10. [x] **TODO-1C.3 [BE — Skip Redundant `updateSummary` Pass in `reportQuery.ts`]:**
    - Update `applyReportQuery` in [reportQuery.ts](../../../apps/databi-server/reports/reportQuery.ts) so that when `result.summary` is already present and neither `filters.search` nor a narrowing `filters.currency` reduced `rows` (`filteredRows === rows`), `updateSummary` is skipped instead of re-traversing and re-summing every row on every page request.
    - **Observable evidence:** Unit tests confirm identical summary payloads for unfiltered and filtered (`search` / `currency`) queries with zero unnecessary recomputation on unfiltered page slices.

### Future Phase 2 — Horizontal Scale-Out Path (Documented Architecture Only — Out of Scope for Current Rollout)

- Swap `InMemoryReportExecutionCacheStore` for a Redis/Valkey `ReportExecutionCacheStore` implementation via environment configuration (`REPORT_CACHE_STORE=redis`), reusing the exact `Company.reportDataRevision` keys established in Package 1A.
- Introduce server-side pushdown pagination/pivot or sync-triggered materialized rollups only if individual tenant report outputs exceed ~50,000 rows or p95 single-execution latency exceeds budgets despite 1B indexing.

## Risks and open questions

- **Memory footprint of in-process LRU cache (Package 1A):** Large reports (`10,000+` rows) held in Node heap could elevate memory if unbounded. Mitigation: enforce **both** `maxEntries` (`64`) and an approximate serialized byte cap (`64 MB`) plus a per-entry size ceiling (`10 MB` — oversized entries bypass cache safely and fall back to direct execution).
- **Serverless / multi-instance cold caches (Vercel / multi-replica Node):** In-process caches only benefit requests landing on the same warm instance; however, `Company.reportDataRevision` guarantees zero stale reads across instances, and `ReportExecutionCacheStore` makes adopting Redis a 1-file swap whenever multi-instance scale demands shared caching.
- **Sync partial-write invalidation timing:** If a long sync writes batches before `finalizeSyncRun`, bumping `reportDataRevision` on batch completion (`recordInsertedRows` or per-table attempt finish) prevents serving stale cached reports mid-sync.
- **Background index build on large existing Atlas collections:** Creating indexes via Mongoose `createIndexes()` on first access is non-blocking in MongoDB 4.2+, but first-time builds on very large collections can take a few seconds. Document an idempotent CLI index-prewarm script or run `createIndexes()` lazily once per `(tenantDbName, collectionName)` without blocking the triggering request if needed.
- **Audit telemetry semantics for `page > 1`:** Confirming that suppressing duplicate `report.query.executed` entries on continuation pages (`page > 1`) matches Activity Logger expectations (1 log entry per logical report view rather than 26+ entries per view). *(Safe default adopted in Requirements; reversible in 1 line if product ever prefers per-HTTP-request telemetry.)*

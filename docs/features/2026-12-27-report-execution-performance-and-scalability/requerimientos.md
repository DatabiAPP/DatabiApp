# Requirements: Report Execution Performance and Scalability

> Canonical monorepo specification for FE, BE, and SharedTypes. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

- **Status:** **Proposed / Spec Ready (2026-12-27 — pending implementation).**
- **Problem statement:** Following the `VULN-10` RBAC hardening change (`commit 4e48ea5`), `POST /reports/:reportKey/run` switched from `{ paginate: false }` to `{ paginate: true }` with `PAGE_SIZE = 50` (`max 200`), while [ReportViewer.tsx](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) assembles all pages sequentially (`for nextPage = 2 .. totalPages`). Because every report strategy computes the full tenant dataset in memory before `applyReportQuery` slices 50 rows, reports with hundreds or thousands of rows (`customer-list`, `item-list`, `sales`, `invoices`, `accounts-receivable-aging`, `items-without-sales`, etc.) execute **20×–100× full server aggregations sequentially**, multiply Activity Logger noise (`report.query.executed`), and risk tripping `reportRunLimiter` (`120 req/min`).
- **Additional code-evidenced server bottlenecks uncovered during profiling:**
  1. **Zero query indexes on tenant collections (`dynamicModelRegistry.ts:54-74`):** Dynamic tenant schemas only index the primary key (`Id`) and `_databiImportedAt`, forcing `COLLSCAN` across full historical `Invoice`, `SalesReceipt`, `CreditMemo`, `Payment`, `Bill`, line-item, `Customer`, and `Items` collections.
  2. **Quadratic `O(N × M)` unindexable `$lookup` in `items-without-sales` (`noSalesReportUtils.ts:61-110`, `itemTypeReadService.ts:71-125`):** When `enabledItemTypes` is configured, every historical line item executes a `$lookup` into its header document and a second `$lookup` using `$expr: { $cond: ... }` against `Items`.
  3. **Duplicate full `Customer` scans & wasted sorts (`customerListReportStrategy.ts:263-299`, `invoiceReportStrategy.ts:118-121`, `salesReportStrategy.ts:435-445`, `billingPaymentsByCustomerReportStrategy.ts:228-231`, `accountsReceivableAgingReportStrategy.ts:110,180`):** Master `Customer` data is scanned twice per execution (`loadCustomerConsolidationMap` + `loadCustomerHierarchy`, often sequentially), and `customer-list` runs a MongoDB `$sort` immediately discarded by JS sorting.
  4. **Redundant authorization & multi-source lookups (`reportService.ts:60-123`):** Every `/run` repeats `ExternalDb.findById` and `AuthorizationAssignment.exists` after middleware authorization and fetches all company `ExternalDb` documents even for single-source reports.
  5. **Eager closed-modal snapshot fetches (`ReportViewer.tsx:434-476`):** `fetchReportSnapshots` runs on initial page mount even when `Archivos de reportes` is closed, and re-runs when opened.
- **Objective:** Deliver Packages **1A**, **1B**, and **1C** with minimal architectural disruption while establishing clean, future-scalable contracts (monotonic data revisioning, pluggable cache store boundary, declarative tenant index registry, and strategy authoring guardrails) so future report types, external origins, and horizontal multi-instance deployments scale without rewrites.

## Measurable performance budgets and SLOs

| Metric | Target SLO | Scope |
| --- | --- | --- |
| **Strategy executions per logical viewer load** | **1** execution regardless of `totalPages` (`2..N` served from cache) | Package 1A (`reportService.ts`) |
| **Continuation page latency (`page > 1` cache hit)** | **≤ 15 ms** server processing (p95) | Package 1A (`reportService.ts`) |
| **Client roundtrips for a 1,300-row report** | **≤ 7** requests (`pageSize: 200`), pages `2..7` fetched in **≤ 2** parallel waves (`concurrency = 4`) | Package 1A (`ReportViewer.tsx`) |
| **Activity log entries per logical report view** | **1** `report.query.executed` event (`0` duplicate continuation events for `page > 1`) | Package 1A (`reportController.ts`) |
| **MongoDB query plan on date/status/line/item filters** | **`IXSCAN`** (0 `COLLSCAN` on `TxnDate`, `IsPaid`/`BalanceRemaining`, `*LineItem.*Id`, `Items.ItemType`) | Package 1B (`dynamicModelRegistry.ts`) |
| **`Customer` collection scans per strategy run** | **≤ 1** scan per queried source (0 duplicate hierarchy/consolidation scans) | Package 1B (`reportModelUtils.ts`, strategies) |
| **`items-without-sales` complexity** | **`O(N + M)`** (0 per-line `$expr` `$lookup` against `Items`) | Package 1B (`noSalesReportUtils.ts`) |
| **Re-opening a recently viewed report (same revision)** | **0 ms** / **0 HTTP calls** via bounded client `scopedCache` | Package 1C (`ReportViewer.tsx`, `scopedCache.ts`) |
| **Unfiltered summary recomputation (`applyReportQuery`)** | **0** redundant full-row re-summations when `filteredRows === rows` and `summary` exists | Package 1C (`reportQuery.ts`) |

## Cross-layer responsibilities

| Concern | FE | BE | SharedTypes / HTTP Headers |
| --- | --- | --- | --- |
| Paginated viewer assembly (`VULN-10` compliant) | Requests `pageSize: 200`, strips `comparison` on `page > 1`, batches pages `2..N` (`concurrency = 4`), honors `AbortSignal` | Serves paginated `{ paginate: true }` (`pageSize <= 200`) from single-flight cached strategy output | Existing `ReportRequest` / `ReportExecutionResponse` contract unchanged |
| Monotonic data freshness (`reportDataRevision`) | Passively observes `X-Databi-Report-Rev`, invalidates `report-result:` / `reports-catalog:` in `scopedCache`, broadcasts across tabs via `BroadcastChannel` | Stores `Company.reportDataRevision`, atomically increments on data/param/settings/source writes, embeds in server cache keys, emits `X-Databi-Report-Rev` | Additive optional HTTP header `X-Databi-Report-Rev: <companyId>:<rev>` (non-breaking) |
| Server report execution cache | Unaware of server cache implementation | Owns `ReportExecutionCacheStore` interface + bounded LRU in-process store (Redis-ready), tenant-isolated keys, and per-entry size ceiling | None |
| Tenant collection indexing & query optimization | Unchanged | Owns declarative tenant table-index registry, `loadCustomerMetadata`, `O(N+M)` `items-without-sales` pipeline, and `sourceScope`-gated context loading | None |
| Deferred snapshots & client result cache | Loads `fetchReportSnapshots` lazily on modal open / pending poll; caches assembled report results in bounded `scopedCache` | Unchanged endpoints (`GET /report-templates/snapshots`) | None |

## Approved behavior and rules

### 1. Package 1A — Server Execution Cache, Monotonic Revision, Continuation Pagination & Deferred Snapshots

1. **Monotonic `Company.reportDataRevision`:**
   - Persist `reportDataRevision: number` (default `0`) on `Company` ([companyModel.ts](../../../apps/databi-server/models/companyModel.ts)).
   - Every committed mutation that can alter report output for a `companyId` MUST call `bumpCompanyReportDataRevision(companyId, session?)` (atomic `$inc: { reportDataRevision: 1 }` + immediate local `reportExecutionCache.invalidateCompany(companyId)`):
     - **Sync writes:** `syncRunService.ts` (`recordInsertedRows` / table attempt finish when rows were mutated, `finalizeSyncRun`, and `failSyncRun` when partial rows were persisted).
     - **Virtual parameters & table values:** `virtualParamService.ts` (`createVirtualParam`, `updateVirtualParam`, `renameVirtualParameterCategory`, `deleteVirtualParam`, `startExcelUpload`, `processAllParamsUpload`, `updateRowParamValues`, `updateDataViewerParameterCell`, `updateDataViewerParameterBatch`).
     - **Company advanced settings & source currency:** `companyAdvancedSettingsService.ts` (`saveCompanyAdvancedSettings`, `saveSourceHomeCurrency`).
     - **External data sources & table schemas:** `externalDbService.ts` (`createExternalDb`, `updateExternalDb`, `deleteExternalDb`, `addTableToExternalDb`, `updateTableToExternalDb`, `removeTableFromExternalDb`, `upsertTablesBatch`, `createExternalDbWithTables`).
2. **Pluggable `ReportExecutionCacheStore` Contract (Future Multi-Instance / Redis Scalability):**
   - Define `ReportExecutionCacheStore` with `get`, `set`, `getOrCompute` (single-flight in-flight deduplication), `invalidateCompany`, `clear`, and `getStats`.
   - Ship a default `InMemoryReportExecutionCacheStore` with strict memory guardrails:
     - `ttlMs = 45_000` (configurable via env, e.g., `REPORT_CACHE_TTL_MS`).
     - `maxEntries = 64` (LRU eviction on access).
     - `maxTotalBytes = 64 * 1024 * 1024` (`64 MB` approximate byte budget) and `maxEntryBytes = 10 * 1024 * 1024` (`10 MB` per entry; oversized payloads bypass cache cleanly without failing the request).
     - Never cache rejected/thrown errors; clean up in-flight promises in `finally`.
     - Provide an emergency/test bypass switch (`REPORT_CACHE_DISABLED=true`) and `clear()` hook for deterministic test isolation.
   - **Cache key isolation:** Key every cached strategy result by `stableSerialize([companyId, reportDataRevision, reportKey, externalDbId, canonicalStrategyFilters, lang])` — explicitly stripping view/pagination/comparison keys (`page`, `pageSize`, `search`, `sortBy`, `sortDirection`, `currency`, `comparison`) so all paginated pages, currency/search refinements, and sort changes reuse the same strategy output without re-querying MongoDB.
   - **Comparison caching:** When `comparison` is requested, cache each historical year's `strategy.execute()` through the **same** cache key (`yearPeriodFilters`), avoiding redundant historical re-executions across repeated or overlapping comparison queries.
   - **Immutability guard:** Treat cached `ReportExecutionResult` objects as read-only; `applyReportQuery` MUST NOT mutate cached row arrays or nested summary objects in place.
3. **Bounded Parallel Continuation & Comparison Stripping (`ReportViewer.tsx`):**
   - Send `pageSize: 200` on the initial `runReport` request (`ReportViewer.tsx`).
   - When `pagination.totalPages > pagination.page`, fetch pages `2..pagination.totalPages` in bounded parallel batches (`CONCURRENCY = 4`) while **omitting `comparison`** on continuation requests (`page > 1`) because `comparison`, `comparisons`, and `comparisonOptions` are already returned by page `1`.
   - Preserve exact deterministic row ordering (`page 1` followed by `page 2`, `page 3`, ..., `page N` in page index order, never arrival order).
   - Cancel all remaining batch requests immediately on `AbortController.abort()` (filter change, report switch, source switch, or unmount).
4. **Deferred Snapshot Loading (`ReportViewer.tsx`):**
   - Do NOT call `fetchReportSnapshots(companyId)` on initial route mount while `isReportFilesOpen === false` and no tracked snapshot is `'pending'`.
   - Fetch snapshots when the user opens `"Archivos de reportes"` (`isReportFilesOpen === true`) or after creating a snapshot, and retain the 5s polling loop strictly while at least one snapshot has `status === 'pending'`.

### 2. Package 1B — Tenant Indexing, Single-Scan Customer Metadata, `items-without-sales` Fix & Lean Context

1. **Declarative Tenant Collection Index Registry (`dynamicModelRegistry.ts`):**
   - Define a declarative registry mapping table names + available schema fields to minimal, high-selectivity MongoDB indexes (created ONLY when all indexed fields exist on the table's schema/params, avoiding dead indexes on unrelated tables):
     - Date-filtered billing & payment collections (`Invoice`, `SalesReceipt`, `CreditMemo`, `Bill`, `ReceivePayment`, `Payment`, `CustomerPayment`): `{ TxnDate: 1 }` and `{ TxnDate: -1, Id: -1 }` (plus `{ PaymentDate: 1 }` or `{ Date: 1 }` if configured as the payment date field).
     - `Invoice` receivables aging filter: `{ IsPaid: 1, BalanceRemaining: 1, TxnDate: 1 }`.
     - Line-item collections: `{ InvoiceId: 1 }` (`InvoiceLineItem`), `{ SalesReceiptId: 1 }` (`SalesReceiptLineItem`), `{ BillId: 1 }` (`BillLineItem`).
     - `Items`: `{ ItemType: 1, Name: 1 }` and `{ Name: 1 }`.
     - `Customer`: `{ FullName: 1 }`.
   - Attach declared indexes in `DynamicModelRegistry.buildSchemaFromParams(params, tableName)` and ensure `model.createIndexes()` runs at most once per `(conn.name, collectionName)` process lifetime (tracked in a `Set`, logging warnings on failure without crashing or blocking report reads).
2. **Single-Scan Customer Metadata (`loadCustomerMetadata`):**
   - Introduce `loadCustomerMetadata(externalDb, tenantConnection, cacheScope?)` in [reportModelUtils.ts](../../../apps/databi-server/reports/reportModelUtils.ts) executing **1** projected `Customer` read (`{ Id: 1, ParentId: 1, Sublevel: 1, Name: 1, FullName: 1, consolidatedCustomer: 1 }`) to build both `CustomerConsolidationMap` and `CustomerHierarchy`.
   - Cache per `(companyId, reportDataRevision, externalDbId)` inside `ReportExecutionCacheStore` (or bounded helper LRU sharing `reportDataRevision`) so switching across `Ventas`, `Facturas`, `Facturación-Pagos`, `Antigüedad`, and `Clientes` reuses metadata without re-scanning `Customer`.
   - In `customerListReportStrategy.ts`: project `ParentId` and `Sublevel` directly inside the main aggregation, compute `buildCustomerHierarchy(detailRows)` in memory (removing the separate `loadCustomerHierarchy` DB query), and remove the MongoDB `$sort` stage superseded by the mandatory JS hierarchy comparator (`detailRows.sort`).
   - In `invoiceReportStrategy.ts`, `salesReportStrategy.ts`, `billingPaymentsByCustomerReportStrategy.ts`, and `accountsReceivableAgingReportStrategy.ts`: run `loadCustomerMetadata` **once per source in parallel (`Promise.all`)** alongside document aggregations (never sequentially after aggregations and never as two separate `Customer` scans).
3. **`O(N + M)` `items-without-sales` Activity Query (`noSalesReportUtils.ts`):**
   - Eliminate the per-line `$lookup` with `$expr: { $cond: ... }` against `Items` from `queryItemDocumentActivity`.
   - Load `Items` reference metadata (`{ Id: 1, Name: 1, ItemType: 1 }`) **once** per `items-without-sales` execution and build `O(1)` lookup maps (`byId`, `byName`, tracking duplicate keys for strict unresolved-reference ambiguity detection).
   - Keep document date filtering (`TxnDate < endExclusive`) index-backed (using `{ TxnDate: 1 }` and `{ InvoiceId: 1 }` / `{ SalesReceiptId: 1 }` / `{ BillId: 1 }`), aggregate line quantities per `(documentId, itemId, itemName)` first, and apply the exact `enabledItemTypes` inclusion filter + fail-closed `422 ITEM_REFERENCE_UNRESOLVED` validation in `O(1)` Map lookups over aggregated item keys (matching `itemTypeReadService.ts` semantics 1:1 on missing references, duplicate keys, and unknown `ItemType` values).
4. **Lean `resolveReportContext` & Declarative Strategy `sourceScope`:**
   - Add optional `sourceScope?: 'singleSource' | 'companyOriginSources'` on `ReportStrategy['definition']` (default `'singleSource'`; `'companyOriginSources'` set explicitly on `sales` and `total-billing`).
   - Allow [reportController.ts](../../../apps/databi-server/controllers/reportController.ts) to forward the middleware-authorized `companyId` (`getAuthorizedCompanyId(res)`) into `reportService.executeReport`, `getReportComparisonOptions`, and `getAuthorizedReportDefinition`. Inside `resolveAuthorizedExternalDb`, verify `String(externalDb.companyId) === authorizedCompanyId` without re-querying `AuthorizationAssignment.exists` (while keeping the `AuthorizationAssignment.exists` check intact whenever `authorizedCompanyId` is omitted by direct callers/tests).
   - Fetch `ExternalDb.find({ companyId })` ONLY when `sourceScope === 'companyOriginSources'`; for single-source strategies, pass `externalDbs: [externalDb]` directly (zero extra `ExternalDb` collection query).

### 3. Package 1C — Client Scoped Report Cache, Revision Observer & Summary Fast-Path

1. **`X-Databi-Report-Rev` Header & Observer (`reportDataObserver.ts`):**
   - Server emits `X-Databi-Report-Rev: <companyId>:<reportDataRevision>` on `/reports`, `/reports/:reportKey/run`, `/reports/:reportKey/comparison-years`, and every report-data-mutating HTTP response.
   - Client [apiClient.ts](../../../apps/databi-client/src/api/apiClient.ts) passively inspects `X-Databi-Report-Rev` on every response (same observer pattern as `X-Databi-Authz-Rev`): when the observed revision for `companyId` differs from the stored revision, it updates the tracked revision, calls `invalidateScopedCache('report-result:')` and `invalidateScopedCache('reports-catalog:')`, and broadcasts `{ companyId, rev }` over `BroadcastChannel('databi:report-data')` to sibling tabs.
2. **Bounded Client Report Result Cache (`scopedCache.ts` + `ReportViewer.tsx`):**
   - Extend [scopedCache.ts](../../../apps/databi-client/src/api/scopedCache.ts) with optional namespace-bounded LRU eviction (`namespace?: string; maxEntries?: number`, default `maxEntries = 12` for `report-result:`) so browser memory remains bounded while switching reports.
   - Cache assembled viewer results in `ReportViewer.tsx` via `getScopedCached` (`namespace: 'report-result'`, `maxEntries: 12`, `ttlMs: 60_000`) keyed by `[userId, sessionExpiresAt, companyId, reportDataRevision, selectedSourceId, selectedReportKey, sourceSchemaKey, requestSignature]`.
   - Clearing session or switching active company calls `clearScopedCache()`, synchronously purging all cached report rows (zero cross-tenant leakage, ERS §3.10).
3. **Unfiltered Summary Fast-Path (`reportQuery.ts`):**
   - In `applyReportQuery`, when `result.summary` is already present and neither `filters.search` nor a narrowing `filters.currency` filtered out any row (`filteredRows === rows`), return `resultWithSummary.summary` directly instead of calling `updateSummary(...)` to re-scan and re-sum every row on every page slice.

### 4. Future Scalability Guardrails (Mandatory for All New Reports & Origins)

Every future report strategy, external data origin adapter, or multi-instance deployment MUST satisfy:

1. **Declarative index registration:** Any new strategy filtering, sorting, or joining on a tenant field MUST register its index in the declarative tenant index registry (no unindexed `COLLSCAN` hot paths).
2. **Single-scan shared master loaders:** Strategies needing customer hierarchy/consolidation or item catalogs MUST reuse shared loaders (`loadCustomerMetadata`, etc.) — never issue duplicate full scans of the same collection in one execution.
3. **Explicit `sourceScope`:** Every strategy declares `'singleSource'` or `'companyOriginSources'`; never load all company `ExternalDb` docs unless the strategy genuinely aggregates across multiple sources.
4. **Pure, immutable cacheable outputs:** `strategy.execute()` MUST return pure data without mutating shared context objects, and every future data mutation service MUST call `bumpCompanyReportDataRevision(companyId, session?)` so both in-process and future Redis cache stores invalidate consistently.
5. **Store-agnostic caching:** Controllers and services MUST depend only on the `ReportExecutionCacheStore` interface — never assume process-local `Map` semantics directly.

## Mandatory Fail-Closed RBAC Facade & Activity Logger Governance Matrix

Per [RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md) and [Activity logs](../2026-11-28-Loggers/requerimientos.md):

| Endpoint / Action | `authz` Policy (BE + FE) | `audit` Policy | Cache & Tenant Isolation Rule |
| --- | --- | --- | --- |
| `GET /reports` | **BE:** `requireCompanyPermission('report', 'read', resolveExternalDbCompany)` via `companyAuthorizationFacade` (`ownedResources: externalDbId`). **FE:** `useCompanyPermissions()` `hasPermission('report', 'read')`. | `exempt` (`read_only_query` — unchanged in `ENDPOINT_GOVERNANCE_MANIFEST`). | Server emits `X-Databi-Report-Rev`; client `reports-catalog:` key scoped by `[userId, sessionExpiresAt, companyId, externalDbId, sourceSchemaKey]`. |
| `POST /reports/:reportKey/run` | **BE:** `requireCompanyPermission('report', 'run', resolveExternalDbCompany)` runs **fresh on every HTTP page request** (`page = 1..N`) before any cache lookup; `externalDb.companyId === authorizedCompanyId` verified fail-closed. **FE:** `hasPermission('report', 'run')`. | `low_latency_telemetry` (`advanced_activity`, `report.query.executed`): emitted **once** on `page === 1` (or omitted); continuation slices (`page > 1`) suppress duplicate telemetry to prevent 20×–100× log spam while preserving full failure logging (`result: 'failure'`). | Paginated (`{ paginate: true }`, `pageSize <= 200`, preserves `VULN-10`). Server cache key includes `companyId` + `reportDataRevision` + `externalDbId` + `lang`. |
| `POST /reports/:reportKey/comparison-years` | **BE:** `requireCompanyPermission('report', 'run', resolveExternalDbCompany)`. **FE:** `hasPermission('report', 'run')`. | `exempt` (`read_only_query` — unchanged). | Uses indexed `{ TxnDate: 1 }` and emits `X-Databi-Report-Rev`. |
| `POST /reports/:reportKey/export` & `POST /reports/:reportKey/export-file` | **BE:** `requireCompanyPermission('report', 'export', resolveExternalDbCompany)`. **FE:** `hasPermission('report', 'export')`. | `committed_mutation` (`advanced_activity`, `report.export.completed` / `report.export.failed` — awaited, unchanged). | May reuse warm `ReportExecutionCacheStore` strategy output (`paginate: false`) strictly AFTER `report:export` succeeds, cutting export generation latency too. |
| `GET /report-templates/snapshots` | **BE:** `requireCompanyPermission('report_snapshot', 'read', resolveReportTemplateCompany)` (unchanged). **FE:** `hasPermission('report_snapshot', 'read')` + deferred until `isReportFilesOpen` or active `'pending'` snapshot. | `exempt` (`read_only_query` — unchanged). | Scoped strictly by `companyId` (unchanged). |

*No new routes, no new `AUTHORIZATION_CATALOG` permissions, and no new `LOG_ACTION_CODES` are introduced; `tests/endpointGovernance.test.ts` remains 100% green.*

## Authorization, privacy, and errors

- **Zero cross-tenant cache leakage:** Cache lookup happens **strictly after** `requireCompanyPermission` + `companyAuthorizationFacade.authorize` verifies the authenticated user's permission on the persisted `ExternalDb.companyId`. Cache keys always prefix with `companyId` and `externalDbId`.
- **Cache failure resilience:** Any unexpected cache store error (e.g., future Redis timeout or eviction error) MUST log a warning and fall through cleanly to direct `strategy.execute()` execution — caching is strictly a read-through optimization, never a single point of failure.
- **Unresolved item references (`items-without-sales`):** Preserves `422 ITEM_REFERENCE_UNRESOLVED` (`AppError`) whenever any referenced line-item `ItemId`/`ItemName` resolves to `0` items, `> 1` ambiguous items, or an unrecognized `ItemType` when `enabledItemTypes` filtering is active.
- **Abort & cancellation safety:** Aborting a client report load (changing source, report, date range, or company) immediately aborts all in-flight continuation batch requests and discards stale responses without clearing valid errors or leaking rows from a previous company (ERS §3.10).

## Acceptance criteria

### Package 1A
- [ ] `Company.reportDataRevision` increments atomically across all listed sync, virtual parameter, advanced settings, and external DB mutation services, invalidating cached report executions immediately.
- [ ] `ReportExecutionCacheStore` + `InMemoryReportExecutionCacheStore` enforce `TTL`, `maxEntries`, `maxTotalBytes`, `maxEntryBytes`, single-flight deduplication, non-caching of errors, and tenant-scoped keys.
- [ ] Requesting pages `1..N` of a multi-page `/reports/:reportKey/run` executes `strategy.execute()` **once**, emits **1** `report.query.executed` log, keeps `{ paginate: true }` (`VULN-10`), and enforces `report:run` on every HTTP request.
- [ ] `ReportViewer.tsx` requests `pageSize: 200`, omits `comparison` on `page > 1`, loads pages `2..N` in bounded parallel batches (`concurrency = 4`) preserving exact page order, aborts cleanly on state change, and defers `fetchReportSnapshots` until `isReportFilesOpen` or pending snapshot polling.

### Package 1B
- [ ] `DynamicModelRegistry` declares and idempotently builds report query indexes (`TxnDate`, `{ IsPaid, BalanceRemaining, TxnDate }`, line foreign keys, `ItemType`/`Name`, `FullName`) once per `(tenantDbName, collectionName)`, verified via `IXSCAN` explain plans.
- [ ] `loadCustomerMetadata` unifies consolidation + hierarchy into a single `Customer` scan; `customer-list` eliminates both the 2nd `Customer` scan and redundant MongoDB `$sort`; `sales`, `invoices`, `billing-payments-by-customer`, and `accounts-receivable-aging` load customer metadata once per source in parallel with document aggregations.
- [ ] `items-without-sales` eliminates per-line `$expr` `$lookup` against `Items`, maintains `100%` parity on results and `422 ITEM_REFERENCE_UNRESOLVED` error handling, and runs in `O(N + M)`.
- [ ] `resolveReportContext` reuses middleware-authorized `companyId` (with fail-closed fallback for direct callers) and skips `ExternalDb.find({ companyId })` on `'singleSource'` strategies.

### Package 1C
- [ ] Server emits `X-Databi-Report-Rev: <companyId>:<rev>` on report and report-data-mutating endpoints; client `reportDataObserver` invalidates `report-result:` / `reports-catalog:` caches on revision change and broadcasts across tabs via `BroadcastChannel('databi:report-data')`.
- [ ] `scopedCache.ts` enforces namespace-bounded LRU eviction (`report-result:` capped at `12` entries), `ReportViewer.tsx` reuses fresh cached results in `0 ms` / `0` network calls when toggling back to a recently loaded report, and tenant/session switches purge cached rows synchronously.
- [ ] `applyReportQuery` skips redundant `updateSummary` recalculation when `result.summary` already exists and `filteredRows === rows`, while preserving exact summary recalculation under `search` or `currency` filtering.

## Dependencies and ownership

- [Reports](../2026-11-28-Reportes/requerimientos.md) — Report catalog, viewer controls, continuous loading state, and integral report authoring standard.
- [Report types](../2026-11-29-Tipos-de-reportes/requerimientos.md) — Business definitions and column/filter rules for each of the 10 report types.
- [Monetary consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md) — Home-currency valuation and multi-currency rules preserved unchanged.
- [Customer Sublevels](../2026-12-22-customer-sublevels/requerimientos.md) — Customer hierarchy sorting and family path fields preserved unchanged.
- [Advanced Company Settings](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md) — `enabledItemTypes` (`422 ITEM_REFERENCE_UNRESOLVED`), `baseCurrency`, and `consolidatedCustomer` invalidation triggers.
- [Templates, files, and exports](../2026-11-28-Plantillas-y-archivos/requerimientos.md) — Snapshot list/polling lifecycle and server export pipelines.
- [RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md) — `VULN-10` paginated `/run` & `report:export` enforcement, `ENDPOINT_GOVERNANCE_MANIFEST`, and `X-Databi-Authz-Rev` observer pattern.
- [Frontend performance and fluidity](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) — Shared `scopedCache.ts` discipline, narrow selectors, and UI fluidity guardrails.
- [Activity logs](../2026-11-28-Loggers/requerimientos.md) — `report.query.executed` and `report.export.*` audit contracts.

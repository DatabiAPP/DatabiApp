# Plan: Frontend Performance and Fluidity

> Canonical monorepo specification for FE performance optimization and future-proofing guardrails. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

- **Status:** **Waves 1–6 implemented and automated-verified (2026-12-27)** (`TODO-21`–`TODO-25`: lazy click-to-edit `ColumnPopulationModal` eliminating the `País` freeze, Monotonic Authorization Revision Observer `X-Databi-Authz-Rev` + `authzSlice`/`BroadcastChannel`, lazy `<HoverTooltip>`, unified `rAF` `ResizeObserver`, `parameterSlice.loadedTablesByKey`, and slice `condition` deduplication). Production `next build --turbopack` trace & deferred items (`TODO-12`) remain out of scope for this wave.
- **Audit scope:** Full static & live-runtime audit of `apps/databi-client/src/`, `apps/databi-client/next.config.ts`, `apps/databi-client/src/middleware.ts`, `apps/databi-client/package.json`, `apps/databi-client/src/app/globals.css`, and cross-layer `/backend/*` startup/authorization latency — **50 findings** (`17` `P0`, `21` `P1`, `12` `P2`).
- **Out of scope / preserved intentionally:**
  - Changing backend API schemas, pagination contracts, or authorization logic.
  - Removing `await headers()` in `apps/databi-client/src/app/layout.tsx:29` (intentional for per-request CSP nonce generation).
  - Removing `flushSync` in `apps/databi-client/src/components/reports/ReportViewer.tsx:414` (intentional for synchronous `beforeprint` DOM readiness).
  - Parent-owned concurrent files (`usuarios/page.tsx`, `roles-y-permisos/page.tsx`, `RolePermissionGroups.tsx`, `CompanyCustomRolesTab.tsx`, `CreateCompanyRoleDialog.tsx`, `CreateCompanyUserModal.tsx`, `ManageUserCompaniesModal.tsx`, `i18n/es.ts`).

## Prioritized implementation TODOs

### Wave 1 — Highest-impact click-lag & frame-drop fixes (`P0`)

1. [x] **TODO-1 [P0 — F-01 & F-33: Single root `TooltipProvider` & lazy overflow tooltips]:**
   - Mounted ONE root `<TooltipProvider delayDuration={250} skipDelayDuration={150}>` in `src/app/ReduxProvider.tsx`; removed duplicate `<TooltipProvider>` from `ui/sidebar.tsx`.
   - `Tooltip()` in `ui/tooltip.tsx` uses a context guard (`TooltipProviderContext`) so inside the app it mounts zero nested providers (only `<TooltipPrimitive.Root>`), while preserving a standalone fallback for unit tests rendered outside `ReduxProvider`.
   - Added `src/components/ui/overflow-tooltip.tsx` (`OverflowTooltipSpan`): idle cells render a plain `<span>{children}</span>` with zero Radix roots, zero portals, and zero duplicated JSX; mounts a fixed-position portal only on hover/focus when `scrollWidth > clientWidth + 1` (skips cells with interactive descendants). Wired into `DataTable.tsx` (`TruncatedCellContent`), `expandableListItem.tsx` (`TruncatedTooltipText`), and `ActivityResourceLabel.tsx`.

2. [x] **TODO-2 [P0 — F-02, F-03, F-35 & F-36: Pure-CSS sticky separator, reflow-free `DataTable`, JSX-aware `minWidth` & CSS containment]:**
   - Deleted the `scroll` event listener calling `getBoundingClientRect()`, `transitionend` listener, and JS-positioned `action-column-separator` overlay in `DataTable.tsx` (sticky CSS `shadow-[inset_1px_0_0_var(--border)]` already paints the divider).
   - Decoupled `cachedLayout` from `measuredLayout` deps via `cachedLayoutRef`; avoided executing arbitrary JSX `column.render()` during width sampling for plain primitive values; updated `getRenderedTextLength` to measure `TagValueList` (`props.items`) + badge padding; added optional `minWidth?: number` on `TableColumn` (`src/types/tableViewer.ts`) honored in `calculateColumnWidths`.
   - Added `contain: layout style` on `DataViewer`'s scroll container. *(Amended 2026-12-26: `[content-visibility:auto]` was removed from `EntityListCard` to eliminate Chromium GPU/Dialog repaint risks on short paginated lists.)*

3. [x] **TODO-3 [P0 — F-04, F-12 & F-32: Ref-counted, abort-isolated scoped SWR cache]:**
   - Created `src/api/scopedCache.ts` with ref-counted `AbortController` isolation (unmounting one consumer detaches its listener without aborting another active caller's shared fetch; upstream aborts only at ref-count `0`) and synchronous `clearScopedCache()` wired via Redux listener middleware in `src/store/store.ts` on `clearSession`, `restoreSession`, `clearSelectedCompany`, and company-changing `setSelectedCompany`.
   - Wired `useCompanyPermissions.ts` (`getCompanyPermissions`), `CompanySwitcher.tsx` (removed `activeCompanyId` from fetch effect deps + scoped cache for `getPlatformCapabilities` and `getCompanies`), `gestion-de-empresas/page.tsx` (`getPlatformCapabilities`), and `useColumnVisibilityPreference.ts` (reads via scoped cache with `ReactReduxContext`-safe scope lookup, invalidated on `save`/`reset`/`saveNumberFormat`/`saveAmountScale`).

4. [x] **TODO-4 [P0 — F-05 & F-06: Stabilize `DataViewer` props & narrow `state.dataSources` selectors]:**
   - Stabilized `columns`, `visibleTableColumns`, `columnOptions`, `rows`, `boolLabels`, `isRowDetailAvailable`, `onRowDetail`, and `paginationConfig` in `registros-de-actividad/page.tsx` (and moved `setSelection(null)` out of render into `useEffect`).
   - Stabilized `boolLabels` / `isNotCustomerTreeHeading` in `inicio/page.tsx`, and `sharedBoolLabels`, `sharedPaginationLabels`, `templateListLabels`, `reportFilesLabels`, `dataSourcesById`, and callbacks in `ReportViewer.tsx`.
   - Replaced whole-slice `useAppSelector(state => state.dataSources)` in `inicio/page.tsx` and `ReportViewer.tsx` with narrow primitive selectors (`loading`, `loadedCompanyId`, `Boolean(error)`, `Boolean(activeRequestId)`). Also kept `ReportSelector` visible during background revalidation when `dataSources.length > 0`.
   - **Parent-owned boundary:** `usuarios/page.tsx` and `roles-y-permisos/page.tsx` left untouched for concurrent parent-agent work.

5. [x] **TODO-5 [P0 — F-07: Remove heavy `backdrop-blur-sm` from dashboard `DialogOverlay`]:**
   - Replaced `bg-black/40 backdrop-blur-sm` with `bg-black/50` in `src/components/ui/dialog.tsx`.

6. [x] **TODO-6 [P0 — F-08, F-23 & F-34: Dynamic exporters, lazy PDF pages & instant navigation feedback]:**
   - Switched `src/components/reports/export/index.ts` to async dynamic-import wrappers for `xlsx`, `jspdf`, and `jspdf-autotable` and updated `ReportExportActions.tsx` & `ReportViewer.tsx` to `await exportReportToExcel(...)`.
   - In `ReportFilePreviewDialog.tsx`: debounced `ResizeObserver` (`150ms`), removed redundant `data.slice()`, and lazy-rendered PDF pages via `IntersectionObserver` with reserved height placeholders.
   - Replaced `return null` in `src/app/(dashboard)/loading.tsx` with a structural card skeleton *(superseded and scheduled for revert in Wave 5 `TODO-17` because full-page route skeletons violate `databi-app-guide` Invariant #7)*.
   - Added `src/components/sideBar/SidebarLinkPendingHint.tsx` using Next.js 15 `useLinkStatus` (guarded safely for stubbed unit tests) inside `AppPermissionNavItem.tsx` and `appNavbarContentSecondary.tsx`.
   - **Deferred:** Web Worker offload for `XLSX.read()` and `yieldToMain()` helper (only add once a benchmarked chunked loop needs it).

### Wave 2 — Jank elimination, navigation speed & concurrency (`P1`)

7. [x] **TODO-7 [P1 — F-09, F-10 & F-11: Optimize `Select`, `DataTable` keys/tabindex]:**
   - Replaced `React.Children.toArray()` in `ui/select.tsx` `hasEnabledSelectItem` with early-exit `React.Children.forEach`, keeping `disabled` short-circuit.
   - Removed `<TableBody key={showSkeletonRows ? 'loading' : 'ready'}>` remounting and switched to stable row keys (`rowKeyField` / `row.id` fallback to index) in `DataTable.tsx`.
   - Removed `tabIndex={0}` from idle non-overflowing cells via `OverflowTooltipSpan`.

8. [x] **TODO-8 [P1 — F-12, F-13 & F-16: Remove redundant fetches, eager tabs & hard reloads]:**
   - Removed `activeCompanyId` from `CompanySwitcher.tsx` fetch effect deps and deduplicated `getPlatformCapabilities`.
   - Removed eager `forceMount` on `gestion-de-empresas/page.tsx` tabs (`advanced` uses `forceMount={advancedTabVisited}` to mount lazily on first click while preserving drafts afterward).
   - Replaced `window.location.assign(...)` with `router.push(...)` in `AppDataSync.tsx`.

9. [x] **TODO-9 [P1 — F-14, F-15 & F-17: Lazy-load modals, remove artificial delays & fix layout transitions]:**
   - Lazy-loaded `RowDetailModal`, `ColumnPopulationModal`, and `ColumnVisibilityModal` in `inicio/page.tsx`, and `ReportFilesList` and `ReportTemplatesList` in `ReportViewer.tsx` via `React.lazy` + `<Suspense fallback={null}>` (kept `ReportAdvancedFilters` static since it renders its trigger inline).
   - Removed artificial post-response delays in `useMinDelay.ts`, `useDeleteEntity.ts`, `useEntityMutation.ts`, `useConnectionVerify.ts`, and `geoSlice.ts`.
   - Replaced `transition-all` with `.expandable-list-content` in `InlineParameterEditor.tsx` and `transition-colors duration-150 motion-reduce:transition-none` in `TableSelectButton.tsx`; removed `margin-bottom` transition from `.report-viewer-controls` in `globals.css`.

10. [x] **TODO-10 [P1 — F-18, F-19 & F-20: Concurrent search inputs & `useTableViewer` hygiene]:**
    - Applied `useDeferredValue` to client-side search queries in `CompanySwitcher.tsx`, `ReportTemplatesList.tsx`, `ReportFilesList.tsx`, and `ParameterConfigurationModal.tsx`.
    - Memoized `cacheKey` and moved fallback ref updates (`lastTableDataRef`, `lastPaginationRef`) into `useEffect` in `useTableViewer.ts`.
    - Fixed `TemplateRow` prop churn in `ReportViewer.tsx` (`dataSourcesById` `Map`, memoized `labels` & callbacks).
    - **Parent-owned boundary:** `ManageUserCompaniesModal.tsx`, `RolePermissionGroups.tsx`, `CompanyCustomRolesTab.tsx` left untouched.

### Wave 3 — Bundle hygiene, micro-polish & governance (`P2`)

11. [x] **TODO-11 [P2 — F-21, F-24, F-25, F-26, F-27, F-29, F-30, F-31]:**
    - Fixed `externalSignal` listener cleanup in `apiClient.ts` (`apiFetch`).
    - Hoisted `Intl.DateTimeFormat` (`LOG_DATE_FORMATTER`, `LOG_TIME_FORMATTER`) in `registros-de-actividad/page.tsx`; memoized `filterConfigs`, `initialFilters`, `groups`, `statusConfig` in `parametros/page.tsx` and `ParameterConfigurationModal.tsx`.
    - Switched `ActivityChangeValue.tsx` from per-cell `ResizeObserver` to lazy `onPointerEnter`/`onFocus` overflow check.
    - Memoized `TabsContext` value in `ui/tabs.tsx`.
    - Guarded `selectableRows`/`selectedPageCount` behind `selectionEnabled` in `DataTable.tsx`; added guarded tenant/session resets to `dataSourceSlice.ts` and `parameterSlice.ts`.
    - Replaced per-component `matchMedia` listeners in `use-mobile.ts` with a singleton `useSyncExternalStore` subscription (mock-safe per subscriber cycle).
    - Replaced `JSON.stringify` per keystroke in `useHasChanges.ts` with recursive structural equality.
    - Enabled `experimental.optimizePackageImports: ['lucide-react', 'recharts', 'cmdk']` in `next.config.ts`.

12. [ ] **Deferred items (explicitly out of scope for Waves 1–3):**
    - Unused dependency removal in `package.json` / lockfile (`pdfkit`, `@types/pdfkit`, `simple-icons`, `cors`, `@vercel/blob`, `@vercel/functions`) — requires separate `pnpm remove` run outside sandbox.
    - Incremental extraction/split of the 3,301-line `ReportViewer.tsx` monolith and `experimental.reactCompiler` evaluation — deferred after production build profiling.
    - Remaining candidate static rules (`no-inline-dataviewer-props`, `no-static-heavy-export-import`, etc.) in `audit-ui-invariants.mjs` (`no-route-chrome-skeleton` and `no-modal-footer-primary-icon` promoted in 2026-12-26).

### Wave 4 — Redux-First Data Reuse & Zero Redundant Modal/Section Fetches (`P0` / `P1`)

13. [x] **TODO-13 [P0 — F-37 & F-42: Redux-First Virtual Parameters (`inicio/page.tsx` + `parameterSlice` + `useParameterDataSync`)]:**
    - Added memoized `selectParametersByTable(state, externalDbId, tableName)`, `selectAreParametersLoadedForDb(state, externalDbId)`, and `upsertTableParameters` in `src/store/parameterSlice.ts` (safely guarding optional `state.parameter` for partial mock test stores while keeping `loadedExternalDbIds` / `loadedAt` strictly for full-DB hydration).
    - Updated `inicio/page.tsx` to read virtual parameters directly from Redux `parameterSlice` whenever `loadedExternalDbIds.includes(selectedDbId)` and `loadedAt !== null`; on miss, fetches via `getVirtualParamsByTable` and hydrates Redux via `upsertTableParameters` (eliminating the private `virtualParamsCacheRef` map).
    - Keyed `useParameterDataSync.ts` by a sorted primitive `externalDbIdsKey` string instead of the `dataSources` array reference.

14. [x] **TODO-14 [P0 — F-38: Shared Company Metadata & Role Catalogs Across Pages and Modals]:**
    - Added `companiesById: Record<string, { id: string; name: string }>`, `upsertCompanies`, and `selectCompanyNameById(state, id)` in `src/store/authSlice.ts` (cleared on `clearSession` and user-changing `setSession`/`restoreSession`, optional-chaining safe for partial test mocks).
    - Wired `CompanySwitcher.tsx` and `BusinessSelectorForm.tsx` to dispatch `upsertCompanies` whenever companies load or are created.
    - Exported backward-compatible opt-in `getCompanyRolesCached`, `getDelegableCompanyPermissionsCached`, and `invalidateCompanyRolesCache` in `src/api/authorizationService.ts` (keyed by `[companyId, scopeKey]`, 60s TTL, invalidated automatically on `createCompanyRole`/`updateCompanyRole`/`deleteCompanyRole`).
    - **Parent-owned boundary:** `usuarios/page.tsx`, `roles-y-permisos/page.tsx`, and `CreateCompanyUserModal.tsx` left untouched for concurrent parent-agent integration with `selectCompanyNameById` / `getCompanyRolesCached`.

15. [x] **TODO-15 [P0 — F-39: Stop Unnecessary `force: true` Data-Source Polling When Idle]:**
    - Updated `AppDataSync.tsx` so the `30s` interval and `visibilitychange` listener pass `force: true` **only** when at least one source has `status === 'syncing'` or a non-terminal `sync` run; when all sources are idle, omits `force: true` so `DATA_SOURCE_TTL_MS` (`60s`) suppresses unnecessary `/external-dbs` polling.

16. [x] **TODO-16 [P1 — F-40 & F-41: Cache Report Catalogs & Reuse `tableViewerSlice` Inside `ColumnPopulationModal`]:**
    - Routed both `fetchReports` call sites in `ReportViewer.tsx` (main catalog and `ReportTemplatesList` lookup) through `getScopedCached` keyed by `[userId, sessionExpiresAt, companyId, sourceId, sourceSchemaKey]` (`60s` TTL); `ReportTemplatesList` lookup reads source origin from `dataSourcesById` (`Map` over Redux `selectNormalizedDataSources`).
    - Added `pageSize` prop (default `50`) to `ColumnPopulationModal.tsx` and passed `pageSize={ITEMS_PER_PAGE}` from `inicio/page.tsx` so unfiltered opens align with and reuse `state.tableViewer.tableCache` + `schemaCache`.

### Wave 5 — Loading Choreography Parity, Page-Scoped Modal Pre-Hydration & Stabilization (Implemented)

17. [x] **TODO-17 [P0 — F-36 & F-45: Live Stabilization Hotfixes Landed (2026-12-26)]:**
    - Added same-company guards in `CompanySwitcher.tsx` and `tableViewerSlice.ts` (`selectedCompanyId`) eliminating the infinite `Cargando datos…` reload deadlock.
    - Added `50ms` StrictMode abort grace window in `scopedCache.ts` (`clearScopedCache()` remains synchronous).
    - Removed `[content-visibility:auto] [contain-intrinsic-size:auto_72px]` from `EntityListCard`.
    - Updated `next.config.ts` fallback to `http://127.0.0.1:3001` and excluded `/backend/` & `/api/` from `middleware.ts` CSP nonce matcher.

18. [x] **TODO-18 [P0 — F-23, F-34 & F-43: Revert Generic Full-Page `(dashboard)/loading.tsx` Skeleton & Enforce `Configuración avanzada` Frame-1 Chrome Across ALL Pages]:**
    - Reverted `apps/databi-client/src/app/(dashboard)/loading.tsx` to `return null` (passing `no-route-chrome-skeleton` with 0 errors), retaining `SidebarLinkPendingHint` (`useLinkStatus`) on clicked nav items.
    - Audited all `src/app/(dashboard)` routes (`0` remaining full-page `<LoadingState>` wrappers): refactored `centro-de-ajustes/retencion-de-registros-de-actividad/page.tsx` and `cuenta/page.tsx` to render frame-1 real `<SeccionTitleGroup>`, `<Card>`, section toggles, and static `<Label>`/`<dt>` structure with `SkeletonTransition` strictly on dynamic values; added `.databi-reveal` on `<Alert variant="warning">` in `inicio/page.tsx` and fixed `shrink-0` mobile card sizing in `entityCardStyles.ts` + `roles-y-permisos/page.tsx`.

19. [x] **TODO-19 [P0 — F-44: Page-Scoped Modal Pre-Hydration & Complete `platform-capabilities` Dedup]:**
    - Routed `getPlatformCapabilities` through `getScopedCached` in `centro-de-ajustes/page.tsx`, `roles-y-permisos/page.tsx`, and `usuarios/page.tsx` (matching `gestion-de-empresas/page.tsx`, with `0` console / `>=400` errors on live route navigation).
    - Prefetched `getDelegableCompanyPermissions` via `getScopedCached` in parallel during `roles-y-permisos/page.tsx` hydration and passed `preloadedPermissions` / `preloadedPermissionsError` into `CreateCompanyRoleDialog` (Edit & Create modes, `0ms` spinner verified live with 40 pre-loaded checkboxes).
    - Passed `preloadedRoles` from `usuarios/page.tsx` to `CreateCompanyUserModal` alongside Redux `companiesById` (`0ms` hydrated open verified both by unit assertion and live Playwright check).

20. [x] **TODO-20 [P1 — F-45 (Backend Follow-Up): Parallelize `requireAuth` DB Round-Trips]:**
    - Parallelized `User.findById` and `getCompanyIdsForUser` inside `loadUserFromDb` in `apps/databi-server/middlewares/requireAuth.ts` (`Promise.all`), cutting serialized per-request auth latency without altering revocation or tenant isolation guarantees (`ERS §3.10`). Production `next build --turbopack` trace profiling remains an optional follow-up.

### Wave 6 — Lazy Inline Table Editing, Monotonic Authorization Revision Observer & Post-Wave-5 Regression Closure (`P0` / `P1` — Implemented)

21. [x] **TODO-21 [P0 — F-46: Eliminate `ColumnPopulationModal` `51 × 249` Radix `<SelectItem>` Freeze, `51×` `GET /countries` Storm & Row-Height Ballooning]:**
    - **1-click `"Valor"` parity & `WeakMap`/open-populated `<CountryCategorySelect>` (Updated 2026-12-27):** Replace the 2-click `activeEditRowKey` button wrapper in [DataTable.tsx](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx) with direct 1-click `<ParameterFieldControl compact />` (matching Step `(2)` `"Valor"` in `ColumnPopulationModal` and `<SelectTrigger size="xs">` in [usuarios/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/usuarios/page.tsx>)), sharing `WeakMap`-cached `<SelectItem>`s populated inside `<SelectContent>` strictly when `open={true}` (`CountryCategorySelect`) so closing keeps `<Select>` lightweight (`~2ms/row` instead of `4.7s`) while opening on **1 click** directly from Redux.
    - **Catalog thunk deduplication & constant `37px` row geometry:** Add `createAsyncThunk` `condition` guards (`!loading && !loaded`) + memoized `selectCountryNameByCode` `Map` selector in [countrySlice.ts](../../../apps/databi-client/src/store/countrySlice.ts) and matching `condition` guards in [geoSlice.ts](../../../apps/databi-client/src/store/geoSlice.ts). Remove stacked `<p className="text-xs">` loading/empty helper lines from `CountryCategorySelect` in [ParamValueEditor.tsx](../../../apps/databi-client/src/components/appModals/rowDetailModalComponents/ParamValueEditor.tsx) (`lines 60-87`, fixing the Frame-1 `"No hay países disponibles."` bug before `fetchCountries.pending`) in favor of a single `h-7` compact skeleton/trigger inside `h-[37px] max-h-[37px] max-w-0 overflow-hidden` cells.
    - **Row memoization, filter inheritance & batched cache sync:** Extract `React.memo(DataTableRow)` in `DataTable.tsx`, memoize `population`/`boolLabels`/`pagination` props in [ColumnPopulationModal.tsx](../../../apps/databi-client/src/components/tableViewer/ColumnPopulationModal.tsx) (`lines 638-712`), pass active `inicio/page.tsx` filters + `isolated: true` to `useTableViewer` (preventing `clearCurrentTable()` on modal close), preload the lazy `ColumnPopulationModal` chunk when `Más acciones` opens, replace the `50×` `dispatch(updateCachedRow)` loop with one batched `updateCachedRows` action updating `missingRequiredParameters` & `requiredParameterStatus`, and invalidate/refresh parent `tableCache` after `exclude` (`applyToAll: true`) saves.

22. [x] **TODO-22 [P0 — F-47: Monotonic Authorization Revision Observer Pattern (`X-Databi-Authz-Rev` + Redux `authzSlice` / `peekScopedCached` + `BroadcastChannel`)]:**
    - **Backend revision stamp (coordinated with [RBAC, Facade, and Audit Governance](../2026-12-27-rbac-facade-and-audit-governance/plan.md)):** Maintain monotonic `authzRevision` on `Organization` (incremented atomically on role CRUD, policy update/restore, membership assign/update/revoke, user deletion, and company create/delete) and attach response header **`X-Databi-Authz-Rev: <orgId>:<rev>`** on authenticated API responses (plus bootstrap `authzRevision` in `/auth/session`, `/authorization/permissions`, and `/authorization/capabilities`).
    - **Synchronous Frame-1 reads (`authzSlice` + `peekScopedCached`):** Add a Redux `authzSlice` (and export synchronous `peekScopedCached<T>(key)` in [scopedCache.ts](../../../apps/databi-client/src/api/scopedCache.ts)) holding `permissionsByCompany[companyId]`, `capabilities`, and `knownAuthzRev` with a `15 min` safety fallback TTL (and `5 min` for `useColumnVisibilityPreference` with `useSyncExternalStore` store subscription). Initialize `useCompanyPermissions`, `useColumnVisibilityPreference`, `centro-de-ajustes`, `gestion-de-empresas`, `roles-y-permisos`, and `usuarios` synchronously on Frame 1 (`status === 'ready'`, `0ms` spinner flash, `0` `EMPTY_VISIBLE_COLUMNS` blank-table flash on `/inicio`).
    - **Reactive observer invalidation:** Compare `X-Databi-Authz-Rev` inside [apiClient.ts](../../../apps/databi-client/src/api/apiClient.ts) (`apiFetch`) against `knownAuthzRev` and trigger background *stale-while-revalidate* permission/capability/role refresh **only** when `incomingRev !== knownAuthzRev`; broadcast local authz mutations across sibling tabs via `BroadcastChannel('databi:authz')`; and force immediate revalidation on any HTTP `403`.

23. [x] **TODO-23 [P1 — F-48: Lazy `<HoverTooltip>` for Row Action/Icon Cells & `ui/tooltip.tsx` Audit Self-Exemption]:**
    - Add a lazy `<HoverTooltip>` primitive alongside `OverflowTooltipSpan` in [overflow-tooltip.tsx](../../../apps/databi-client/src/components/ui/overflow-tooltip.tsx) that renders a plain trigger child when idle (`0` Radix `TooltipPrimitive.Root` / `Portal` fibers) and mounts the tooltip portal strictly on `onPointerEnter` / `onFocus`. Wire into `DataTable` row detail `Eye`, `ActivityResultIndicator`, `ActivityResourceLabel` `ContextIcon`s, and `usuarios/page.tsx` `Detalles` / `Acciones` cells (cutting `50–250` Radix `<Tooltip>` trees per table to `0` when idle), and exempt `ui/tooltip.tsx` internal `<TooltipPrimitive.Provider>` in `audit-ui-invariants.mjs`.

24. [x] **TODO-24 [P1 — F-49: Consolidate `DataTable` `ResizeObserver`s, Decouple `skeletonRows` & Internalize `columnLayoutCache`]:**
    - Merge `useDynamicPageSize` and `DataTable`'s width `ResizeObserver` into **one** `requestAnimationFrame`-coalesced `ResizeObserver` on `tableContainer`; pass `effectiveSkeletonRows = showSkeletonRows ? skeletonRows : 0` into `tableBody` deps so vertical resizes never recompute 50 rendered rows; hold `columnLayoutCache` in an internal ref inside `DataTable` to eliminate the post-mount `DataViewer` double-render; and clean up the duplicate primitive branch in `calculateColumnWidths` (`DataTable.tsx:653-657`).

25. [x] **TODO-25 [P1 — F-50: Close Post-Wave-5 Redux Hydration & Settings Waterfall Regressions]:**
    - Split [CompanySwitcher.tsx](../../../apps/databi-client/src/components/CompanySwitcher.tsx) so `getCompanies` never re-runs on `activeCompanyId` transitions; added `loadedTablesByKey: Record<string, number>` in [parameterSlice.ts](../../../apps/databi-client/src/store/parameterSlice.ts) (removing local `fetchedTableKeysRef` from `inicio/page.tsx` so returning to `/inicio` skips `GET /virtual-params`); used `selectCurrentCompanyId` in both `parametros/page.tsx` routes; extracted and re-exported `getAccountCapabilitiesCached` / `getCompanyRolesCached` / `getDelegableCompanyPermissionsCached` via [authorizationCachedQueries.ts](../../../apps/databi-client/src/api/authorizationCachedQueries.ts) and [authorizationService.ts](../../../apps/databi-client/src/api/authorizationService.ts); preserved preloaded `dataSources` across same-company `restoreSession` in [dataSourceSlice.ts](../../../apps/databi-client/src/store/dataSourceSlice.ts); guarded `roles-y-permisos` & `usuarios` capability fetches against `!currentUserId`, and memoized remaining inline props/filters.

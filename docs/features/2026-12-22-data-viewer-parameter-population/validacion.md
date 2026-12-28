# Validation: Data Viewer Parameter Population

> Record evidence for the canonical monorepo specification. No runtime implementation or production behavior is claimed until the checks below are executed.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

**BE/SharedTypes and FE modal (`Poblar columna específica`, `Todas las columnas` submenu, filter/page inheritance, `"Sin filtro"` default, `37px` row geometry, and lazy `activeEditRowKey` editing) implemented and automated-verified on 2026-12-27; live authenticated browser validation pending.** No production connection or production data has been used.

## Executed evidence

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| Canonical documentation tests | `node --test apps/databi-client/tests/featureDocs.test.cjs`; `node --test apps/databi-server/tests/featureDocs.test.cjs`; `node --test packages/sharedtypes/tests/featureDocs.test.cjs` on Windows | Passed; each package reported 2 tests passing and 0 failures. | Verifies document links and index structure only, not runtime behavior. |
| SharedTypes typecheck and tests | `pnpm --filter './packages/sharedtypes' exec tsup --clean`; `npm --prefix packages/sharedtypes test` | Passed (2026-12-27); `126.40 KB` bundle built and **60/60** tests passed, including additive `incompleteOnly` / `missingRequiredParameter` batch request & `missingRequiredParameterCounts` contracts. | Does not exercise authenticated API calls. |
| Server typecheck and required-parameter batch tests | `npx tsc --noEmit`; `node --import tsx --test --test-concurrency=1 tests/tableDataRequiredParameters.test.ts ...` | Passed (2026-12-27) with 0 TS errors; `tableDataRequiredParameters.test.ts` (**4/4** nested subtests in `95/95` batch) verified `applyToAll` scoped by `missingRequiredParameter` and `incompleteOnly`. | Audit runtime & cross-tab integration rely on unit fixtures. |
| Client typecheck, ESLint, UI audit & viewer/modal suites | `.\node_modules\.bin\tsc --noEmit --incremental false`; `..\..\node_modules\.bin\eslint src`; `audit-ui-invariants.mjs` (`0 errors, 0 warnings` on 9 UI files); `dataTable.test.cjs` (**47/47**); `ts-node` `tableViewerCache.test.ts` (`9/9`); `createCompanyUser.test.cjs` split chunks (**50/50** across 5 chunks); `rbacGovernanceGates.test.cjs` (`A3`/`VULN-06` PASS) | **PASS (2026-12-27)** — `0` TS/ESLint/UI-audit errors; verifies `Sin filtro`, `Todos los incompletos`, non-clickable numeric pending indicator, `updateCachedRows`, `countrySlice`/`geoSlice` `condition` dedup, and `DataTable` lazy editing / `37px` sizing. | `createCompanyUser.test.cjs` ran in 5 sequential chunks due to ~296 MB Windows sandbox heap ceiling; live Playwright browser trace pending. |
| Diff hygiene | `git --no-pager diff --check` | Passed. | Does not prove runtime behavior. |

## Acceptance matrix

| Requirement | FE evidence | BE evidence | SharedTypes evidence | Status |
| --- | --- | --- | --- | --- |
| `Más acciones` → `Poblar tabla` with submenu `Todas las columnas` (Excel) and `Columna específica` (modal); clean main grid | Implemented in `inicio/page.tsx` & `rbacGovernanceGates.test.cjs` (`A3`/`VULN-06` PASS) | Existing Excel and parameter update routes remain compatible | Existing contracts remain exported | **Implemented & automated-verified** (live browser pending) |
| Dedicated `Columna específica` modal conforming to [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) (`sm:max-w-4xl h-[90vh]`, isolated `DataViewerProvider`, `Escape`) | `ColumnPopulationModal.tsx` & `audit-ui-invariants.mjs` (`0` errors) + `createCompanyUser.test.cjs` chunks | N/A | N/A | **Implemented & automated-verified** |
| One active parameter as editable column inside modal (`<Select h-9>`) + pending required-parameter counts & Step 1 filter (`"Sin filtro"`, `"Todos los incompletos"`) | `createCompanyUser.test.cjs` Chunks 1 & 3 PASS (`Sin filtro`, `Todos los incompletos`, numeric `StatItem`) | `tableDataRequiredParameters.test.ts` (**4/4** PASS in `95/95` batch) | `tsup --clean` **60/60** PASS | **Implemented & automated-verified** (live browser pending) |
| Inline type-aware edits using approved DATABI/shadcn controls (`<ParameterFieldControl compact />`, 1-click `<Select>`, `37px` rows) | `DataTable.tsx` (`dataTable.test.cjs` **47/47** PASS) + `countrySlice`/`geoSlice` `condition` tests | Implemented validation, update, null handling, and no-row-creation update | Single-cell request/result and failure code contracts (**60/60**) | **Implemented & automated-verified** |
| Search (`SearchInput`), inherited filters/page, and standard pagination (`DataPagination`) inside modal | `ColumnPopulationModal.tsx` (`isolated: true`, `initialPage`), `dataTable.test.cjs` **47/47** | Existing bounded page API is reused | Existing page contract is reused | **Implemented & automated-verified** |
| Multi-row selection with DATABI `<Checkbox>` and bulk `Guardar` | `ColumnPopulationModal.tsx` & `DataTable.tsx` (`dataTable.test.cjs` **47/47** PASS) | `loggersFeature.test.ts` (`58` grouped bulk data changes PASS) + tenant transaction | Batch request/result & typed errors | **Implemented & automated-verified** |
| Authorization (`allOf(data_viewer:update, virtual_parameter:update)`), tenant isolation, and audit | `rbacGovernanceGates.test.cjs` (`A3`/`VULN-06` PASS) & `createCompanyUser.test.cjs` | `endpointGovernance.test.ts`, `authorization.test.ts`, `loggersFeature.test.ts` (**87/87** PASS) | Error/grant contracts | **Implemented & automated-verified** |
| Main viewer cache refresh without full-table skeleton flash (`updateCachedRows`) | `tableViewerCache.test.ts` (`updateCachedRows` PASS in **73/73** TS batch) | Existing routes invalidate server cache | Existing contracts remain exported | **Implemented & automated-verified** |

## Cross-layer validation and remaining gaps

- [x] Run the three package documentation tests and record their actual output.
- [x] Add SharedTypes request/result contracts for single-cell and batch updates, typed validation errors, conflicts, and per-record outcomes.
- [x] Client automated tests cover `Más acciones` → `Poblar tabla`, `ColumnPopulationModal` pending counts/filter inheritance, 1-click `<ParameterFieldControl>` + `WeakMap`/`open`-populated `CountryCategorySelect` & Redux `countrySlice`/`geoSlice` `condition` dedup, and `updateCachedRows` cache updates.
- [x] Server automated tests cover permission enforcement, `tableDataRequiredParameters` `applyToAll` scoping, and grouped `data_record.updated` audit safety (`loggersFeature.test.ts`).
- [ ] Run authenticated browser checks at desktop (`1280×800`) and mobile (`390×844`) widths using isolated local data; verify modal dimensions (`sm:max-w-4xl h-[90vh]`), `Escape` close, zero Radix warnings, empty/loading/invalid/conflict/partial-failure states, and keyboard accessibility.
- [ ] Confirm in authenticated browser that saving a combination of bulk value + per-row overrides from **`Poblar columna específica`** creates **one single grouped entry** in `Registros de actividad`, auto-checks a row when choosing a specific value, clears the draft override when unchecking, pins the editable column to the right at `37px` row height, and shows only `customerType`'s own categories (zero category-mismatch errors).
- [ ] Confirm in authenticated browser and automated BE/FE tests that **`Poblar columna específica`** inherits active `searchQuery`, `incompleteOnly`, and `missingRequiredParameter` from **Listados generales** on open (auto-selecting **`Parámetro a poblar`** when `missingRequiredParameter` is active and hitting `tableViewerSlice` cache without extra fetches), offers **`"Sin filtro"`** as the explicit non-filtering default in Step `(1)`, displays right-aligned pending counts (`SelectItem.trailing`) strictly on parameters with `count > 0` in **`Parámetro a poblar`** and Step `(1)` (plus `"Todos los incompletos"` with `incompleteRowCount`), and scopes `applyToAll: true` strictly to matching filtered records.
- [ ] Confirm in unit tests and Chrome performance profiling (`4x` CPU throttling) that selecting **`País`** (`country`, `249` countries) or **`Localización`** (`geolocation`) in **`Poblar columna específica`** triggers at most **1** `GET /backend/countries` request, keeps closed row `<SelectContent>` trees free of `50 × 249` offscreen `<SelectItem>` clones (`WeakMap` + `open`-populated menu opening on **1 click**), keeps every table row at an invariant **`37px`** height and bounded width throughout catalog loading (`0px` row ballooning, `0` `"No hay países disponibles."` mount flash), and maintains `INP <= 200 ms` with zero main-thread freeze.
- [ ] Cross-validate against [Modales y diálogos](../2026-12-01-Modales-y-dialogos/validacion.md) and [Visor y parámetros por empresa](../2026-11-29-Parametros-obligatorios-por-empresa/validacion.md) to confirm Excel submenu, read-only Data Viewer cleanliness, and zero full-table skeleton flashes remain intact.

## Known implementation gaps

- The current external-record model does not expose a generic row revision, so the API does not yet reject stale revisions. The shared error vocabulary is ready for that addition.
- Bulk updates use one tenant transaction and abort on failure; a per-record partial result path is not exercised until an adapter without transaction support is introduced.

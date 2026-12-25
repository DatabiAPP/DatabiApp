# Validation: Data Viewer Parameter Population

> Record evidence for the canonical monorepo specification. No runtime implementation or production behavior is claimed until the checks below are executed.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

**BE/SharedTypes implemented; FE modal refactor (`Columna específica` modal + `Todas las columnas` submenu + approved inline/checkbox controls) and authenticated browser validation remain pending.** No production connection or production data has been used.

## Executed evidence

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| Canonical documentation tests | `node --test apps/databi-client/tests/featureDocs.test.cjs`; `node --test apps/databi-server/tests/featureDocs.test.cjs`; `node --test packages/sharedtypes/tests/featureDocs.test.cjs` on Windows | Passed; each package reported 2 tests passing and 0 failures. | Verifies document links and index structure only, not runtime behavior. |
| SharedTypes typecheck and tests | `corepack pnpm --filter '@dyland.blue/databi-sharedtypes' typecheck`; `corepack pnpm --filter '@dyland.blue/databi-sharedtypes' test` | Passed; typecheck succeeded and 58 tests passed. | Does not exercise authenticated API calls. |
| Server typecheck and lint | `corepack pnpm --filter servidor typecheck`; `corepack pnpm --filter servidor lint` | Passed with no errors. | Runtime tenant/database and audit integration tests remain pending. |
| Client typecheck and lint | `corepack pnpm --filter databi-app typecheck`; `corepack pnpm --filter databi-app lint` | Typecheck passed; lint passed with 6 pre-existing warnings outside this feature. The modal parameter initialization, table resize updates, incremental table selector, parameter-toolbar visibility, and per-table parameter loading cache are guarded against redundant or stale state. | No authenticated browser session was available for this validation run. |
| Modal and viewer regression tests | `corepack pnpm --filter databi-app exec node --test tests/createCompanyUser.test.cjs` | 44 tests passed, including country/client-type and resolved-geolocation modal mount regressions. The previous unstable incremental selector warning no longer appeared. | Browser validation still requires an authenticated session. |
| Focused DataTable tests | `corepack pnpm --filter databi-app exec node --test tests/dataTable.test.cjs` | 41 passed and 2 failed in existing column sizing/render-count assertions; the hidden-population-controls and loading-state assertions passed. | The failing assertions were not changed or re-baselined as part of the update-loop fix. |
| Diff hygiene | `git --no-pager diff --check` | Passed. | Does not prove runtime behavior. |

## Acceptance matrix

| Requirement | FE evidence | BE evidence | SharedTypes evidence | Status |
| --- | --- | --- | --- | --- |
| `Más acciones` → `Poblar tabla` with submenu `Todas las columnas` (Excel) and `Columna específica` (modal); clean main grid | Pending migration out of main `DataViewer` into modal + `DropdownMenuSub` | Existing Excel and parameter update routes remain compatible | Existing contracts remain exported | Pending FE refactor and browser evidence |
| Dedicated `Columna específica` modal conforming to [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) (`sm:max-w-4xl h-[90vh]`, isolated `DataViewerProvider`, `Escape`) | Pending modal component implementation | N/A | N/A | Pending FE implementation and cross-spec validation |
| One active parameter as editable column inside modal (`<Select h-9>`) | Pending move into modal | Implemented parameter/table ownership checks | Implemented cell update request/result contracts | Pending FE refactor; browser evidence pending |
| Inline type-aware edits using approved DATABI/shadcn controls (zero raw HTML `<select>`/`<input type="date">`) | Bulk bar updated; `EditableParameterCell` migration to approved controls pending | Implemented validation, update, null handling, and no-row-creation update | Implemented single-cell request/result and failure code contracts | Pending FE editor alignment; stale-revision conflict and runtime tests pending |
| Search (`SearchInput`) and standard pagination (`DataPagination`) inside modal with keep-previous-data | Main viewer pagination restored; modal paginated view pending | Existing bounded page API is reused | Existing page contract is reused | Pending FE modal implementation and browser evidence |
| Multi-row selection with DATABI `<Checkbox>` and bulk `Aplicar valor` (`ConfirmModal`) | Bulk confirmation implemented; migration to modal + DATABI `<Checkbox>` pending | Implemented full prevalidation, tenant-scoped transaction, affected counts, and per-record audit changes | Implemented batch request/result and typed errors | Pending FE refactor; runtime batch test pending |
| Authorization, tenant isolation, and audit | Uses existing permission gate and surfaces API errors | Requires `virtual_parameter:update`, resolves persisted connection/parameter, and logs data changes | Error and outcome fields exclude credentials and tenant internals | Code complete; integration test pending |
| Main viewer cache refresh without full-table skeleton flash | Pending silent cache sync after modal edits | Existing routes invalidate server cache | Existing contracts remain exported | Pending FE verification |

## Cross-layer validation and remaining gaps

- [x] Run the three package documentation tests and record their actual output.
- [x] Add SharedTypes request/result contracts for single-cell and batch updates, typed validation errors, conflicts, and per-record outcomes.
- [ ] Add Client tests for `Más acciones` → `Poblar tabla` (`Todas las columnas` submenu + `Columna específica` modal), clean main grid without permanent bulk bar/checkboxes, approved type-aware inline/bulk editors, DATABI `<Checkbox>` selection, modal pagination/search, bulk confirmation, and silent main-cache sync.
- [ ] Add Server tests for permission enforcement, persisted selected-connection resolution, type/nullability validation, stale revisions, no-row-creation behavior, batch atomicity/compensation, and audit safety.
- [ ] Run authenticated browser checks at desktop (`1280×800`) and mobile (`390×844`) widths using isolated local data; verify modal dimensions (`sm:max-w-4xl h-[90vh]`), `Escape` close, zero Radix warnings, empty/loading/invalid/conflict/partial-failure states, and keyboard accessibility.
- [ ] Confirm in authenticated browser that saving a combination of bulk value + per-row overrides from **`Poblar columna específica`** creates **one single grouped entry** in `Registros de actividad`, auto-checks a row when choosing a specific value, clears the draft override when unchecking, pins the editable column to the right at `37px` row height, and shows only `customerType`'s own categories (zero category-mismatch errors).
- [ ] Cross-validate against [Modales y diálogos](../2026-12-01-Modales-y-dialogos/validacion.md) and [Visor y parámetros por empresa](../2026-11-29-Parametros-obligatorios-por-empresa/validacion.md) to confirm Excel submenu, read-only Data Viewer cleanliness, and zero full-table skeleton flashes remain intact.

## Known implementation gaps

- The current external-record model does not expose a generic row revision, so the API does not yet reject stale revisions. The shared error vocabulary is ready for that addition.
- Bulk updates use one tenant transaction and abort on failure; a per-record partial result path is not exercised until an adapter without transaction support is introduced.

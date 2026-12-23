# Validation: Data Viewer Parameter Population

> Record evidence for the canonical monorepo specification. No runtime implementation or production behavior is claimed until the checks below are executed.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

**Implemented in the application layers; authenticated browser validation remains pending.** No production connection or production data has been used.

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
| One active parameter as editable Data Viewer column | Implemented selector and dynamic editable column | Implemented parameter/table ownership checks | Implemented cell update request/result contracts | Code complete; browser evidence pending |
| Inline type-aware edits and immediate save | Implemented blur/Enter editor, loading state, and type controls | Implemented validation, update, null handling, and no-row-creation update | Implemented single-cell request/result and failure code contracts | Code complete; stale-revision conflict behavior and focused runtime tests pending |
| Search and continuous incremental scrolling | Implemented accumulated page loading on scroll while retaining filters | Existing bounded page API is reused | Existing page contract is reused; no new public cursor contract needed | Code complete; browser evidence pending |
| Multi-row selection and bulk Apply value | Implemented page selection, persistent selected keys, value editor, Databi confirmation, and busy state | Implemented full prevalidation, tenant-scoped transaction, affected counts, and per-record audit changes | Implemented batch request/result and typed errors | Code complete; runtime batch test and partial-outcome exercise pending |
| Authorization, tenant isolation, and audit | Uses existing permission gate and surfaces API errors | Requires `virtual_parameter:update`, resolves persisted connection/parameter, and logs data changes | Error and outcome fields exclude credentials and tenant internals | Code complete; integration test pending |
| Excel and existing read-only behavior remain compatible | Existing Excel controls remain in place | New routes are separate from existing modal update route | Existing contracts remain exported | Typechecks/lint passed; browser regression pending |

## Cross-layer validation and remaining gaps

- [x] Run the three package documentation tests and record their actual output.
- [x] Add SharedTypes request/result contracts for single-cell and batch updates, typed validation errors, conflicts, and per-record outcomes.
- [ ] Add Client tests for parameter selection, inline commit triggers, type editors, cell loading/errors, search, incremental scrolling, selection persistence, bulk confirmation, and progress.
- [ ] Add Server tests for permission enforcement, persisted selected-connection resolution, type/nullability validation, stale revisions, no-row-creation behavior, batch atomicity/compensation, and audit safety.
- [ ] Run authenticated Playwright checks at desktop and narrow mobile widths using isolated local data; verify empty, loading, invalid, conflict, partial/failure, and keyboard-accessible states.
- [ ] Confirm the existing Excel population and read-only Data Viewer flows remain unchanged in an authenticated browser.

## Known implementation gaps

- The current external-record model does not expose a generic row revision, so the API does not yet reject stale revisions. The shared error vocabulary is ready for that addition.
- Bulk updates use one tenant transaction and abort on failure; a per-record partial result path is not exercised until an adapter without transaction support is introduced.

# Validation: Report context, multi-value filters, and customer type labels

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and executed evidence

Local implementation checks in Windows PowerShell (2026-12-30):

- `corepack pnpm --filter './packages/sharedtypes' exec tsup --clean` and `node --test tests\reports.test.cjs` in SharedTypes: build and 28 tests passed, including legacy scalar round trips, repeated selections and distinct customer type aliases.
- `npm --prefix apps\databi-client run test:report-filters`: 43 tests passed. The viewer header follows the applied search rather than the pending input, stays visible with controls hidden and clears with reset. The category picker accepts simultaneous selections and exclusions; empty operators still need no value.
- `node --import tsx --test --test-concurrency=2 tests\reportExecutionPerformance.test.ts tests\reportComparison.test.ts` in the server: 22 tests passed. Tests cover invalid shapes and keys, cross-field matching, totals before pagination, tenant scope, and matching results in a paged query and generated CSV from the same authorized fixture.
- Client and server `typecheck` passed. Targeted ESLint reported no errors (two hook dependency warnings in the client). `npm --prefix apps\databi-client run audit:ui` reported zero errors and zero warnings on the changed UI files.
- Playwright opened the local app at `1280×800` and `390×844`; both protected routes redirected to login without a test session. Layout, authenticated report and viewer flows, and comparison with live DATABI reference views were not verified. No production data or credentials were used.

Source-field evidence is tracked separately in [QuickBooks Desktop customer Rep](../2026-12-29-quickbooks-desktop-customer-rep/validacion.md).

Reports disclosure follow-up: the focused client regression verified that the applied configuration starts collapsed, can be expanded and collapsed without changing the filtered rows, remains available with the editing controls hidden, and disappears after clearing the last applied filter. Client type-checking passed. ESLint reported no errors; the repository UI audit still flags existing ellipsis findings in the Spanish catalog. The local Reports route redirected to login, so authenticated visual verification remains pending.

Data Viewer follow-up: the focused client regression verified that the card does not duplicate the visible filter controls, displays the applied search and pending-parameter label after hiding the controls, and omits the summary when there are no applied filters. Client type-checking and targeted ESLint passed. Both browser sizes redirected to login; authenticated layout verification remains pending.

On 2026-12-28 in Windows PowerShell, `node --test tests\featureDocs.test.cjs` passed from each of the client, server and SharedTypes workspaces (2 tests each). A local link check also verified all relative links in both new specification sets and exactly one index link per document. These checks validate documentation only.

## Planned acceptance matrix

| Check | FE evidence | BE and SharedTypes evidence | Status |
| --- | --- | --- | --- |
| Applied context | Browser tests for multiple values, grouping order, Top N, hidden controls, draft vs. applied, failed query and reset | Compare summary values with the executed configuration; assert no raw IDs | Partial: Reports search, hide and reset automated; Data Viewer and authenticated scenarios pending |
| Multi-value filtering | Report-by-report filter inventory and target tests; keyboard and touch selection, clear, reopen a legacy scalar configuration | Parameterized OR/AND, empty, duplicate, invalid and unauthorized cases; parity of results, totals, export and snapshots; measure against report execution budgets | Partial: matching, validation, compatibility and CSV tested; snapshot generation and report-by-report performance pending |
| Customer parameter label | Only one exact “Tipo de Cliente” label; distinct values remain identifiable | Preserve native `CustomerTypeName`, virtual `clientType` and saved filter/configuration mappings | Partial: alias contract tested; authenticated display with distinct source values pending |
| DATABI visual gate | Compare at `1280×800` and `390×844` to the existing viewer, Reports and “Configuración avanzada”: labeled `h-9` filters, frame-1 controls, atomic reveal, usable narrow summary, no new main-page dividers | Verify existing Logger reporting is unchanged except for rendering authorized filter arrays | Blocked by local authentication |

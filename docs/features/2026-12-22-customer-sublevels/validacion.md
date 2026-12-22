# Validation: Customer Sublevels

> Documentation evidence does not establish that the feature works.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

Local automated and representative browser checks are recorded below. No production data was used. Browser requests used synthetic fixtures; isolated MongoDB integration tests exercised the backend separately.

## Executed evidence

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| Source and report contract inspection | Read the QuickBooks Desktop `Customer` catalog and customer-list and sales strategies in the local repository. | Confirmed source field definitions and the existing report integration points. | Does not establish which records populate parent references or which sales inputs include descendants. |
| Scope revision inspection | Read the Data Viewer requirements and inspected existing report strategies with customer-facing fields in the local repository. | Identified the Data Viewer and customer-aware reports beyond `customer-list` as affected surfaces. | Not a complete report inventory or runtime verification. |
| Documentation suites | Windows, Node.js 24.16.0: `node --test apps/databi-client/tests/featureDocs.test.cjs apps/databi-server/tests/featureDocs.test.cjs packages/sharedtypes/tests/featureDocs.test.cjs` | 6 passed on 2026-12-22. | Checks canonical file structure and index links, not application behavior. |
| Isolated backend suites | From `apps/databi-server`: `node --test-reporter=dot --import tsx --test tests/reportRegistry.test.ts tests/reportComparison.test.ts tests/tableDataRequiredParameters.test.ts tests/reportCustomerIdentity.integration.test.ts tests/reportCustomerConsolidation.integration.test.ts tests/customersWithoutSalesConsolidation.integration.test.ts tests/exportFormat.test.ts` | 91 passed on Windows. The family nets 150 across invoices, a sales receipt, and a credit memo in both sales modes. | MongoDB fixtures, not a live QuickBooks source. |
| Client component and report suites | From `apps/databi-client`: `node --test tests/dataTable.test.cjs tests/reportAdvancedFiltersModal.test.cjs` | 82 passed on Windows. | Component integration without a browser. |
| Application builds | Client: `node ./node_modules/next/dist/bin/next build --turbopack`; server: `node ./node_modules/tsup/dist/cli-default.js`, `node ./node_modules/typescript/bin/tsc --noEmit false`, `node scripts/rewrite-extensions.js`. | Both passed. Targeted ESLint on changed modules and server `tsc --noEmit` passed. | Client build reported unused-variable warnings in unrelated files. No package was published. |
| Browser fixture | `playwright-cli` against the local production build with mocked backend requests, `/inicio` at 1280 × 800 and `/reportes/clientes` at 390 × 844. | Verified the hierarchy column and all three levels on both surfaces. Searching for the grandchild in `/inicio` left one row and retained level 2. | The fixture report deep-link logged a React hydration error before recovering. The mobile empty-search check was inconclusive; no authenticated live-source browser flow was run. |

## Optional hierarchy view evidence

| Check | Command/environment | Result |
| --- | --- | --- |
| Family pagination and report regressions | Same seven isolated backend suites listed above, with `MONGOMS_RUNTIME_DOWNLOAD=false`. | 92 passed, including three customer rows on one family page with a limit of one, the next family on a separate page, and the complete authorized path for a filtered grandchild. |
| Maximum depth and branch amounts | `node --test tests/dataTable.test.cjs tests/reportAdvancedFiltersModal.test.cjs` from `apps/databi-client`. | 84 passed. The new cases exercise depth 0, depth 2 with shorter branches, and depth 3; verify same-currency rollups without cross-source or cross-currency merging; and ensure ancestor metadata does not change search eligibility. |
| Builds and lint | SharedTypes `tsup --clean` and `typecheck`; app `typecheck`, targeted ESLint, and production builds using the local `next build --turbopack`, `tsup`, `tsc --noEmit false`, and extension rewrite tools. | Passed. The client build reports existing warnings in the login form and page configuration. No package was published. |
| Browser fixture | Local production build with synthetic paths through level 3, `/inicio` at 1280 × 800 and `/reportes/clientes` at 390 × 844. | Default flat mode and expansion through level 2 were exercised on both surfaces. Level 0 and short level-1 branches were kept; level 3 was not shown at maximum 2. The viewer fixture initially omitted a virtual-parameter response; the mobile customer report had no console errors. |
| Filtered viewer and mobile Sales | Same isolated build with Playwright, synthetic backend responses, and the same viewports. | Filtering the viewer to a grandchild preserved its non-editable ancestor headings and an unmatched search returned the empty state. In mobile Sales, expanding through level 2 kept the branch total at CRC 160 and the report total at CRC 170; switching to consolidated customers disabled the tree. These final flows had no console errors. |

### Actions menu and automatic expansion follow-up

- The client tests cover selecting levels 0 through 3 in the actions menu, immediate expansion, manual collapse, resetting that collapse when changing levels, and switching back to the flat table. The focused Sales rollup case still passed.
- `MONGOMS_RUNTIME_DOWNLOAD=false` with `node --import tsx --test tests/tableDataRequiredParameters.test.ts` from `apps/databi-server`: four passed on retry after the first MongoDB startup timed out. The new fixture verifies standalone customers retain their flat order but follow expandable branches in hierarchy mode.
- Client and server type-checks, server targeted lint, and the Next.js production build passed. Playwright on the local build verified the desktop Data Viewer and mobile customer report: choosing level 1 under «Más acciones» exposed children immediately without showing grandchildren. Manual collapse and re-expansion worked in the report. No console errors were observed in the final browser flow; the fixtures did not use a live customer source.

### Depth selection dialog follow-up

- The focused client cases passed: the dialog offers exactly levels 0 through the fixture maximum of 3, Cancel leaves the previous view unchanged, and Apply expands to the chosen level. The Sales rollup case remained green.
- All four isolated backend tests passed. The flat Data Viewer page containing only a standalone customer still reported the source's verified maximum of 2.
- The production client build and all six documentation tests passed. Local Playwright verified that the desktop viewer modal offered and applied level 3, while the mobile report modal offered only levels 0 and 1 for its shallower result. Cancel preserved the flat report and the browser console reported no errors. No live source was queried.

### Manual expansion follow-up

- The focused client cases passed: branches start collapsed, depth 1 permits opening only the principal, and depths 2 and 3 allow manual expansion one level at a time. Sales branch totals are unchanged when opened or collapsed.
- The production client build passed. Local Playwright on the desktop Data Viewer and mobile customer report verified that at maximum 2, opening the principal shows the child, opening the child shows the grandchild, and level 3 stays hidden. No browser console errors were reported. No live source was queried.

## Acceptance matrix

| Requirement | FE evidence to collect | BE evidence to collect | SharedTypes evidence to collect | Status |
| --- | --- | --- | --- | --- |
| H1: identity and depth | Three visible levels confirmed in both representative browser surfaces. | Integration and utility tests cover a valid chain, missing links, duplicate parent IDs, inconsistent depths, and cycles. | Existing dynamic row and definition types; no package changes. | Live-source and dedicated new tenant-isolation checks pending |
| H2: ordering, filters, and grain | Browser search preserves depth with the parent absent; viewer and report component regressions passed. | Viewer pagination and filtered result membership tested; customer report and grouping regressions passed. | Optional display field in existing response shapes. | Representative local pass; full report-by-report browser acceptance pending |
| S1: individual documents | Existing client sales total and server export regressions passed. | Parent, child, and grandchild contribute 100, 30, and 20, including receipt and credit signs. | Existing amount and currency shapes unchanged. | Local pass |
| S1–S2: inclusive or ambiguous aggregate inputs | Future presentation would show an unavailable total rather than zero. | No aggregate input is accepted by the confirmed document-based report. | No new aggregate contract. | Outside current scope |

## Cross-layer validation and remaining gaps

- [ ] QuickBooks integration: inspect representative synchronized `Customer` records and benchmark paging a large catalog. See [Customer contract validation](../2026-11-28-Clientes-y-articulos/validacion.md).
- [ ] Data Viewer: run the affected [table and pagination regressions](../2026-11-29-Parametros-obligatorios-por-empresa/validacion.md) and verify that hierarchy presentation is scoped to the `Customer` table.
- [ ] Sales and exports: run the existing [report](../2026-11-28-Reportes/validacion.md), [currency](../2026-11-28-Consolidacion-monetaria/validacion.md), and [export](../2026-11-28-Plantillas-y-archivos/validacion.md) regressions affected by the change, including the independent `consolidatedCustomer` grouping.
- [ ] Authorization and compatibility: verify existing permissions, source and tenant isolation, and both consumers against any public contract changes. See [Access and companies validation](../2026-11-28-Acceso-y-empresas/validacion.md).
- [ ] Optional hierarchy: complete browser coverage for grouping, pivot, comparison, and error states. The representative browser fixtures do not cover live data or unusually large families.

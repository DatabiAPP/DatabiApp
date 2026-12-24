# Validación: Tipos de reportes

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validation: Report types in the interface

### Evidence and acceptance criteria

#### Injerencia pendiente: configuración avanzada

- [ ] Contrastar presentación de todos los tipos afectados, agrupación por cliente, filtros y moneda sin alterar los criterios existentes; ejecutar también la [matriz transversal](../2026-12-17-Configuracion-avanzada-empresa/validacion.md). No ejecutado.
- [ ] **Cross-spec validation (Currency consolidation — Stage 1):** verify the Totals consolidated row and labels use the company's configured `baseCurrency` (not hardcoded CRC) and preserve unavailable/`unsupported` states without client FX math; see [Currency consolidation validation](../2026-11-28-Consolidacion-monetaria/validacion.md).

#### Sales consolidated total regression, 2026-12-07

- [x] The [viewer interaction test](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs) opens the real Totals submenu and selects Consolidado (CRC). It verifies the calculated row, the unchanged native detail rows, no extra report request, and removal of the summary when unchecked. No client-side exchange-rate calculation was added.
- [x] On Windows with jsdom and mocked services, `node --test --test-name-pattern='sales totals menu displays|report viewer automatically|shared selects disable|shared filters disable' tests\reportAdvancedFiltersModal.test.cjs` passed 4/4; `npx tsc --noEmit --pretty false` passed. ESLint found no errors; the pre-existing unused `getGroupColumnKey` warning remains.
- [x] The [Server integration test](validacion.md#sales-consolidated-total-regression-2026-12-07) verifies the metadata produced from actual MongoDB aggregation in both customer criteria.
- [ ] Real-source browser verification remains pending: `/reportes/clientes` in the shared authenticated browser showed no eligible sources in the active company. The UI test uses synthetic amounts, not production data.

- **Sections:** the Reports home shows Clientes, Artículos, and Compras enabled. Each lists only its reports; Compras shows an empty state while it has none.
- **Controls:** a Listing shows no period, pivot, totals, or Top N. Sales shows period, comparison years, filters, grouping, totals, and Top N, but no pivot. Switching from Sales to a Listing clears the period and Top N.
- **Visible columns:** in Customer list, hide a parameter column, reload, and confirm that it stays hidden. Another user's preference is unaffected. Sales offers no parameter columns.
- **Sales customer criterion:** the viewer sends either customer-and-currency or consolidated-customer mode and includes it in saved/restored template filters. `npm run lint -- src\components\reports\ReportViewer.tsx src\i18n\es.ts` and `npx tsc --noEmit` passed; the matching Server integration test covers both calculation modes.
- [x] **Composite tooltip:** the [focused catalog-consumer test](../../../apps/databi-client/tests/reportActiveTable.test.ts) passed 1/1 on Windows with Node 22.20.0: `node --test-name-pattern='localiza los subtotales de cada tabla en la ayuda del Composite de ventas' -e "require('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'node',jsx:'react-jsx'}});require('tsconfig-paths').register({baseUrl:process.cwd(),paths:{'@/*':['src/*']}});require('./tests/reportActiveTable.test.ts')"` verifies compact localized subtotal labels for invoices, receipts and credit memos and that the description survives column construction. The existing [DataTable header](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx) renders the info icon for described columns. `npx tsc --noEmit` passed.
- [ ] **Authenticated browser:** selector interaction and template save/load were not exercised in a browser during this change.
- **Pareto Top N:** remains outside this Sales-report change; its percentage validation is not claimed as implemented here.
- [x] **Responsibility review:** the requirements link server type rules, the generic viewer and template/export behavior without redefining the report catalog in the client.

## Backend (BE) — Validation: Report types

### Evidence and acceptance criteria

#### Injerencia pendiente: configuración avanzada

- [ ] Verificar agrupación por cliente, población y significado monetario de cada tipo, incluidos criterios vigentes que hoy exigen CRC. Resolver incompatibilidades sin eliminar criterios; ejecutar esta validación y la [matriz transversal](../2026-12-17-Configuracion-avanzada-empresa/validacion.md). No ejecutado.
- [ ] **Cross-spec validation (Currency consolidation — Stage 1):** verify Billing and Sales convert to `baseCurrency` when `sourceHomeCurrency === baseCurrency` regardless of `consolidatedCustomer`, and return `null` (`unsupported`) on mismatch; see [Currency consolidation validation](../2026-11-28-Consolidacion-monetaria/validacion.md).

#### Sales consolidated total regression, 2026-12-07

- [x] Reproduced before the fix: the Sales MongoDB test returned native rows with `_homeCurrency` undefined, so the independent CRC summary could not be built.
- [x] After the fix, the [integration test](../../../apps/databi-server/tests/indicatorQueryService.test.ts) preserves native CRC/USD detail amounts and verifies document-valued metadata, a complete CRC total, and a recoverable partial total when a USD document lacks its exchange rate. Consolidated-customer grouping and unavailable native values remain unchanged.
- [x] On Windows, `node --import tsx --test --test-name-pattern='Ventas por cliente|ventas' tests\indicatorQueryService.test.ts tests\reportRegistry.test.ts` passed 5/5 selected tests with local MongoDB; `npm run typecheck` passed.
- [ ] A fresh Sales response from the real authenticated source remains unverified: the shared browser's active company had no available sources.

- **Catalog:** every published report has one type and one section. Each classified report's allowed controls match the requirements matrix. Requests with a disallowed control, such as a pivot or period in a Listing, return a validation error.
- **Visible columns:** the Customer and Items listings expose every non-configuration field and reportable parameter of their table. Sales exposes only its standard columns.
- **No sales:** a customer with an inactive `activeAnalysis` value, or an item with zero inventory, is excluded. A sale on the last day of the period excludes the row. Last-activity columns may show dates before the period.
- [x] **Billing:** `npm run test:indicators` passed 6/6 on Windows with local MongoDB. The [focused test](../../../apps/databi-server/tests/indicatorQueryService.test.ts) verifies CRC conversion, invoice plus receipt minus credit memo, payments independent from invoice dates, payment-only rows, empty rates at zero or unavailable billing, and grouping by consolidated customer. `node --import tsx --test tests\reportRegistry.test.ts` passed 24/24 for report availability and allowed controls.
- [x] **Sales calculation and catalog:** `node --import tsx --test tests\indicatorQueryService.test.ts tests\reportRegistry.test.ts` passed 31/31 on Windows with local MongoDB; `npm run typecheck` passed. Coverage includes pre-tax amounts, recoverable missing amount components, credit memos and the compact tooltip.
- [x] **QuickBooks semantics:** official documentation says transaction totals include allowances and taxes, and discounts reduce the amount due ([SalesReceipt SDK](https://static.developer.intuit.com/sdkdocs/qbv3doc/ippdotnetdevkitv3/html/e8c2a0c6-db71-bae2-037b-7c22765cf169.htm), [discount guidance](https://quickbooks.intuit.com/learn-support/en-us/help-article/accounting-bookkeeping/using-discount-item-invoice/L3qcpBFDR_US_en_US)).
- [ ] **Connector mapping:** representative imported transactions have not been checked, so source-field mapping is not claimed as verified.
- **Top N:** best and worst N return the expected rows; Pareto at 80% returns the minimum set of rows reaching 80% of the total. Ties at the cutoff are included.
- **Regression:** unclassified reports keep their current behavior. Existing templates open without errors.
- [ ] **Authenticated browser:** not executed; the customer-mode selector and templates, configured payment table, and real source rows remain to be checked with an authenticated session.
- [x] **Catalog prerequisite:** the billing-and-payments report is omitted from a source with only Invoice and included when a supported payment table is present; [reportRegistry.test.ts](../../../apps/databi-server/tests/reportRegistry.test.ts) passed 24/24.
- [x] **Global typecheck:** `npm run typecheck` passed in Server after the Composite refactor.
- [x] **Responsibility review:** the requirements now separate catalog/type meaning from API execution, conversion and export; the referenced cross-repository documents and source paths resolve.

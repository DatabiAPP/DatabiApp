# Validation: Report types

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

### Injerencia pendiente: configuración avanzada

- [ ] Verificar agrupación por cliente, población y significado monetario de cada tipo, incluidos criterios vigentes que hoy exigen CRC. Resolver incompatibilidades sin eliminar criterios; ejecutar esta validación y la [matriz transversal](../2026-12-17-Configuracion-avanzada-empresa/validacion.md). No ejecutado.

### Sales consolidated total regression, 2026-12-07

- [x] Reproduced before the fix: the Sales MongoDB test returned native rows with `_homeCurrency` undefined, so the independent CRC summary could not be built.
- [x] After the fix, the [integration test](../../tests/indicatorQueryService.test.ts) preserves native CRC/USD detail amounts and verifies document-valued metadata, a complete CRC total, and a recoverable partial total when a USD document lacks its exchange rate. Consolidated-customer grouping and unavailable native values remain unchanged.
- [x] On Windows, `node --import tsx --test --test-name-pattern='Ventas por cliente|ventas' tests\indicatorQueryService.test.ts tests\reportRegistry.test.ts` passed 5/5 selected tests with local MongoDB; `npm run typecheck` passed.
- [ ] A fresh Sales response from the real authenticated source remains unverified: the shared browser's active company had no available sources.

- **Catalog:** every published report has one type and one section. Each classified report's allowed controls match the requirements matrix. Requests with a disallowed control, such as a pivot or period in a Listing, return a validation error.
- **Visible columns:** the Customer and Items listings expose every non-configuration field and reportable parameter of their table. Sales exposes only its standard columns.
- **No sales:** a customer with an inactive `activeAnalysis` value, or an item with zero inventory, is excluded. A sale on the last day of the period excludes the row. Last-activity columns may show dates before the period.
- [x] **Billing:** `npm run test:indicators` passed 6/6 on Windows with local MongoDB. The [focused test](../../tests/indicatorQueryService.test.ts) verifies CRC conversion, invoice plus receipt minus credit memo, payments independent from invoice dates, payment-only rows, empty rates at zero or unavailable billing, and grouping by consolidated customer. `node --import tsx --test tests\reportRegistry.test.ts` passed 24/24 for report availability and allowed controls.
- [x] **Sales calculation and catalog:** `node --import tsx --test tests\indicatorQueryService.test.ts tests\reportRegistry.test.ts` passed 31/31 on Windows with local MongoDB; `npm run typecheck` passed. Coverage includes pre-tax amounts, recoverable missing amount components, credit memos and the compact tooltip.
- [x] **QuickBooks semantics:** official documentation says transaction totals include allowances and taxes, and discounts reduce the amount due ([SalesReceipt SDK](https://static.developer.intuit.com/sdkdocs/qbv3doc/ippdotnetdevkitv3/html/e8c2a0c6-db71-bae2-037b-7c22765cf169.htm), [discount guidance](https://quickbooks.intuit.com/learn-support/en-us/help-article/accounting-bookkeeping/using-discount-item-invoice/L3qcpBFDR_US_en_US)).
- [ ] **Connector mapping:** representative imported transactions have not been checked, so source-field mapping is not claimed as verified.
- **Top N:** best and worst N return the expected rows; Pareto at 80% returns the minimum set of rows reaching 80% of the total. Ties at the cutoff are included.
- **Regression:** unclassified reports keep their current behavior. Existing templates open without errors.
- [ ] **Authenticated browser:** not executed; the customer-mode selector and templates, configured payment table, and real source rows remain to be checked with an authenticated session.
- [x] **Catalog prerequisite:** the billing-and-payments report is omitted from a source with only Invoice and included when a supported payment table is present; [reportRegistry.test.ts](../../tests/reportRegistry.test.ts) passed 24/24.
- [x] **Global typecheck:** `npm run typecheck` passed in Server after the Composite refactor.
- [x] **Responsibility review:** the requirements now separate catalog/type meaning from API execution, conversion and export; the referenced cross-repository documents and source paths resolve.

# Validation: Report types

[Plan](plan.md) · [Requirements](requerimientos.md) · [Constitution](../../constitución.md)

## Evidence and acceptance criteria

- **Catalog:** every published report has one type and one section. Each classified report's allowed controls match the requirements matrix. Requests with a disallowed control, such as a pivot or period in a Listing, return a validation error.
- **Visible columns:** the Customer and Items listings expose every non-configuration field and reportable parameter of their table. Sales exposes only its standard columns.
- **No sales:** a customer with an inactive `activeAnalysis` value, or an item with zero inventory, is excluded. A sale on the last day of the period excludes the row. Last-activity columns may show dates before the period.
- [x] **Billing:** `npm run test:indicators` passed 6/6 on Windows with local MongoDB. The [focused test](../../tests/indicatorQueryService.test.ts) verifies CRC conversion, invoice plus receipt minus credit memo, payments independent from invoice dates, payment-only rows, empty rates at zero or unavailable billing, and grouping by consolidated customer. `node --import tsx --test tests\reportRegistry.test.ts` passed 24/24 for report availability and allowed controls.
- **Sales:** taxes are excluded and discounts deducted. Consolidated customer mode produces one CRC row per consolidated customer; Customer (Currency) mode produces one row per customer and original currency.
- **Top N:** best and worst N return the expected rows; Pareto at 80% returns the minimum set of rows reaching 80% of the total. Ties at the cutoff are included.
- **Regression:** unclassified reports keep their current behavior. Existing templates open without errors.
- [ ] **Authenticated browser:** not executed for this change; the configured payment table and real source rows remain to be inspected with an authenticated session.
- [x] **Catalog prerequisite:** the billing-and-payments report is omitted from a source with only Invoice and included when a supported payment table is present; [reportRegistry.test.ts](../../tests/reportRegistry.test.ts) passed 24/24.
- [x] **Global typecheck:** `npm run typecheck` passed in Server after the Composite refactor.
- [x] **Responsibility review:** the requirements now separate catalog/type meaning from API execution, conversion and export; the referenced cross-repository documents and source paths resolve.

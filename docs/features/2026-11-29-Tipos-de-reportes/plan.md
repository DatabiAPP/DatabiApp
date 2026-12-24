# Plan: Tipos de reportes

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Report types in the interface

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../../apps/databi-client/constitución.md)

### Implementation and rollout

1. Rename and enable the sections in the [report sections schema](../../../apps/databi-client/src/config/reportsSchema.ts) and the [locale](../../../apps/databi-client/src/i18n/es.ts). Add Items and Purchases pages that reuse the [report viewer](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) filtered by catalog section.
2. In the report viewer, derive available controls from the catalog's allowed controls rather than report keys such as `customer-list`.
3. Reuse the existing [view-preference service](../../../apps/databi-client/src/api/viewPreferenceService.ts) with `viewType: 'report'` for visible-column preferences.
4. [x] Add the Sales customer criterion to the request and persist/restore it through the existing template filter state; localize the Composite help shown by the report-column info icon.
5. Release after the matching SharedTypes contract and Server catalog are available.
6. [x] Keep this package limited to translating the server-published type into sections and controls; do not duplicate formulas or independent catalog rules.
7. [x] Verify the existing Totals menu renders and hides the Sales Consolidated row independently of native customer rows, using the [viewer interaction test](../../../apps/databi-client/tests/reportAdvancedFiltersModal.test.cjs) and the Server metadata fix.

## Backend (BE) — Plan: Report types

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../../apps/databi-server/constitución.md)

### Implementation and rollout

1. In SharedTypes, add the report type, section, and allowed controls to `ReportDefinition` in the [report contract](../../../packages/sharedtypes/src/reports.ts). Add the Sales customer criterion and the Pareto Top N mode to the request contract.
2. Declare type, section, and controls in each strategy registered by the [QuickBooks Desktop provider](../../../apps/databi-server/reports/origins/quickbooksDesktop/reportProvider.ts). Validate requests against the declared controls in the [report registry](../../../apps/databi-server/reports/reportRegistry.ts) and return a localized error through `getServerTexts()`.
3. Extend `enrichReportCatalog` to publish all non-configuration fields and reportable parameters of the main table as visible-column options for Listing and No sales. Sales publishes standard columns only.
4. Update the strategies:
   - [Customer list](../../../apps/databi-server/reports/strategies/customerListReportStrategy.ts) and [item list](../../../apps/databi-server/reports/strategies/itemListReportStrategy.ts) use the new default columns; map them to `Customer` and `Items` fields such as `Id`, `Name`, `FullName`, `IsActive`, `Phone`, `Email`, `CurrencyName`, `SalesDesc`, `SalesPrice`, and `QuantityOnHand`.
   - [Customers without sales](../../../apps/databi-server/reports/strategies/customersWithoutSalesReportStrategy.ts) and [items without sales](../../../apps/databi-server/reports/strategies/itemsWithoutSalesReportStrategy.ts) add last-activity columns, the `activeAnalysis` criterion, and the positive-inventory criterion for items. Item purchases use `Bill` and `BillLineItem`.
   - [x] [Billing and payments](../../../apps/databi-server/reports/strategies/billingPaymentsByCustomerReportStrategy.ts) queries Invoice, configured SalesReceipt and CreditMemo tables, and the configured payment table independently by period; converts document amounts to CRC, subtracts credit memos, groups by consolidated customer, keeps payment-only rows, and leaves the rate empty when billing is zero or unavailable.
   - [x] [Sales](../../../apps/databi-server/reports/strategies/salesReportStrategy.ts) calculates pre-tax sales from invoices and receipts, subtracts credit memos, supports native-currency and CRC-consolidated modes, and publishes a compact subtotal tooltip.
5. Implement Top N and Pareto ranking in a shared Server utility so all allowed reports use the same cutoff and tie rule.
6. Change Transaction and Purchases reports only after stakeholders define them. Saved templates that reference a removed control should open with that control cleared and a visible notice, not fail silently.
7. [x] Keep report meaning, catalog declarations and business formulas in this package; leave transport in API/report rules, conversion in base-currency consolidation and file lifecycle in templates.
8. [x] Preserve per-document CRC metadata in both customer modes of [Sales](../../../apps/databi-server/reports/strategies/salesReportStrategy.ts), so the viewer's Consolidated total works without converting native customer rows; cover complete and partial totals in the [MongoDB integration test](../../../apps/databi-server/tests/indicatorQueryService.test.ts).
9. [ ] Align Billing and Sales `baseCurrency` metadata, labels, and `consolidatedCustomer: true/false` conversion rules with Stage 1 of [base-currency consolidation](../2026-11-28-Consolidacion-monetaria/plan.md).

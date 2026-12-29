# Plan: Public pricing and column layout

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

Implemented with targeted validation; see [remaining validation](validacion.md#remaining-validation). This feature covers QuickBooks Desktop public pricing and column layout in the Data Viewer and Reports. The [report context and customer data specification](../2026-12-28-report-context-and-customer-data/requerimientos.md) owns filtering and customer-field changes.

## Implementation steps

1. [x] **SharedTypes and BE:** Update the built-in `publicPrice` rule, recognize the exact legacy expression at evaluation time, and keep other stored expressions intact. Verify the default, legacy and customized cases plus viewer/report parity in MongoDB.
2. [ ] **FE:** Reuse existing percentage formatting and input components for `VATRate` and `clientMargin`; verify existing edit/import round trips.
3. [ ] **FE, BE and SharedTypes:** Inventory all tabular report result modes, including grouping, pivot, comparison and customer hierarchy. Extend the shared column picker and existing user preference path; prove isolation, stable key reconciliation, cancel and restore behavior.
4. [ ] **FE:** Add the existing visibility control where it is missing in supported report tables. Validate column order independently of visibility and row sorting. Exercise both browser viewports and the targeted cross-layer regressions.

## Risks and decisions to verify

- `VATRate`, not a separate ICA field, is the confirmed rate. Storage and the existing spreadsheet import contract remain numeric percentage points; no unit conversion or migration was added.
- The existing rule model has no seed provenance marker. The approved compatibility behavior recognizes the exact prior expression, without rewriting persisted rules or overwriting expressions that differ from it.
- This change does not make personal column order part of existing saved templates, exports or print layouts. Those retain their current contracts.

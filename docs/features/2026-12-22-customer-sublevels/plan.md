# Plan: Customer Sublevels

> Canonical monorepo specification for FE, BE, and SharedTypes.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

Implemented locally for the QuickBooks Desktop Data Viewer and existing reports with identifiable customers. The current sales report continues to use individual documents; local fixture validation verifies that the hierarchy does not duplicate their amounts. Live-source validation is pending. This release does not introduce new customer-family queries for sales, collections, or returns.

## Decisions and dependencies

- Use the QuickBooks parent reference to resolve the immediate parent when the reference is verifiable. If it cannot be verified, leave the relationship unresolved rather than guessing.
- The confirmed sales input for this release is the existing `Invoice`, `SalesReceipt`, and `CreditMemo` documents. Customer-level inclusive aggregates are not an approved input. If such a source is introduced later, do not show a definitive total if overlapping coverage cannot be determined.
- The [QuickBooks customer contract](../2026-11-28-Clientes-y-articulos/requerimientos.md) owns source fields; the [Data Viewer](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) and [Reports](../2026-11-28-Reportes/requerimientos.md) own presentation and result behavior. `consolidatedCustomer` remains independent of the source hierarchy.
- Keep the flat table as the default. Open hierarchy settings in a dialog from «Más acciones» and show the deepest verified level available. Start with collapsed branches and allow manual expansion through the selected maximum. Show branches with eligible descendants before standalone customers. Page by family; only Sales rolls up descendant amounts.

## Implementation steps

1. [ ] **BE and SharedTypes:** Verify how `Id`, `ParentId`, and `Sublevel` are populated in synchronized `Customer` records. Demonstrate a valid chain and unresolved cases using representative fixtures, then document the minimal compatible fields needed by the Data Viewer and affected reports.
2. [ ] **BE and FE:** Inventory existing reports that display, filter, group, or calculate by customer. Resolve hierarchy consistently within the authorized source, expose it in the Data Viewer and customer-facing report results where the customer is identifiable, and verify that filters, pagination, report grain, and existing grouping continue to work.
3. [x] **BE:** Verify that the current document-grain sales inputs count each in-scope amount once with a three-level family fixture, in native and consolidated sales modes. Inclusive aggregate inputs and unknown aggregate overlap are outside the confirmed input scope.
4. [ ] **FE and SharedTypes:** Consume the server's total and availability state without recalculating it from overlapping rows. Verify that every existing surface exposing the affected total, including export where applicable, respects that state.
5. [ ] **FE, BE, and SharedTypes:** Run the [validation matrix](validacion.md) and the affected owner regressions. Record actual commands, environments, and results.
6. [x] **BE and SharedTypes:** Supply verified source-scoped paths and preserve family membership across pages in the Data Viewer. Return only eligible detail rows plus the authorized ancestor names needed to display the path.
7. [ ] **FE:** Verify expansion in the Data Viewer and customer-aware reports, including shorter branches, incompatible report options, and fixed Sales totals across depth changes.

## Open implementation questions

- Confirm availability of `ParentId` and `Sublevel` on representative synchronized records. The implementation uses the existing dynamic column and row contracts to expose `customerHierarchy`; it adds no storage migration or historical backfill.
- Measure Data Viewer hierarchy ordering on representative large customer catalogs. The server reads projected customer references and selects the requested page before fetching full rows.
- Measure unusually large families: the hierarchy view loads a whole family on one page, even when it contains more detail rows than the flat page size.

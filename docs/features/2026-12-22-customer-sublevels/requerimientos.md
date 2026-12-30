# Requirements: Customer Sublevels

> Canonical monorepo specification for FE, BE, and SharedTypes.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

Implemented locally; see [Validation](validacion.md) for completed and pending evidence. QuickBooks Desktop's [`Customer` catalog](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts#L394) defines `Id`, `ParentId`, `ParentName`, `FullName`, and `Sublevel`. Catalog fields alone do not prove that the relationship is populated for every synchronized customer.

The first release shows the hierarchy for the `Customer` table in the Data Viewer and applies it in existing reports that display, filter, group, or calculate by customer, not just `customer-list`. It also corrects totalization in the [sales strategy](../../../apps/databi-server/reports/strategies/salesReportStrategy.ts). New queries that retrieve sales, collections, or returns for an entire customer family remain future scope. Neither manual reparenting nor a new sales breakdown is requested.

The confirmed sales input for this release is the current set of individual `Invoice`, `SalesReceipt`, and `CreditMemo` records. The hierarchy adds display information without making a parent document cover its descendants. S1 and S2 retain the coverage rules for any future inclusive aggregate input, which this release does not ingest.

## Cross-layer responsibilities

| Concern | FE | BE | SharedTypes |
| --- | --- | --- | --- |
| Customer hierarchy | Show depth and relationship status in the Data Viewer and existing report rows that identify an individual customer; show family order where rows represent customers. | Resolve the same immediate parent and root from authorized source records for both surfaces and for customer-aware report logic. | Retain physical field names and types; define compatible hierarchy metadata only if needed by public responses. |
| Sales totals | Use the server's total or explicit unavailable state; do not sum visible hierarchy rows. | Determine coverage at the report grain; count each eligible amount once or report the total as unavailable. | Represent the unavailable state without equating it to zero or an empty result; reuse the current report contract where sufficient. |

## Approved behavior

**H1 — Hierarchy and identity.** `Sublevel = 0` identifies the root, called «cliente principal». `Sublevel = 1` is an immediate child of that root; level 2 is a child of a level-1 customer, and so on. Follow the verified QuickBooks reference (`Customer.ParentId` to `Customer.Id`) to identify each immediate parent within the same company and source. Depth is not an identifier: do not infer parentage from adjacency, names, `FullName`, `ParentName`, or `consolidatedCustomer`. Keep the record visible but its relationship unresolved if a necessary link cannot be verified, including a missing target, an ambiguous ID, a cycle, or inconsistent depth. Missing depth is not level zero.

**H2 — Data Viewer and customer-aware reports.** In the Data Viewer's `Customer` table and reports whose rows represent individual customers, display parents before visible descendants in hierarchy order. Show depth and relationship status wherever an existing report result identifies an individual customer, including sales detail where applicable. Keep the existing grain and ordering rules of transaction and aggregate results: an invoice is still an invoice, and an aggregate without an individual customer must not be assigned a parent or split into new rows. Report filters and calculations that use customers must respect the same source-scoped identity; selecting a customer does not automatically include descendants unless already supported by that report.

Preserve filters, pagination, and grouping. Do not fetch extra rows for display outside the authorized result, merge distinct groups, or reorder only the visible page and treat it as the hierarchy order of the full result. A verified parent outside the current view is not an unresolved relationship; in neither case may the visible child be presented as a root.

In the Data Viewer and reports, the customer hierarchy column uses a principal-customer icon, numbered level icons for verified descendants, and a distinct unresolved icon. Each hierarchy icon reveals its localized status label on hover or keyboard focus. The flat Data Viewer receives the verified depth without requesting the full family path. Sorting and exports keep the underlying text value.

**H3 — Optional hierarchy view.** The Data Viewer `Customer` table and customer-aware reports open a configuration dialog from «Más acciones» → «Vista jerárquica», with «Tabla sin jerarquía» as the default. The dialog states the deepest verified level and offers all depths from 0 to that level. In the Data Viewer, this limit is based on the authorized source, not the current page; in reports, it is based on the loaded result before local view filters. At 0, show principal customers without expandable descendants. When enabling the hierarchy or changing the maximum, start with branches collapsed. Users can expand a principal to see its immediate children, then expand those children to see their children, up to depth N, inclusive. Cancel leaves the view unchanged. Do not hide shorter branches. Show the indented names under «Cliente», and keep unresolved records visible outside verified families rather than labeling them as principals. By default, order branches with eligible descendants before standalone records, then paginate whole branches so a page does not split one.

Existing filters still determine eligible details. If a parent did not match but an eligible descendant did, retain the authorized ancestor's display name as a structural heading; do not add the parent's original row or amounts back into the result. Non-Sales reports and the Data Viewer preserve their original detail and do not roll up amounts. Report grouping, pivot, comparison, totals-only modes, and customer consolidation that removes individual identities cannot be used with the hierarchy view. Export and print remain flat.

In reports, sortable hierarchy columns cycle through ascending, descending, and no explicit sort. An explicit sort orders roots before pagination and siblings within each branch without separating parents from descendants. Clearing the sort restores the default branches-first order. Hierarchy sorting is independent of the flat table's sort.

**S1 — Count each amount once.** For the sales report total, use the same authorized source population, period, filters, metric, signs, and currency rules as the existing report. If the parent's amount is direct-only and a child's amount is separate, include both once. If a parent or another ancestor amount is proven to include a descendant amount in the same report scope, use that coverage once and do not add the covered descendant again. Apply the same rule at every depth. If only some descendant amounts are covered, add only the eligible amounts proven to be outside that coverage. Do not mix a wider aggregate into a narrower filtered total.

Example in one currency: P has 100 in own sales, C has 30 and grandchild G has 20. The family contributes 150 whether the inputs are three direct amounts or P's verified inclusive 150 plus C and G detail. If P's 130 covers P and C only, add G's separate 20. If it is unknown whether P's amount includes C or G and the ambiguity affects the calculation, apply S2.

**S2 — Unknown overlap.** When inclusion or exclusion cannot be proven from the data used for the calculation, communicate that the affected total is unavailable. Do not replace it with a partial sum, a zero, or a definitive total calculated by the client or export. If the underlying facts are known to be disjoint, an unresolved customer relationship alone does not make the arithmetic unavailable. Unaffected data and totals keep their existing behavior.

**S3 — Sales branch totals.** In the hierarchy view, a branch displays its own eligible direct sales plus the eligible direct sales of all descendants, even those below the selected maximum or inside collapsed branches. Separate sources and native currencies. Do not show incomplete branch amounts as definitive totals. Keep the report summary and exports based on the original eligible facts, never on a mixture of rolled-up branches and descendants.

## Authorization, privacy, and compatibility

- Enforce existing Data Viewer and report authorization on the server. Resolve references within the authorized company and source; identical IDs in other sources or companies do not establish relationships. Do not disclose ancestor details that the current viewer is not authorized to see.
- Preserve `consolidatedCustomer` and existing grouping choices; hierarchy does not replace or redefine that parameter. Preserve existing treatment for unrelated reports, real zeros, empty results, and currency conversion.
- No new permissions, endpoints, persistence model, or migration are required. The optional `customerHierarchy` display value uses the existing dynamic row and report column shapes and is always placed as the first column wherever used (`useTableViewer` and `reportProvider`/`buildReportColumns`); grouped rows that cannot identify an individual customer need not supply it.
- The Data Viewer opts into family pagination via `customerTree=true`; the existing pagination structure counts families in that mode, with unresolved detail counted individually. A verified row may carry `customerFamilyPath`, containing source-scoped keys and display names from root to customer. Reports may flag consolidated rows with `customerFamilyGrouped`; neither field is a filter, search value, or grouping dimension.

## Acceptance criteria and owners

- [ ] H1–H2: The Data Viewer and customer-based reports display the same hierarchy for the same source. Test a three-level family, unresolved cases, and a parent outside the visible page. Check all existing customer-aware reports for consistent identity and preservation of filters, authorization, grouping, and row grain. Owners: [QuickBooks customer contract](../2026-11-28-Clientes-y-articulos/requerimientos.md), [Data Viewer](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md), and [Reports](../2026-11-28-Reportes/requerimientos.md).
- [x] S1, current scope: Individual documents contribute once to the total; a three-level family produces the same expected sales in native and consolidated modes. Owners: [Reports](../2026-11-28-Reportes/requerimientos.md) and [Currency consolidation](../2026-11-28-Consolidacion-monetaria/requerimientos.md).
- [ ] H3 and S3: Verify depth 0, 2, and a deeper level, including families that end earlier. Verify a filtered descendant under a heading, flat mode by default, disabled incompatible configurations, and fixed branch and report totals across expansion. Owners: FE (view) and BE/SharedTypes (verified paths and family pagination).
- [ ] S1–S2, future aggregate input: Full and partial coverage produce the same totals as equivalent direct facts. Unknown overlap is explicitly unavailable on every affected surface. Owners: [Reports](../2026-11-28-Reportes/requerimientos.md), [Exports](../2026-11-28-Plantillas-y-archivos/requerimientos.md), and [Access and companies](../2026-11-28-Acceso-y-empresas/requerimientos.md).

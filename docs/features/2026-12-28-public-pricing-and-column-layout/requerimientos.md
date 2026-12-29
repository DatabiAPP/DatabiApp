# Requirements: Public pricing and column layout

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Scope and baseline

The QuickBooks Desktop [table defaults](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) define `VATRate` and `clientMargin` as numeric parameters. Before this change, the default `publicPrice` was `SalesPrice * (1 + clientMargin / 100)`. The [item list report](../../../apps/databi-server/reports/strategies/itemListReportStrategy.ts) projects `publicPrice` as `suggestedPrice`. Reordering means moving columns left or right, not sorting rows alphabetically.

## Pricing contract

- **SharedTypes:** Keep the existing parameter keys and numeric values. For inputs in percentage points the built-in expression is `(SalesPrice + SalesPrice * (clientMargin / 100)) * (1 + VATRate / 100)`. The confirmed “Tasa de IVA” is `VATRate`; do not introduce an ICA field. For a price of `100`, margin of `20%` and VAT of `13%`, the result is `135.60`, not `133.00` or `120.00`.
- **BE:** Use the same logical-rule result for the applicable Data Viewer result and the report projection. Keep existing currency precision and presentation rounding; do not round intermediate terms. Preserve explicit zero, and do not silently treat missing or invalid rates as zero: retain the established missing/invalid rule behavior, with no successful numeric price when a required input is unavailable. Update the standard default on new sources and unmodified built-in configurations; do not overwrite customized formulas or convert stored user data without verified provenance and units.
- **Legacy rule compatibility:** Reuse the scalar logical-rule compiler's expression tree for same-row composition; the cross-table aggregate Composite is not needed. Within the QuickBooks Desktop item rule, treat the exact previous expression as the old default (approved despite the lack of a seed marker). Resolve it to the new default at read and calculation time, leave its stored representation intact, and preserve every other user expression.
- **FE:** Display both “Tasa de IVA” and “Margen del Cliente” as localized percentages wherever those two configurable fields are shown or edited in scope. Entering and reopening `13%` must retain the same effective value, without double scaling. Preserve edit permissions and import compatibility.

- **Calculation help:** Reuse the calculation tooltip on the public-price column header in the Data Viewer and Item List report, and beside the field label in item details. The default tooltip shows the formula with user-facing terms and explains that VAT applies after the margin. If the source has a custom rule, show that rule using available field labels rather than incorrectly showing the default.

## Column layout contract

- **FE:** Reuse `DataViewerProvider`, `DataViewer`, `ReportControls` and the existing “Más acciones” → “Visor” → “Columnas y filas” path. Extend `ColumnVisibilityModal` / `ColumnSelectionChecklist` or the corresponding existing report columns section. Expose both show/hide and reorder on list and report tables, including tabular reports where visibility is missing. Inventory report modes before implementation; do not expose system-only columns as configurable.
- Keep one ordered list with a muted label and explicit “Oculta” marker on hidden columns. During pointer drag the tile follows the pointer vertically, and adjacent tiles slide out of its path before release. Releasing outside the list discards the preview. Keep visible up and down buttons on each row so users can move a column with a click, tap, or keyboard activation without opening a menu. Disable each direction at its respective list boundary. A drop moves the column to the target position without swapping or toggling visibility. Animate affected rows using only transforms; with reduced motion they change position immediately while preserving direct pointer feedback. Announce the resulting position for assistive technology. Apply order and visibility together; cancel leaves both untouched, and restore returns to the defined defaults. Preserve the relative position of hidden columns so showing them does not lose their place. Keep fixed/system columns in their assigned slots and the existing minimum visible-column rule; do not change row sorting, hierarchy, grouping or assignment of pinned actions.
- **BE and SharedTypes:** Extend the existing authenticated user view preference contract by stable column key, not display label. Scope layout by user, company, source and table/report view. Legacy preferences without an order use the current default order; remove unavailable/duplicate keys and append newly available keys in schema order. A report shape change must not leak keys into incompatible layouts or permanently drop preferences for a shape that later returns. Do not create a new endpoint.
- **DATABI UI:** Keep real headings, controls and pagination mounted during hydration, and reveal dynamic content atomically. Prehydrate catalog and preference data in the host view rather than opening the picker with a redundant catalog fetch. Preserve the shared searchable modal shell, visible search label and localized placeholder, full-height body, horizontal `ModalFooter`, and actions without a decorative primary footer icon. No new page divider, generic route skeleton or overlay-on-overlay.

## Authorization and audit

| Endpoint or action | Authorization and FE gate | Audit |
| --- | --- | --- |
| Existing table data reads and report list/run exposing the corrected price | Resolve source via `companyAuthorizationFacade` `ownedResources` and pass `AuthorizedCompanyScope`; retain `data_viewer:read`, `report:read` and `report:run` respectively, mirrored in `useCompanyPermissions()` | Reads: typed `exempt` (`read_only_query`); run: retain `low_latency_telemetry` with `report.query.executed` |
| Existing authorized percentage edits, where available | Keep `data_viewer:update` and `virtual_parameter:update` for direct viewer parameter updates; retain the existing edit and import authorization paths, no new grants | Existing `committed_mutation` and awaited audit persistence; do not add duplicate events for formatting |
| `GET` / `PUT` / `DELETE /view-preferences/:viewType/:externalDbId/:viewKey` and layout controls | Retain manifest gates `report:read` / `data_viewer:read`, enforce the viewed resource's company and the caller's own preference by scope, and mirror the view gate in `useCompanyPermissions()` | GET: typed `exempt` (`read_only_query`); save/reset: typed `exempt` (`per_user_ui_preference`). Draft moves emit no event |

No new action codes, business mutations from layout, or export/print authorization changes. Preserve existing logging and localized codes; reject foreign sources and surface failed saves instead of treating them as persisted.

## Acceptance criteria

- [ ] The formula gives `135.60` for the worked example, `100` for two zero rates, and no fabricated price for missing inputs. Viewer and item list report agree; a customized rule is unchanged.
- [ ] Both rates display `%` and preserve effective numeric values through manual, existing Excel and API paths.
- [ ] A user can rearrange three columns, hide/show one, cancel a draft, reload persisted layout and restore defaults in both surfaces. A report previously missing visibility exposes the shared control.
- [ ] Legacy preferences, changing dynamic schemas, separate users/companies, fixed actions, row sort and existing exports/print continue to work.

## Owners and dependencies

[Customers and items](../2026-11-28-Clientes-y-articulos/requerimientos.md) · [Reports](../2026-11-28-Reportes/requerimientos.md) · [Shared components](../2026-11-28-Refactorizacion/requerimientos.md) · [Modals](../2026-12-01-Modales-y-dialogos/requerimientos.md) · [Activity logs](../2026-11-28-Loggers/requerimientos.md) · [Frontend performance](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) · [RBAC and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md).

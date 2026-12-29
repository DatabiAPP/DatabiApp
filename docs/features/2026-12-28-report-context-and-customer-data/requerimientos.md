# Requirements: Report context and QuickBooks customer data

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Scope and baseline

`ReportViewer` already models report filters, grouping and ranking; this feature requires a consistent header tied to the displayed result. The QuickBooks Desktop [Customer schema](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) declares `CustomerTypeName`, `SalesRepName` and a separate virtual `clientType`; the [alias catalog](../../../packages/sharedtypes/src/tableAliases.ts) assigns “Tipo de Cliente” to both type keys. The source mapping for exact `Rep` has not been proven.

## FE: Applied context in the header

- Show active filter names and selected values, ordered grouping labels and the effective Top N (including the metric when specified) in the existing header above results, for each feature the view supports. Data Viewer headings show that view's filters; do not add grouping or Top N to views that do not currently support them. Use localized labels, dates and numbers rather than raw keys or IDs. Omit inactive controls, unrestricted defaults and unapplied draft changes.
- Reuse `SeccionTitleGroup`, `ReportControls`, and the existing summary presenter (`buildReportConfigurationSummary`, `ConfigurationSummaryGrid`, `TagValueList` and sort-direction presentation where applicable). Keep the summary visible when “Ocultar controles” is active. If the UI retains old rows during an update, retain their applied summary until replacement results arrive; never describe a failed or unapplied query as the displayed result.
- Use the Data Viewer tabular pattern with real header, filters and pagination present from initial render, visible labels, localized search placeholders, existing `h-9` controls and “Sin filtro” for no restriction. Reveal dynamic content atomically without a full-page skeleton. Prefetch/reuse company-scoped option catalogs at the host page rather than opening a picker with duplicated requests. On narrow screens allow wrapping or accessible disclosure of all values without horizontal page overflow; preserve the existing status-stat order and do not insert separators between main-page control steps.

## FE, BE and SharedTypes: Multi-value report filters

- Enable simultaneous selection for every report filter with a discrete option set, including brand and province, across all report definitions and modes that expose those options. Free-text search, scalar numeric criteria, dates/ranges and exclusive modes such as ranking do not become multi-select. Reuse DATABI labeled filter, search and selection components; extend and promote any reusable picker through the shared component catalog, not individually per report.
- Multiple values within a field match **any** selected value; distinct active fields must **all** match. For brands A/B and provinces X/Y, include A–X, A–Y, B–X and B–Y, but not C–X or B–Z. Empty or cleared selection removes the field restriction; selection order and repeated values must not change the result or duplicate rows. Preserve existing report execution semantics for pagination, grouping, ranking and totals; apply filtering before operations that depend on the result set.
- **SharedTypes:** Use a typed array for multi-value-capable filters and normalize the legacy scalar to one value. Preserve existing saved report/template compatibility and date, range and mode contracts. Define and validate any filter size limits with the existing report execution safeguards rather than silently truncating selections.
- **BE:** Validate keys and value shapes against report filter definitions and authorize source and catalog scope before querying. Never broaden results because a request value is invalid: return a localized validation failure; a valid filter with no matches returns empty results. Use consistent normalization across in-browser and server filtering, export and snapshot paths that consume those filters; keep historical snapshots unchanged. Ordinary filtering must not persist template mutations implicitly.

## FE, BE and SharedTypes: QuickBooks Desktop Customers

- **“Tipo de Cliente”:** Show one unambiguous entry with the exact label “Tipo de Cliente” where the duplicate is reported. Keep distinct native and virtual identifiers, values, and existing report/filter/configuration references. Where both fields are legitimately exposed, keep the canonical user-configured parameter label and give the native field a distinct localized, origin-qualified label rather than conflating values or deleting a parameter. Prove the failing surface and verify distinct values survive before considering any broader consolidation.
- **`Rep` (priority):** Expose an available, selectable `Rep` field in the QuickBooks Desktop Customer table, with the exact business value shown by QuickBooks (for example a code or initials, if that is what the source shows). Verify the native extraction, stored value, schema metadata and visible column against the same redacted sample. Do not use `SalesRepName`, a label-derived value or an invoice-level field as a substitute unless proven to carry exactly the same native `Rep` value. Unassigned customers stay blank; do not drop their rows. Keep existing representative fields and sales/representative access scope unchanged. If full historic population needs a re-sync or source upgrade, document the supported path; do not guarantee recovery from data that was never ingested.

## Authorization and audit

| Endpoint or action | Authorization and FE gate | Audit |
| --- | --- | --- |
| Data Viewer Customer data/schema/columns, parameter presentation, and applied context | Use the active source resolved through `companyAuthorizationFacade` `ownedResources` with `AuthorizedCompanyScope`; retain `data_viewer:read` and the existing `virtual_parameter:read` gate where that parameter catalog is used; mirror them with `useCompanyPermissions()` | Typed `exempt` (`read_only_query`); no new preference write, parameter mutation or header event |
| Report definitions, multi-value run and comparison years | Resolve source/company with the same facade scope; retain `report:read` for definitions and `report:run` for execution and comparison years; keep existing representative/ownership restrictions server-side and mirror the relevant gates in FE | Definitions/comparison years: typed `exempt` (`read_only_query`). Run: retain `low_latency_telemetry` using `report.query.executed`; do not log every draft change |
| Existing report export and snapshot consumers | Retain `report:export` for exports and `report:run` plus `report_snapshot:create` for snapshot creation with the same source authorization; retain corresponding `useCompanyPermissions()` gates | Retain existing export lifecycle telemetry and awaited `committed_mutation` audit for snapshot writes, with existing action codes and localization |
| `Rep` source mapping | No new ingestion endpoint/action: preserve the existing registered synchronization identity, source/tenant boundary and authorized table read gate | Preserve the existing sync observability/audit classification; no new customer edit or synthetic activity entry |

If the report activity presenter receives arrays, reuse its existing configuration summary and typed `LOG_ACTION_CODES`/`es.ts` mappings; keep hidden-column details omitted from logs. No new activity-log filter, permission, audit code or deletion flow is in scope.

## Acceptance criteria

- [ ] Both headings reflect applied results, including multiple selected values, grouping order and Top N when supported. Test reset, failed apply, hidden controls and a view without grouping/Top N.
- [ ] Every report with discrete option filters supports multi-selection; brand/province matching, distinct totals, empty and legacy scalar values, invalid requests and export/snapshot parity are demonstrated.
- [ ] The duplicate “Tipo de Cliente” no longer appears; native and virtual data, even when different, remain available to their existing consumers.
- [ ] A customer with a known QuickBooks `Rep` displays that exact value and an unassigned customer remains blank. A different representative name must not replace the source value, and another company cannot read it.

## Owners and dependencies

[Customers and items](../2026-11-28-Clientes-y-articulos/requerimientos.md) · [Reports](../2026-11-28-Reportes/requerimientos.md) · [Report execution](../2026-12-27-report-execution-performance-and-scalability/requerimientos.md) · [Report file and parameter cleanup](../2026-12-22-Report-file-and-parameter-cleanup/requerimientos.md) · [Shared components](../2026-11-28-Refactorizacion/requerimientos.md) · [Modals](../2026-12-01-Modales-y-dialogos/requerimientos.md) · [Activity logs](../2026-11-28-Loggers/requerimientos.md) · [Frontend performance](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) · [RBAC and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md).

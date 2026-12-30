# Requirements: QuickBooks Desktop customer Rep

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and baseline

Proposed priority feature. The existing [QuickBooks Desktop table catalog](../../../packages/sharedtypes/src/defaultTablesByExternalDb.ts) declares `SalesRepName`, which does not establish how the connector exposes the exact `Rep` shown in QuickBooks. The deliverable is a selectable, read-only `Rep` column in the existing `Customer` viewer. Report filters, customer type labels, other source types, representative assignments, and sales access rules are out of scope.

## Cross-layer contract

| Layer | Requirement |
| --- | --- |
| BE | Trace the same redacted customer from QuickBooks display through connector payload, stored `Customer` row and existing authorized schema/columns/row responses. Populate `Rep` from the verified native customer value only. A code or initials must remain exactly as supplied; do not derive it from a name or use an invoice field. Reusing an existing connector field is acceptable only if evidence proves exact equivalence. |
| SharedTypes | Describe `Rep` as an optional source-backed text column in the existing Customer table metadata and resolve the displayed label to `Rep` through the shared alias path. Preserve the separate `SalesRepName` field and its alias. Do not require `Rep` on existing rows or turn it into a virtual parameter. |
| FE | Reuse `DataViewerProvider`, `DataViewer`/`DataTable`, `ReportControls` and the existing `Visor` → `Columnas y filas` flow. Show `Rep` as selectable without overriding saved visibility or order. Display an absent or unassigned value as blank while retaining the row. Do not add a modal, inline editor, new loading state, or a second table. |

## Compatibility and errors

- Verify the population path for sources already synchronized; document normal re-sync or the supported connector/schema refresh if needed. Do not promise historic recovery for data that was never ingested.
- Distinguish a source payload that lacks support for the field from one that explicitly has an unassigned customer. Unsupported sources may leave data blank, but validation must not treat their blanks as proof of successful extraction.

## Authorization and audit

| Existing endpoint or action | Authorization and FE gate | Audit |
| --- | --- | --- |
| `GET /table-data/:externalDbId/:tableName` and its `/schema` and `/columns` reads | Preserve `data_viewer:read` via `companyAuthorizationFacade` owned-source resolution and `AuthorizedCompanyScope`; keep the corresponding `useCompanyPermissions()` gate. The viewer must not read another company's `Rep`. | Typed `exempt` (`read_only_query`); no new audit code. |
| Existing Customer synchronization, including `POST /external-dbs/manual-sync` if re-sync is needed | Preserve the existing synchronization identity and source/company scope. For manual sync, retain the `data_source:sync` facade and FE gates; scheduled sync retains its existing authorization. | Retain existing synchronization lifecycle audit and observability; no synthetic customer edit event. |
| Select the column through the existing viewer preferences | No new action or endpoint; retain the existing authenticated personal preference and source ownership checks. | Typed `exempt` (`per_user_ui_preference`). |

## Acceptance criteria

- [ ] The same authorized customer's source display, stored row, API data and selected viewer column show exactly the same `Rep`, even where `SalesRepName` differs.
- [ ] Unassigned and legacy customers remain readable with blank `Rep`; `SalesRepName` remains unchanged. Another company cannot read the source.
- [ ] The existing-source population path is demonstrated or its unsupported cases are documented; the viewer layout and column preferences behave normally on desktop and mobile.

## Dependencies and ownership

[Customers and items](../2026-11-28-Clientes-y-articulos/requerimientos.md) · [Sync observability](../2026-11-28-Observabilidad-de-sincronizacion/requerimientos.md) · [Column layout](../2026-12-28-public-pricing-and-column-layout/requerimientos.md) · [Shared components](../2026-11-28-Refactorizacion/requerimientos.md) · [Modals](../2026-12-01-Modales-y-dialogos/requerimientos.md) · [Frontend performance](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) · [Activity logs](../2026-11-28-Loggers/requerimientos.md) · [RBAC and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md).

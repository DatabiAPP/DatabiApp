# Plan: Report File Management and Parameter Label Cleanup

> Canonical monorepo specification for FE, BE, and SharedTypes. This is a new feature specification; related existing specifications remain unchanged and are linked as owners or dependencies.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

**Implemented in source; runtime acceptance is partially pending.** This feature covers two user-facing repairs requested together:

1. Managing saved report files with ten items per page, contained scrolling, cross-page multi-selection, ZIP download, bulk deletion, and delivery to the authenticated user's email.
2. Correcting an existing category value in a virtual parameter and propagating the correction to all records and approved dependent rules in the active company.

Immediate report export remains available without saving first. The current Excel, PDF, and print actions are preserved. This feature does not rename the technical parameter field, add combined report preview, introduce report scheduling or charts, or change existing report formulas.

## Approved decisions and dependencies

- Create this as a new canonical feature set. The existing [Reports](../2026-11-28-Reportes/requerimientos.md), [Templates and files](../2026-11-28-Plantillas-y-archivos/requerimientos.md), and [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) specifications remain unchanged.
- The saved-file list shows at most 10 items per page and keeps vertical scrolling inside its list area. Selection persists across pages and is cleared when the company changes or an operation finishes.
- Preview remains individual. There is no combined preview for multiple selected files and no bulk “save again” action.
- Bulk download creates one ZIP containing selected completed snapshots. Bulk email sends selected completed snapshots as attachments to the authenticated user's current email. Pending, failed, or unavailable snapshots are reported and not silently treated as completed.
- Category cleanup changes a category value, not the parameter's technical name. Matching is exact after trimming surrounding whitespace and does not ignore case. The change applies only to the connection selected when editing the parameter.
- The category list, matching default value, logical-rule literals, required-parameter rule values, and matching historical records are updated together. A destination collision is rejected. If one connection cannot be updated, the entire operation is rejected without a committed partial result.
- Use existing permissions: `report_snapshot:download`, `report_snapshot:delete`, and `virtual_parameter:update`. Do not invent a new permission in this specification.

## Implementation steps

1. [x] Define SharedTypes contracts for bulk snapshot actions/results and category-value rename requests/results, keeping company scope server-derived and excluding private storage paths.
2. [x] Update the Client saved-file list with ten-item pagination, contained scroll, persistent selection across pages, individual preview, confirmation, progress, and explicit per-item outcomes.
3. [x] Implement Server ZIP creation from private snapshot storage and bulk deletion with per-item authorization, company isolation, and auditable outcomes.
4. [x] Extend the email delivery path to support selected snapshot attachments and resolve the recipient from the authenticated session; surface provider, size, timeout, and configuration failures.
5. [ ] Implement an atomic Server category-value update in the selected connection, including category metadata, matching records, defaults, logical rules, required-parameter rules, cache invalidation, optimistic concurrency, and audit. The current implementation covers the stored metadata/records and compensation path; required-parameter values have no representation in the current model.
6. [x] Preserve existing single-file snapshot endpoints, immediate Excel/PDF/print export, technical parameter identity, and current report/parameter behavior outside this feature.
7. [ ] Add focused FE, BE, and SharedTypes tests for authorization, tenant isolation, state filtering, ZIP/email failures, exact matching, collisions, all-or-nothing behavior, stale updates, and cache/audit effects.
8. [ ] Run the validation matrix in [Validation](validacion.md) and record actual commands, environments, results, and remaining gaps before marking any step complete.

## Risks and open questions

- The current mail transport accepts HTML/text messages but does not yet expose attachment handling. The implementation must extend it without exposing private blob URLs or secrets.
- The implementation uses synchronous email delivery, a 50 MiB ZIP input cap, a 25 MiB email attachment cap, and no automatic retries. Provider and size failures are returned explicitly.
- Atomicity across central parameter metadata and separate tenant data connections requires a transaction topology or a verifiable prepare/compensate strategy. A silent partial success is not acceptable.
- No production status, migration result, or authenticated browser acceptance is claimed by this plan.
- The current repository has no persisted category-value fields for required-parameter rules; the rename result reports zero for that dependent count rather than inventing a second storage model.

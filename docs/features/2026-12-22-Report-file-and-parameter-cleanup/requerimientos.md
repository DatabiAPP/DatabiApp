# Requirements: Report File Management and Parameter Label Cleanup

> Canonical monorepo specification for FE, BE, and SharedTypes. This new feature set owns the requested cross-layer changes; related existing specifications remain unchanged.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

**Previous report-file, direct-export, and selected-connection category changes are implemented with partial acceptance validation.** The feature combines saved report-file management, immediate Excel/PDF export, and correction of category values stored in virtual parameters.

The existing [Reports specification](../2026-11-28-Reportes/requerimientos.md) owns report catalog, execution, filtering, and result meaning. [Templates and files](../2026-11-28-Plantillas-y-archivos/requerimientos.md) owns snapshot persistence and storage. [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) owns generic table behavior and existing virtual-parameter workflows. This document adds the requested behavior without rewriting those specifications.

Repository inspection confirms that:

- [ReportViewer](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) exposes direct Excel and PDF downloads in **More actions → Export**, while the existing print action remains available; these exports do not create a saved snapshot first.
- [ReportFilesList](../../../apps/databi-client/src/components/reports/ReportFilesList.tsx) currently uses a five-item page size and row-level preview, with download, email, and delete actions in the selection toolbar.
- [CategoryOptionsEditor](../../../apps/databi-client/src/components/appModals/parameterModalComponents/CategoryOptionsEditor.tsx) edits the parameter's `categories` metadata, while the current update schema excludes the technical `name` field.

## Cross-layer responsibilities

| Concern | FE | BE | SharedTypes |
| --- | --- | --- | --- |
| Saved-file list | Render ten-item pages, contained scroll, selection across pages, individual preview, confirmations, progress, and per-item outcomes. | Preserve company-scoped snapshot listing and validate every selected identifier and state. | Represent snapshot identifiers, bulk actions, and processed/skipped/failed outcomes. |
| Bulk download | Offer download only when a completed selection exists and download the returned ZIP. | Read completed private blobs, create one ZIP, omit invalid states with reasons, and never expose private storage metadata. | Represent the ZIP operation request/result without blob paths. |
| Bulk deletion | Confirm the selected scope and report which items were deleted or rejected. | Apply `report_snapshot:delete` per item, preserve tenant isolation, and audit effective changes. | Represent item-level results and errors. |
| Email delivery | Offer delivery to the current user without accepting an editable recipient. | Resolve the session user's email, attach completed files, and surface provider failures. | Represent delivery status and item-level exclusions without storing an untrusted recipient. |
| Category-value cleanup | Edit an existing category option, show the affected scope, confirm/cancel, and refresh the viewer/editor after success. | Resolve the company from persisted resources and atomically update metadata, records, and dependent rules. | Represent old/new values, affected scope, counts, concurrency revision, and result errors. |

## Approved behavior and rules

### Saved report files

1. Display at most **10** saved report files per page. The list container owns vertical scrolling so the report viewer and its actions do not grow without bound.
2. Selection persists when the user changes pages and is cleared when the active company changes or the operation completes. The UI exposes selected count and partial selection state. Preview remains an individual-row action; multiple selection never opens a combined preview. Download, email, and delete actions are presented in the toolbar and remain disabled until at least one report is selected.
3. The available bulk actions are **Download**, **Delete**, and **Send by email**. There is no bulk “Save again” action because each row is already a persisted snapshot.
4. Bulk download returns one ZIP containing only selected snapshots whose status is `completed` and whose private file is available. Pending, failed, or unavailable items are excluded with explicit reasons. A selection with no downloadable item does not produce a success-shaped empty ZIP.
5. Bulk delete confirms the number and names in scope, deletes only authorized snapshots in the active company, and returns explicit results for successes and failures. It must not hide a partial outcome.
6. Bulk email sends the selected completed snapshots as attachments to the email address of the authenticated current user. The Client cannot supply or replace the destination. Pending, failed, or unavailable items are excluded with explicit reasons; a provider failure is an error, not a successful delivery.

### Immediate export

7. **More actions → Export → Excel** remains available for a report that has not been saved. It must continue to use the existing report sections and format/scale rules. PDF and print remain available and are not replaced by snapshot operations.

### Category-value cleanup

8. The operation edits a category value inside a parameter, such as an option under `Marca`; it does not rename the technical parameter field. The technical `name`, `externalDbId`, and `tableName` remain unchanged.
9. The Client submits the selected parameter, the exact old value, the new value, and the expected revision/version needed for optimistic concurrency. The Server derives the company and the selected connection from persisted resources; a client-supplied company or connection identifier is not authoritative.
10. Matching trims surrounding whitespace and then compares the old value exactly, including case. It does not perform partial matching, case folding, or replacement in arbitrary descriptive text.
11. In the connection selected by the user, update:
    - the parameter's `categories` option;
    - a matching default value;
    - stored records whose parameter field equals the old value exactly;
    - structured logical-rule literals that equal the old value;
    - required-parameter rule values that equal the old value.
12. If the new value already exists for the parameter, reject the operation before changing metadata, records, or dependencies. If the selected connection or dependency cannot be safely updated, reject the complete operation and leave that connection unchanged.
13. On success, invalidate affected schema/data caches and return auditable counts. On rejection, preserve the previous UI state, show an actionable error, and do not apply late results after a company or parameter change.

## Authorization, privacy, compatibility, and errors

- Snapshot download uses the existing effective `report_snapshot:download` permission; deletion uses `report_snapshot:delete`. Email delivery is content delivery of a downloadable snapshot and does not create a new permission in this feature.
- Category cleanup uses the existing effective `virtual_parameter:update` permission plus the persisted company/source authorization. UI visibility never replaces Server authorization.
- Every Server operation resolves the company from the persisted snapshot, parameter, or external database. It must reject missing resources, another company's resources, stale revisions, invalid values, destination collisions, unavailable blobs, and unavailable mail transport explicitly.
- Bulk updates must reject mixed-company or mixed-connection targets, unknown rows, duplicate targets, invalid values, and stale revisions before applying changes. The response must distinguish complete success from rejection or compensation failure and identify affected/error counts.
- Bulk responses distinguish processed, skipped, and failed items. They must not report complete success when any requested item was rejected or failed.
- Existing single-snapshot endpoints, existing snapshot formats (`xlsx` and `pdf`), direct export behavior, and technical parameter identity remain compatible.
- Audit effective changes with actor, company, operation, resource, result, and allowed before/after information. Do not log private blob URLs, credentials, email content, or unnecessary record values.

## Acceptance criteria

- [ ] Saved report files show no more than 10 rows per page and use contained vertical scrolling.
- [ ] A user can select files on multiple pages, retain the selection while navigating, preview one file at a time, and clear selection after company change or operation completion.
- [ ] Downloading multiple completed files returns one ZIP and reports pending, failed, unavailable, or unauthorized items explicitly.
- [ ] Deleting multiple files confirms the scope, applies `report_snapshot:delete`, preserves company isolation, and reports partial failures.
- [ ] Email delivery sends selected completed files as attachments to the authenticated user's current email and reports real mail-provider failures.
- [ ] A report can be exported directly to Excel, PDF, or print without being saved first.
- [ ] Editing a category value updates all approved metadata, records, and dependent rules in the selected connection.
- [ ] Exact matching, destination collision rejection, optimistic concurrency, and all-or-nothing failure behavior are covered.
- [ ] FE, BE, and SharedTypes tests verify authorization, tenant isolation, compatibility, errors, and audit behavior.

## Dependencies and ownership

- [Reports](../2026-11-28-Reportes/requerimientos.md) owns report execution, filters, formulas, and result meaning.
- [Templates and files](../2026-11-28-Plantillas-y-archivos/requerimientos.md) owns snapshot persistence, private storage, and export-file lifecycle.
- [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) owns table pagination, parameter editing conventions, and completeness behavior.
- [Access and companies](../2026-11-28-Acceso-y-empresas/requerimientos.md) owns tenant isolation and effective authorization.
- [Loggers](../2026-11-28-Loggers/requerimientos.md) owns audit event safety and retention.

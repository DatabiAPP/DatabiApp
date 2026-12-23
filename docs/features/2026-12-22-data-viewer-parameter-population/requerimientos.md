# Requirements: Data Viewer Parameter Population

> Canonical monorepo specification for FE, BE, and SharedTypes. This feature provides inline and bulk population of existing virtual-parameter values from the Data Viewer.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

**Proposed; implementation and runtime acceptance are pending.** Users currently have Excel as the population path. This feature adds a QuickBooks-like table workflow for correcting or filling values on records that already exist:

- **Inline mode:** edit one displayed parameter cell and save it immediately.
- **Bulk mode:** filter the table, select multiple records, and apply one validated parameter value to the selection.

Both modes operate on one parameter and one selected connection/table at a time. They do not create rows, rename category options, or modify other parameters. The existing [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) specification remains the owner of generic viewer behavior, while this document defines the new population interaction and update contract.

## Cross-layer responsibilities

| Concern | FE | BE | SharedTypes |
| --- | --- | --- | --- |
| Parameter selection | Show parameters available for the selected connection/table and allow exactly one active editable parameter. | Resolve and authorize the persisted parameter/source relationship. | Represent the selected parameter context without making a client tenant ID authoritative. |
| Inline population | Render a type-aware editable column, commit on blur or Enter, and show saving, success, conflict, and validation states per cell. | Validate and update one existing record in the selected connection; reject unauthorized, stale, unknown, or invalid targets. | Represent a single-cell update request/result, revision/conflict data, and typed errors. |
| Bulk population | Keep row selection through incremental scrolling, enable **Apply value**, confirm the affected count, and show progress and per-batch outcomes. | Validate the entire target set and value before applying it; enforce selected-connection isolation and no-row-creation behavior. | Represent a batch request/result with affected count, rejected count, per-record errors, and compensation/partial status. |
| Search and scrolling | Preserve filters and scroll position while loading bounded result batches; do not silently clear confirmed edits. | Provide stable, bounded, authorized pages/batches for the selected connection and active filter. | Represent cursor/page state and enough metadata to continue a query safely. |
| Audit and refresh | Refresh changed cells/rows without losing the current view context. | Audit every effective record change and invalidate affected data caches. | Represent safe operation mode/outcome metadata without secrets or unnecessary values. |

## Approved behavior and rules

### Shared Data Viewer behavior

1. The user opens the Data Viewer for a connection and table, selects one existing virtual parameter, and adds that parameter as the editable column. The remaining table columns keep their existing behavior.
2. The Data Viewer supports search/filtering and continuous downward scrolling. It loads records incrementally with a stable order and bounded request size. It must not fetch the entire table solely to enable editing.
3. Only existing records can be edited. No population action creates a new record or changes the selected table.
4. Changing the connection, table, active parameter, or filter clears the current row selection and pending bulk action. Confirmed values already saved remain saved.
5. The UI uses Databi controls and feedback for loading, errors, confirmation, and conflict states; it does not use native browser confirmation dialogs.

### Inline population

6. A cell commits when its editor loses focus or the user presses Enter. The cell shows a saving state and prevents duplicate submissions while its request is pending.
7. On success, the cell displays the server-confirmed value and keeps the current filter, scroll position, and unrelated row edits. On failure, it retains the last confirmed value and shows an actionable cell-level error.
8. Supported parameter types are category, text, numeric, date, boolean, and geolocation. Each editor reuses the repository's existing parser and validator for that type.
9. Category editing selects an existing option from the parameter's categories; it does not accept an arbitrary new category label.
10. Empty values may be saved as null/empty only when the parameter's existing validation and nullability rules allow them. Invalid values are never sent as successful updates.

### Bulk population

11. The user can select multiple existing rows from the current filtered result. Selection persists while the user scrolls through incrementally loaded batches and shows the selected count.
12. Once one or more rows are selected, the toolbar enables **Apply value** for the active parameter. The user chooses one value with the same type-aware editor used for inline editing and explicitly confirms applying it to the selected count.
13. Bulk category population selects one existing category option. Text, numeric, date, boolean, and geolocation values use the same validation, parsing, and empty-value rules as inline editing.
14. The Server validates the value, every selected record, the selected parameter, and the selected connection before changing any record. It rejects duplicate/unknown targets, mixed-connection targets, stale revisions, invalid values, and disallowed empty values explicitly.
15. A valid batch applies the same value only to the selected parameter and selected records. It reports the affected count and refreshes the affected rows. It does not alter other parameters or create records.
16. If a batch cannot be applied completely, it must not be presented as full success. The Server uses a native transaction where available or the repository's verified compensation strategy, and returns explicit affected, rejected, and failed outcomes.
17. The UI shows loading/progress during bulk application, prevents duplicate submissions, and remains usable after completion or failure. A failure does not discard previously confirmed edits.

### Public update contract

18. The single-cell request identifies the persisted parameter, record, new value, and expected revision/version as applicable. The batch request identifies the persisted parameter, selected record IDs, one new value, and expected revisions/version data as applicable.
19. Neither request treats a client-supplied company, tenant, connection credential, table connection string, or private storage value as authoritative. The Server resolves the connection from persisted authorized resources.
20. Results distinguish success, validation rejection, authorization denial, stale conflict, unavailable connection, and compensation/partial failure. A result with failures must not have a success-shaped status.
21. Successful updates return the server-confirmed value or batch outcome so the Client does not assume that its local representation is authoritative.

## Authorization, privacy, compatibility, and errors

- Both modes require the existing effective `virtual_parameter:update` permission and authorization for the selected persisted connection/source. Do not introduce a new permission for this feature.
- The Server must enforce tenant and connection isolation independently of the UI. A user cannot update a record by substituting another company's record ID or connection metadata.
- Reject missing parameters, unknown records, invalid type values, disallowed empty values, stale revisions, cross-company targets, mixed-connection batches, duplicate IDs, and unavailable data connections explicitly.
- Do not silently coerce invalid values, create missing records, or report a bulk success when any requested record was not updated.
- Audit each effective record change with actor, company, selected connection, table, parameter, record identifier, operation mode, result, and allowed before/after information. Do not log credentials, private connection strings, or unnecessary sensitive values.
- Preserve the Excel population workflow and existing read-only Data Viewer behavior for users and fields outside this feature.

## Acceptance criteria

- [ ] A user can select one parameter in the Data Viewer and display it as the only editable parameter column for the selected connection/table.
- [ ] Inline edits for category, text, numeric, date, boolean, and geolocation values validate correctly and save on blur or Enter.
- [ ] Inline saving shows a cell-level loading state, prevents duplicate requests, retains the confirmed value on failure, and displays an actionable error without a browser-native dialog.
- [ ] Search/filtering and continuous scrolling load bounded batches while preserving stable ordering and the current view context.
- [ ] A user can select multiple filtered existing rows and use **Apply value** to assign one validated value to the active parameter.
- [ ] Bulk application validates the complete selection before writing, shows progress, reports affected/rejected/failed outcomes, and never creates rows or changes other parameters.
- [ ] Category values are chosen from existing options; empty values are saved only when the parameter allows them.
- [ ] Both modes use `virtual_parameter:update`, derive the selected connection on the Server, reject cross-tenant targets, and audit every effective update.
- [ ] SharedTypes, FE, BE, and authenticated browser tests cover success, validation errors, conflicts, authorization failures, unavailable connections, and bulk failure/compensation.

## Dependencies and ownership

- [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) owns generic Data Viewer/table conventions and existing parameter metadata behavior.
- [Access and companies](../2026-11-28-Acceso-y-empresas/requerimientos.md) owns tenant isolation and effective permission evaluation.
- [Loggers](../2026-11-28-Loggers/requerimientos.md) owns audit event structure, safety, and retention.
- [Report file management and parameter label cleanup](../2026-12-22-Report-file-and-parameter-cleanup/requerimientos.md) remains separate; its category-label cleanup is not the same operation as populating record values.

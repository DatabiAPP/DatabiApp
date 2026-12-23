# Plan: Data Viewer Parameter Population

> Canonical monorepo specification for FE, BE, and SharedTypes. This feature is independent from report-file management and category-label cleanup.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

**Implemented across SharedTypes, Server, and Client; authenticated browser evidence remains pending.** This feature adds two ways to populate an existing virtual parameter directly in the Data Viewer:

1. Inline editing of one cell at a time, with immediate save.
2. Bulk application of one validated value to multiple selected existing records.

The feature provides an alternative to Excel-based population. It does not create records, rename parameter categories, change a parameter's technical identity, or replace the existing Excel workflow.

## Decisions and dependencies

- The workflow is available in the Data Viewer for the selected connection and table.
- The user selects one existing virtual parameter at a time and adds it as an editable column.
- Inline edits commit on blur or Enter. Bulk edits require an explicit **Apply value** action.
- Search/filtering and continuous downward scrolling use bounded incremental loading; the browser must not load the complete table to edit it.
- Bulk selection is limited to existing records in the current filtered result. Changing the connection, table, parameter, or filter clears the selection.
- Supported types are category, text, numeric, date, boolean, and geolocation. Category values are selected from existing parameter options.
- Empty values are accepted only when the parameter's existing validation and nullability rules permit them.
- The existing `virtual_parameter:update` permission is reused. The Server derives the connection and tenant from persisted resources rather than trusting client-supplied tenant data.
- Every successful single-cell or bulk record change is audited with the existing audit mechanism.
- The existing [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) specification owns generic table behavior and parameter conventions. This feature owns the new population interaction and update contract.

## Implementation steps

1. [x] Define SharedTypes for single-cell and multi-record parameter updates, type validation errors, conflicts, affected counts, and per-record outcomes without accepting an authoritative client tenant.
2. [x] Extend the Data Viewer with parameter selection, an editable parameter column, type-aware inline editors, cell loading/error states, and keyboard-accessible commit behavior.
3. [x] Add filtered incremental loading, persistent selection while scrolling, and explicit **Apply value** bulk action with Databi confirmation and busy feedback.
4. [x] Implement Server validation and authorization for single-cell and bulk updates, including selected-connection resolution, nullability, type rules, and no-row-creation enforcement.
5. [x] Apply a validated bulk value atomically in the tenant transaction; failures abort the operation rather than returning a success-shaped partial result.
6. [x] Record audit changes for every effective record change and update the affected cached Data Viewer rows without losing the current filter or selection state.
7. [ ] Add focused FE, BE, SharedTypes, and authenticated browser tests for both population modes and their failure states.
8. [x] Run the validation matrix in [Validation](validacion.md) and record actual commands, environments, results, and remaining gaps.

## Risks and open questions

- Large filtered datasets require bounded queries and stable ordering so incremental scrolling does not duplicate or skip records.
- Concurrent edits can make a displayed value stale. The update contract must reject stale revisions or return a conflict without overwriting a newer value.
- Bulk updates across storage layers may not have one native transaction. Compensation and explicit per-record outcomes are required if a single transaction is unavailable.
- Geolocation validation must reuse the repository's existing geolocation representation and rules rather than introducing a second format.

# Data Source Synchronization Observability Specification

**Status:** Implemented; manual acceptance pending.  
**Scope:** Server, Client, and SharedTypes.

## 1. Objective

When creating a data source, users must be able to observe the synchronization
process in detail.

The system must show:

- The current connection and synchronization status.
- Which tables have been loaded.
- Which tables are currently being processed.
- Which tables are still pending.
- Progress information.
- The number of records processed.
- Start, update, and completion timestamps.
- Table-specific errors.
- Historical synchronization runs after the creation modal is closed.

The feature must support partial success. A failure in one table must not hide
the successful synchronization of other tables.

## 2. User Experience

### 2.1 Creation modal

During data source creation, the modal must display a synchronization progress
view after the connection is validated and synchronization begins.

The progress view must include:

- Overall synchronization status.
- Overall progress when calculable.
- The number of completed, active, pending, and failed tables.
- Start time.
- Last update time.
- Estimated or actual processed record count when available.
- A table-by-table status list.

Each table must display:

| Field | Requirement |
|---|---|
| Table name | Always visible |
| Status | Always visible |
| Progress | Percentage when available; indeterminate otherwise |
| Processed rows | Display when provided by the source or synchronization engine |
| Started at | Display when available |
| Finished at | Display when available |
| Last updated at | Display while processing |
| Error | Display only when the table fails |

### 2.2 Closing the modal

If the user attempts to close the modal while synchronization is active, the
system must show a confirmation dialog.

The user must be able to:

1. Keep the modal open.
2. Close the modal and allow synchronization to continue in the background.

Closing the modal must not automatically cancel the synchronization.

After closing the modal, the user must be able to view the active
synchronization state from the data source list or data source details.

### 2.3 Data source list

The data source list must show the current synchronization state for each data
source.

At minimum, the list must support:

- Current overall status.
- Last synchronization start time.
- Last synchronization completion time.
- Last update time.
- The number of successful tables.
- The number of failed tables.
- Access to the current synchronization details.
- Access to historical synchronization runs.

### 2.4 Activity history

The edit modal must reuse its existing activity-history timeline as the
presentation for source and synchronization events. It must not add a separate
historical progress panel.

The timeline must include, when the corresponding data exists:

- Connection creation.
- One row per synchronization, reflecting its current or final status.
- Configuration updates.

Connection creation must remain the first timeline item. A flat synchronizations
section follows it. Active runs show a spinner, completed runs show a success
icon, and failed or partially completed runs show a red error icon.

Configuration updates must record changed field names without storing
credential values.
Historical configuration changes from before activity auditing was introduced
cannot be reconstructed.

Selecting a synchronization opens the details for that run directly, without
expanding child events. The dialog uses the current status: while active it
refreshes each table's cumulative rows written with the existing polling
interval; when terminal it shows the final table states and total rows written.
Failed or partially completed runs show both successful and failed tables.
Pagination continues to count each run as one item.

## 3. Synchronization Status Model

### 3.1 Overall synchronization statuses

The system must support these overall statuses:

- `pending`
- `syncing`
- `completed`
- `partially_completed`
- `failed`

Definitions:

| Status | Meaning |
|---|---|
| `pending` | The synchronization has been created but has not started |
| `syncing` | At least one table is currently being processed |
| `completed` | All requested tables completed successfully |
| `partially_completed` | At least one table completed successfully and at least one table failed |
| `failed` | The synchronization completed with no successful tables |

### 3.2 Table statuses

Each table synchronization must support:

- `pending`
- `loading`
- `writing`
- `completed`
- `failed`
- `retrying`

Definitions:

| Status | Meaning |
|---|---|
| `pending` | The table has not started |
| `loading` | Data is being retrieved from the external source |
| `writing` | Retrieved data is being written to DATABI |
| `completed` | The table finished successfully |
| `failed` | The table could not be completed |
| `retrying` | A retry operation is currently processing |

The status model must allow future states without breaking existing clients.

## 4. Progress Requirements

### 4.1 Overall progress

The system must show overall progress based on completed tables.

If the source provides reliable record totals, the system may also show
record-based progress.

If total records are unknown, the interface must show an indeterminate progress
state instead of displaying an inaccurate percentage.

### 4.2 Table progress

For each table, the system should expose:

- Processed record count.
- Total record count when known.
- Progress percentage when calculable.
- Current processing phase.
- Last update timestamp.

The system must distinguish between:

- Records fetched from the source.
- Records accepted for processing.
- Records successfully written to the tenant database.

The displayed value must clearly identify which count is being shown.

### 4.3 Partial progress

Progress must be persisted during execution, not only after the
synchronization finishes.

If the server restarts or the client reconnects, the latest persisted progress
must remain available.

### 4.4 Manual table refresh

The manual `Actualizar tablas` action must add only records whose unique keys
do not already exist. Existing tenant records must not be updated, and records
missing from the external source must not be deleted. Manual retries must keep
the same insert-only behavior.

When the provider and table checkpoint support a reliable incremental query,
the manual refresh should request only records newer than that checkpoint.
On the initial refresh or when no reliable checkpoint is available, the server
may read the full selected-table dataset to identify unseen keys; this is an
insert-only write policy, not always a guarantee of delta-only retrieval.

## 5. Persistent Synchronization History

Every synchronization execution must create a persistent synchronization run.

A synchronization run must contain, conceptually:

- Run identifier.
- External data source identifier.
- Company identifier.
- Initiating user or system trigger.
- Overall status.
- Start timestamp.
- Last update timestamp.
- Completion timestamp.
- Total number of tables.
- Completed table count.
- Failed table count.
- Total processed rows when available.
- General error summary when applicable.

Each synchronization run must contain table-level records with:

- Table name.
- Table status.
- Processing phase.
- Processed row count.
- Total row count when known.
- Start timestamp.
- Last update timestamp.
- Completion timestamp.
- Error code.
- Localized error message or error reference.

Historical runs must be available after the creation modal is closed.

## 6. Error Handling

### 6.1 Table-level errors

A failed table must display:

- A user-readable error message.
- The affected table.
- The processing phase where the failure occurred.
- The time of failure.
- A retry action for that table.

Errors must not be hidden behind a generic overall failure message.

### 6.2 Overall errors

The overall synchronization must be marked:

- `completed` when all requested tables succeed.
- `partially_completed` when at least one table succeeds and at least one fails.
- `failed` when no requested table succeeds.

A partial result must remain usable. Successful tables must not be deleted or
rolled back solely because another table failed.

### 6.3 Retry behavior

The user must be able to retry an individual failed table.

A table retry must:

- Create a new table-level attempt associated with the same synchronization
  run or a clearly related retry run.
- Preserve the original failure in its attempt record, not as the current
  table error. Refresh the retried run and activity after the attempt and
  calculate the run result from all of its current table states.
- Update the current data source status.
- Avoid reprocessing successful tables unnecessarily.
- Use the existing synchronization lock for the data source.
- Respect tenant authorization and company ownership.

The interface also offers retrying all currently failed tables. This is
currently a sequential convenience: the existing source-level lock prevents
parallel retries for one data source. Parallel retry of all failed tables is a
known limitation to revisit if synchronization locking and resource isolation
are redesigned. If a retry HTTP response fails after work may have started, the
client must consult persisted run progress before deciding whether the attempt
failed, to avoid reporting a false error or starting an overlapping retry.

## 7. Client Update Mechanism

The initial implementation must use polling.

Polling requirements:

- The client periodically requests the current synchronization state.
- Polling must continue while the run is non-terminal.
- Polling must stop when the run reaches `completed`,
  `partially_completed`, or `failed`.
- Polling must stop when the component unmounts.
- Multiple polling loops for the same run must not be created.
- A late response from an old run must not overwrite the state of a newer
  run.
- Temporary polling failures must be visible to the user and retried
  according to the retry policy.
- A permanent authorization or not-found error must not be silently treated
  as a completed synchronization.

The polling interval should be configurable and must not be hardcoded into
multiple components.

While the application is open, a global monitor must also poll active runs
independently of the creation or edit modal. When it detects a transition to a
terminal state, it must show a dismissible in-app notification for success,
partial success, or failure and keep the data-source list summary updated. The
same run must not produce duplicate notifications. If the browser is closed,
the result remains available in the persisted current state and history when
the application is opened again; this initial implementation does not provide
out-of-band notifications.

## 8. Server Requirements

The server must expose enough information to support:

1. Retrieving the current active synchronization for a data source.
2. Retrieving detailed table progress for a synchronization run.
3. Retrieving historical synchronization runs.
4. Recovering runs left active after their worker stops. Active workers must
   update a heartbeat every 15 seconds. If no heartbeat is recorded for
   60 seconds, the next state or history request must mark unfinished tables
   failed and close the run as failed or partially completed. If every table
   already completed, the run may be finalized as completed.
4. Retrieving an individual historical run.
5. Retrying a failed table.
6. Retrieving the paginated activity timeline for a data source.

All endpoints must:

- Require authentication where applicable.
- Resolve the company from trusted persisted ownership.
- Enforce the current company authorization policy.
- Prevent cross-company access to synchronization runs.
- Return `404` or `403` according to existing authorization conventions.
- Use localized server messages through the existing localization system.
- Avoid exposing credentials, access tokens, or external connection secrets.

## 9. Data Consistency

The synchronization status must reflect actual persistence state.

A table must not be marked `completed` until:

1. Data retrieval has finished.
2. The database write operation has succeeded.
3. Synchronization metadata has been persisted successfully.

If data was retrieved but the database write failed, the table must remain
`failed`.

If progress metadata cannot be persisted, the system must not report a
misleading success state.

## 10. Authorization and Tenant Isolation

Synchronization progress and history are company-scoped resources.

The system must ensure that:

- A user can only view runs for companies they are authorized to access.
- A user cannot view another company's table names, row counts, errors, or
  timestamps.
- Retry operations require the appropriate data-source synchronization
  permission.
- Background synchronization continues under system authorization without
  granting users access to unrelated companies.
- Client-side visibility is not treated as a security boundary.

## 11. Non-Goals

This specification does not include:

- WebSockets.
- Server-Sent Events.
- Real-time push notifications.
- Automatic retry of failed tables.
- User cancellation of an active synchronization.
- Automatic deletion of historical runs.
- Changes to the QuickBooks provider.
- Changes to the external data model.
- Changes to report behavior.

## 12. Acceptance Criteria

The feature is complete when:

1. A user can see the overall synchronization status while creating a data
   source.
2. Every configured table has an independently visible status.
3. The interface shows processed rows when available.
4. The interface shows timestamps for the synchronization and each table.
5. The user can close the modal and continue monitoring the synchronization
   from the data source list.
6. Synchronization progress remains available after the modal is closed.
7. Historical synchronization runs can be viewed later.
8. A failed table shows a specific error.
9. A user can retry only the failed table.
10. Successful tables remain available when other tables fail.
11. Partial success is represented explicitly as `partially_completed`.
12. Polling stops when the synchronization reaches a terminal state.
13. Late polling responses cannot overwrite newer synchronization state.
14. Users cannot access synchronization data from unauthorized companies.
15. No credentials or external connection secrets appear in progress or
    history responses.

## 13. Release Readiness

Do not promote this change to production until manual acceptance is recorded
and the release is explicitly approved. This section does not authorize a
deployment.

### Before promotion

- Confirm that both Server and Client release builds use the locked SharedTypes
  package (`0.0.123` for this release). It is already published; no new
  publication is needed for this change.
- Record the previous working Server and Client revisions and identify
  current, restorable backups for the central MongoDB database and affected
  tenant databases. Keep the existing authorization policies intact.
- Confirm that the central database supports the `SyncRun` and
  `SyncTableAttempt` collections and that the [model indexes](../../models/syncRunModel.ts)
  are in place, including the unique `(runId, tableName, attempt)` index.
  If automatic index creation is disabled, arrange index creation through the
  existing database administration process before accepting sync traffic.
- In the test environment, deploy Server before Client so the history, detail,
  and retry endpoints are available when the new Client starts using them.
  Check existing sources as well as a newly created source; do not assume that
  existing sources have historical runs.

### Manual acceptance handoff

The browser pass confirmed that closing the modal does not stop a run, that
the history shows partial completion and the table-specific error, and that
retrying `Invoice` brings the run to 100%. The global notice with **Ver detalles**
was not observed on that pass. Recovery after a worker exit was verified in
isolation, but not in the browser. Neither outstanding scenario is signed off.

- **Completion with the form closed:** With DATABI open, start a run and let
  the global monitor observe it in progress. Close the form with
  **Cerrar y continuar**, then allow the run to finish. Verify one completion
  notice and confirm that **Ver detalles** opens the matching run. A notice
  appears inside DATABI, not after closing the browser.
- **Interrupted run:** In an isolated environment, stop only the sync worker
  after one table completes, while keeping or restoring the API for reads.
  Once at least 60 seconds have passed since the final heartbeat, the next
  eligible refresh should show a terminal partial result. Verify that the
  completed table is preserved and the unfinished table reports an
  interruption (`SYNC_INTERRUPTED` on the Server).

### Rollback

If synchronization, history, or tenant isolation regress, stop the promotion.
For an application rollback, restore the previous Client before removing the
new API from Server. Where possible, let active runs finish before replacing
Server. Preserve both the observability collections and imported tenant data;
do not drop collections or restore a database as part of a routine
application rollback. If a rollback interrupts a run, record the affected
source and run and reconcile it with a compatible Server before retrying.

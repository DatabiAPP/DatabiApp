# Plan: RBAC, Facade, and Audit Governance

> Canonical monorepo specification for FE, BE, and SharedTypes. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

- **Status:** **Implemented and automated-verified across SharedTypes, BE, and FE (2026-12-27); live authenticated browser verification pending.**
- **Scope:**
  1. Remediate all **12 verified RBAC & facade-decoupling vulnerabilities (`VULN-01` through `VULN-12`)** identified across the 13 Express routers (**128 endpoints**) in `apps/databi-server` and dashboard permission gates in `apps/databi-client`.
  2. Establish a **Fail-Closed Endpoint Governance, Capability-Token Facade, and Coupled Activity Audit Architecture** modeled on Google Zanzibar, OpenAI, Anthropic, and Muse security/compliance engineering so **zero future route, service mutation, or UI action** can ship without an explicit, CI-audited RBAC + tenant-binding + Activity Logger decision.
  3. Define the backend & shared contract for the **Monotonic Authorization Revision Observer (`Organization.authzRevision` + `X-Databi-Authz-Rev`)** eliminating redundant `30s` client permission polling while preserving strict per-request server authorization ([Server constitution](../../../apps/databi-server/constitución.md)).
- **Non-goals:** Changing historical tenant database topology (`tenant_<companyId>`), weakening per-request server-side RBAC enforcement, or relaxing secret-redaction rules in [Activity logs](../2026-11-28-Loggers/requerimientos.md).

## Decisions and dependencies

- **Server authority remains absolute:** Client UI visibility gates and client-cached revision stamps are purely UX optimizations; every HTTP request continues to re-verify session validity (`requireAuth.ts`) and effective RBAC/tenant ownership on the Server.
- **Approved Product & Security Decisions (`A1`–`A7`, Confirmed 2026-12-27):**
  - **`A1` (Org-wide log fan-out):** `Compañía`-wide mutations (`company_role.*`, `authorization.policy.updated` / restore, and `company.deleted`) MUST be recorded in the `logs` collection of **every active `empresa`** in the `Compañía` (`organizationId`).
  - **`A2` (`VULN-01` — Pure RBAC without `company_settings` lock):** Remove the frontend-only `LOCKED_RESOURCES = new Set(['company_settings'])` lock on base roles (`roles-y-permisos/page.tsx:90`). `company_settings:*` (`read`, `update`, `delete`, `manage`) is configurable on any non-`Administrador` base or custom role, subject strictly to the actor's `allowedDelegablePermissions` enforced on both BE and FE (`Administrador` remains fixed/read-only).
  - **`A3` (`VULN-11c` — Uniform dual permission for parameter-value edits):** Require **`allOf(data_viewer:update, virtual_parameter:update)`** uniformly across **all** parameter-value edit/population paths on both BE and FE (`RowDetailModal` single-row updates, `ColumnPopulationModal` single-cell & batch updates, and single/multi-parameter Excel uploads).
  - **`A4` (Visible & cancellable pending invitations):** Surface `PendingCompanyInvitation` rows directly in `Usuarios` (with pending indicator in `Detalles` and authorized cancellation `DELETE /authorization/invitations/:invitationId` emitting `managed_user.invitation.revoked`).
  - **`A5` (Default `log:*` grants):** Keep `Registros de actividad` (`log:read_*`) exclusive to `Administrador` by default in `INITIAL_GRANTS` (delegable manually via `Roles y permisos`).
  - **`A6` (`VULN-09` — Strict active-`Compañía` capabilities):** Evaluate `getAccountCapabilities` and `POST /companies` strictly against the active `empresa`'s `organizationId` (hiding/rejecting `"Crear"` with `403` when lacking `organization:create_company` in that `Compañía`).
  - **`A7` (`ColumnPopulationModal` filter + page inheritance):** Opening `Poblar columna específica` inherits active `searchQuery`, `incompleteOnly`, `missingRequiredParameter`, **and current `page`** from `Listados generales` (`0` extra fetches via Redux `tableCache`).
- **Single capability minting boundary:** Domain services must accept branded authorization scope tokens (`AuthorizedCompanyScope` / `AuthorizedOrgScope`) minted exclusively by [companyAuthorizationFacade.ts](../../../apps/databi-server/services/companyAuthorizationFacade.ts) (and org reachability helpers in [authorizationService.ts](../../../apps/databi-server/services/authorizationService.ts)) after resolving persisted resource ownership (`ownedResources`).
- **Fail-closed CI enforcement:** Every mounted Express route must appear in an explicit endpoint governance manifest declaring `{ authz, audit }`; uncataloged routes, unenforced `AUTHORIZATION_CATALOG` permissions, and untranslated `LOG_ACTION_CODES` fail CI automatically.
- **Cross-spec coordination:** Coordinates with [Access and companies](../2026-11-28-Acceso-y-empresas/requerimientos.md), [Users, roles, and permissions UI homogenization](../2026-12-25-users-roles-permissions-ui-homogenization/requerimientos.md), [Activity logs](../2026-11-28-Loggers/requerimientos.md), and [Frontend performance and fluidity](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) (`F-47`).

## Implementation steps

### Phase 1 — High-Severity RBAC & Facade Vulnerability Remediation (`P0`)

1. [x] **TODO-1 [HIGH — `VULN-01` (`A2`): Enforce `allowedDelegablePermissions` in `updatePolicy`/`restorePolicyRevision` & Remove FE `company_settings` Lock]:**
   - Move `authorizePolicyManagement(actorId, companyId, lang)` inside `getPolicyResponse`, `updatePolicy`, and `restorePolicyRevision` in [authorizationService.ts](../../../apps/databi-server/services/authorizationService.ts) (`lines 643, 1482-1622`).
   - Compute `allowedDelegablePermissions(actorId, organizationId)` inside `updatePolicy` (and transitively `restorePolicyRevision`, filtering out any permission the actor is not authorized to delegate — e.g., `organization:manage_other_companies` or any `company_settings:*` action not held by a non-admin delegator) and reject with `403` any added or removed grant outside `delegableSet`.
   - Per approved decision **`A2`**, remove `LOCKED_RESOURCES = new Set(['company_settings'])` from `roles-y-permisos/page.tsx:90` so base roles (`Empresario`, `Empleado`, `Analista`) and custom roles both allow configuring `company_settings:*` under pure RBAC, filtering `policy.catalog` strictly by `delegablePermissions` (`Administrador` remains fixed/read-only).

2. [x] **TODO-2 [HIGH — `VULN-02` & `VULN-03`: Enforce company reachability on user invitations and managed-user deletion]:**
   - Extend `canActorReachCompanyAction` (`authorizationService.ts:1271-1311`) to cover `'create' | 'assign' | 'update' | 'delete'`.
   - In `assertCanCreateCompanyUserInvitation` (`authorizationService.ts:1713-1733`), require `canActorReachCompanyAction(actorId, organizationId, companyId, 'create')` (blocking single-`empresa` admins from inviting themselves as `admin` into unauthorized sibling `empresas`) and prevent non-admin actors from assigning roles whose grants exceed their own delegable permissions.
   - In `deleteManagedUser` (`authorizationService.ts:2093-2198`), verify actor reachability on `scopedCompanyId` AND verify `canActorReachCompanyAction(actorId, organizationId, String(assignment.companyId), 'delete')` across **every** `AuthorizationAssignment` held by `targetUserId` (requiring `organization:manage_other_companies` or `isOrganizationOwner` when deleting unassigned org accounts).

3. [x] **TODO-3 [HIGH — `VULN-04`: Lock down global geographic catalog sync mutations]:**
   - Protect `POST /geo/sync` and `POST /geo/codigos-postales/sync` (`apps/databi-server/routes/geoRoutes.ts:20-21`) with `CRON_SECRET` Bearer authentication (matching `/external-dbs/cron/full-sync` and `/logs/cron/retention`) so 0-role authenticated users cannot trigger destructive global `deleteMany({})` wipes; fetch and validate upstream payloads before transactional/bulk-upsert persistence in `geoSyncService.ts`.

### Phase 2 — Medium-Severity Tenant, Permission & UI Gate Alignment (`P1`)

4. [x] **TODO-4 [`VULN-05`, `VULN-07` & `VULN-09`: Close sibling-`empresa` membership disclosure, `:userId` oracle & multi-`Compañía` context fallback]:**
   - In `GET /authorization/users` (`authorizationController.ts:198-244`, `resolveManagedUsersScope` `authorizationService.ts:1205-1269`), verify caller reachability on `query.companyId` and `query.excludeCompanyId`, and privacy-filter `memberships[]` to the actor's assigned companies unless the actor holds `organization:manage_other_companies` (matching `listCompanyAssignments`).
   - In `listUserMembershipOptions` (`authorizationService.ts:1313-1354`), enforce the `allowedOrgIds` membership check unconditionally even when `query.companyId` is omitted (closing the global `:userId` existence oracle); in `authorizePolicyManagement` (`lines 631-641`), verify actor reachability on `companyId`.
   - In `getAccountCapabilities` (`lines 548-606`), `requireCanCreateCompany` (`lines 608-629`), and `createCompanyForActor` (`companyService.ts:136-148`), evaluate capabilities strictly against the supplied `companyId` / `activeCompanyId`'s `organizationId` (returning `false` / `403` in foreign organizations instead of falling back to personal `ownedExists`).

5. [x] **TODO-5 [`VULN-06`, `VULN-08`, `VULN-10`, `VULN-11` & `VULN-12`: Enforce `data_viewer:download`, bind `SyncRun` `:id`, route `report:export`, and align cross-facade & UI gates]:**
   - Enforce `data_viewer:download` (alongside `data_viewer:read` and `virtual_parameter:read`) on `GET /table-data/:externalDbId/:tableName/parameter-template` and `all-params-template` (`tableDataRoutes.ts:44-65`) and in FE download triggers (`inicio/page.tsx`, `ParameterConfigurationModal.tsx`, `InlineParameterEditor.tsx`).
   - Include `externalDbId: params.id` in `getSyncRunDetail` and `prepareTableRetry` (`syncRunService.ts:612-621, 749-775`).
   - Route `ReportViewer.tsx` Excel/PDF exports through `report:export`-protected server export (emitting `report.export.completed`) and paginate `POST /reports/:reportKey/run`.
   - Add `data_source:read` and `virtual_parameter:read` to `GET /companies/:companyId/external-dbs` (`companyRoutes.ts:70-81`), add `$addToSet: { externalDbs }` to `createExternalDb` (`externalDbService.ts:124`), enforce **`allOf(data_viewer:update, virtual_parameter:update)` (`A3`)** uniformly across **all** parameter-value mutations (`PATCH .../rows/:rowKey/params`, `PATCH .../rows/:rowKey/virtual-params`, `PATCH .../virtual-params/:parameterId`, `POST .../virtual-params/:parameterId/bulk`, `POST /virtual-params/:id/upload`, and `POST /virtual-params/upload-all/:externalDbId/:tableName`) on both BE and FE (`RowDetailModal` / `inicio/page.tsx` / `ParameterConfigurationModal` / `InlineParameterEditor`), add `DELETE /authorization/invitations/:invitationId` (`A4`, gated by `canActorReachCompanyAction(..., 'delete')` and logging `managed_user.invitation.revoked`), migrate `/view-preferences` off legacy `externalDbParamGuard` onto `companyAuthorizationFacade`, gate/remove demo routes (`/items*`, `/demo-object`) in production, allow `anyOf(data_source:create, data_source:update)` on `pingByDbURL`, and add missing `useCompanyPermissions()` UI gates on `centro-de-ajustes/page.tsx`, `fuentes-de-datos/page.tsx`, `DataSourceModal.tsx`, `parametros/page.tsx` / `ParameterGroupCard.tsx` / `ParameterConfigurationModal.tsx` / `InlineParameterEditor.tsx`, and `Reportes` navigation.

### Phase 3 — Fail-Closed Auditable Governance & Monotonic Authz Revision Observer (`P0` / Architectural)

6. [x] **TODO-6 [Fail-Closed Endpoint Policy Manifest, Branded Capability Tokens & Coupled Audit Helpers]:**
   - Mounted `ENDPOINT_GOVERNANCE_MANIFEST` in [endpointGovernanceManifest.ts](../../../apps/databi-server/routes/endpointGovernanceManifest.ts) declaring `{ authz, audit }` across mounted Express routers.
   - Upgraded `AuthorizedCompanyContext` in [companyAuthorizationFacade.ts](../../../apps/databi-server/services/companyAuthorizationFacade.ts) to branded `AuthorizedCompanyScope` tokens minted by `authorize(...)`.
   - Enforced transactional/committed audit recording via `withCompanyLog`, `withCompanyLogAfterCommit`, and `runWithCompanyLogs` in [logService.ts](../../../apps/databi-server/services/logService.ts).
   - Added CI governance suite `apps/databi-server/tests/endpointGovernance.test.ts` validating live Express router coverage, `AUTHORIZATION_CATALOG` enforcement parity, and `LOG_ACTION_CODES` / `LOG_ENTITY_TYPE_LABELS` / `ALLOWED_FIELDS` alignment.

7. [x] **TODO-7 [Monotonic Authorization Revision Observer (`Organization.authzRevision` + `X-Databi-Authz-Rev`)]:**
   - Add monotonic `authzRevision: number` (default `1`) to `Organization`, incremented atomically (`$inc: { authzRevision: 1 }`) on every role CRUD, policy update/restore, membership assign/update/revoke, user deletion, and company create/delete operation.
   - Expose `authzRevision` in `GET /auth/session`, `GET /authorization/permissions`, and `GET /authorization/capabilities` (additive optional field in [authorization.ts](../../../packages/sharedtypes/src/authorization.ts)) and emit response header **`X-Databi-Authz-Rev: <orgId>:<rev>`** on authenticated `/backend/*` responses so [apiClient.ts](../../../apps/databi-client/src/api/apiClient.ts) and Redux `authzSlice` ([Frontend performance Wave 6](../2026-12-25-frontend-performance-and-fluidity/plan.md) `TODO-22`) revalidate permissions strictly on real revision changes, cross-tab `BroadcastChannel('databi:authz')` events, or HTTP `403`.

## Risks and open questions

- **Multi-organization session context:** A user invited into a second `Compañía` while owning a personal `Compañía` transitions across distinct `organizationId` scopes when switching active companies; `X-Databi-Authz-Rev` MUST always carry `<orgId>:<rev>` for the active request's resolved organization (or active company's `organizationId`) rather than a bare integer so `authzSlice` tracks revisions per `organizationId`.
- **Client-side vs server-side report export transition (`VULN-10`):** Paginating `POST /reports/:reportKey/run` must preserve server-computed report totals, comparison summaries, and grouping metadata already expected by `ReportViewer.tsx`, and coordinates with [Report execution performance and scalability](../2026-12-27-report-execution-performance-and-scalability/requerimientos.md) (Packages 1A–1C) so bounded paginated responses are served from single-flight revision-keyed server execution caching without re-running MongoDB strategies or emitting duplicate `report.query.executed` logs on continuation pages (`page > 1`).

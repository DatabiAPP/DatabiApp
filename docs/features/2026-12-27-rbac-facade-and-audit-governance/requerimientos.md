# Requirements: RBAC, Facade, and Audit Governance

> Canonical monorepo specification for FE, BE, and SharedTypes. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

- **Status:** **Proposed & audit-grounded (2026-12-27 — pending implementation).**
- **Problem statement:**
  1. **RBAC & facade decoupling (`roles-facade`):** While [companyAuthorizationFacade.ts](../../../apps/databi-server/services/companyAuthorizationFacade.ts) and [requireAuth.ts](../../../apps/databi-server/middlewares/requireAuth.ts) verify session revocation and multi-reference `ownedResources` ownership on most tenant routes, an exhaustive 128-endpoint audit uncovered **12 real gaps (`VULN-01`–`VULN-12`)**: non-owner policy editors can self-grant `organization:manage_other_companies` (`VULN-01`), single-`empresa` admins can invite users into or delete accounts from unauthorized sibling `empresas` (`VULN-02`, `VULN-03`), 0-role users can wipe global geographic collections (`VULN-04`), `data_viewer:download` is never enforced on 500k-row `.xlsx` exports (`VULN-06`), `SyncRun` detail/retry decouples `:id` from `:runId` (`VULN-08`), `report:run` returns unpaginated exportable datasets bypassing `report:export` (`VULN-10`), and multiple service methods and UI views rely on implicit caller assumptions (`VULN-05`, `VULN-07`, `VULN-09`, `VULN-11`, `VULN-12`).
  2. **Ad-hoc audit & RBAC coverage on new features:** Currently, nothing in TypeScript or CI forces a developer or agent adding a new route or mutation to declare whether it requires permissions, verify resource-to-tenant ownership through the facade, or emit a localized Activity Log entry.
  3. **Redundant permission polling on navigation:** `useCompanyPermissions` ([useCompanyPermissions.ts](../../../apps/databi-client/src/hooks/useCompanyPermissions.ts)) and settings pages re-query `/authorization/permissions` and `/authorization/capabilities` every `30s` and initialize with async `status = 'loading'` on mount even when zero role, policy, or membership mutations occurred anywhere in the system.
- **Objective:** Close all 12 security/facade findings, enforce a **fail-closed compile-time + CI governance architecture** (modeled on Google Zanzibar capability tokens, OpenAI/Anthropic policy manifests, and Muse contract gates), and establish a **Monotonic Authorization Revision Observer** so client permissions stay coherent without constant polling.

## Cross-layer responsibilities

| Concern | FE (`apps/databi-client`) | BE (`apps/databi-server`) | SharedTypes (`packages/sharedtypes`) |
| --- | --- | --- | --- |
| **Endpoint policy & facade coupling** | Gate navigation, cards, buttons, and inline editors consistently via `useCompanyPermissions()` (`hasPermission`) matching the exact BE policy; never rely on UI hiding for security. | Declare `{ authz, audit }` on every route in `ENDPOINT_GOVERNANCE_MANIFEST`; mint branded `AuthorizedCompanyScope` / `AuthorizedOrgScope` tokens exclusively inside the authorization facade; require scope tokens at domain service boundaries. | Export canonical `AUTHORIZATION_RESOURCES`, `AUTHORIZATION_ACTIONS`, `EffectivePermission`, and `LOG_ACTION_CODES` tuples as the single source of truth. |
| **Delegation & sibling-`empresa` isolation** | Filter editable permission catalogs by `delegablePermissions`; scope `Usuarios` and `Roles y permisos` controls to authorized capabilities. | Enforce `allowedDelegablePermissions` on **all** role and policy mutations (`createCompanyRole`, `updateCompanyRole`, `updatePolicy`, `restorePolicyRevision`) and `canActorReachCompanyAction` on **all** target companies (`assignments`, `company-users` invitations, `deleteManagedUser`, `listUsers`, `authorizePolicyManagement`). | Keep `AccountCapabilitiesResponse` and `CompanyPermissionsResponse` strictly scoped to the requested company's `organizationId`. |
| **Audited mutations** | Render localized action codes, entity types, and option values via `satisfies` compile-time locks in `src/i18n/es.ts`; enable restore whenever `capabilities.restore === true`. | Execute mutations through `executeAuditedMutation` (awaiting `recordCompanyLog` for mutations, snapshotting `entity.label` before deletes, fanning out org-wide role/policy logs across affected `empresas`, and short-circuiting `0`-delta no-ops). | Export every emitted action code in `LOG_ACTION_CODES` ([loggers.ts](../../../packages/sharedtypes/src/loggers.ts)). |
| **Authorization Revision Observer** | Store `permissionsByCompany`, `capabilitiesByOrg`, and `knownAuthzRevByOrg` synchronously in Redux `authzSlice`; observe `X-Databi-Authz-Rev` in `apiFetch`, `BroadcastChannel('databi:authz')`, and `403` responses to revalidate via *stale-while-revalidate* strictly on revision change. | Increment monotonic `Organization.authzRevision` on every role, policy, membership, user-delete, or company create/delete mutation; emit `X-Databi-Authz-Rev: <orgId>:<rev>` on authenticated responses. | Expose additive optional `authzRevision?: string` (`"<orgId>:<rev>"`) on session, permissions, and capabilities DTOs ([authorization.ts](../../../packages/sharedtypes/src/authorization.ts)). |

## Approved behavior and rules

### 1. Remediation of Verified RBAC & Facade Findings (`VULN-01`–`VULN-12`)

1. **Policy Delegation Parity & Pure RBAC on `company_settings` (`VULN-01` — HIGH, Approved `A2`):**
   - `updatePolicy` and `restorePolicyRevision` MUST call `authorizePolicyManagement(actorId, companyId, lang)` internally (including verifying actor reachability on `companyId`) and compute `delegableSet = allowedDelegablePermissions(actorId, organizationId)` (preventing delegation of any permission the actor is not authorized to delegate, notably `organization:manage_other_companies`).
   - Any grant added or removed relative to the current persisted policy whose `resourceKey:actionKey` is outside `delegableSet` MUST fail with `403`.
   - Per approved decision **`A2`**, `company_settings:*` carries **no special resource lock** on non-`Administrador` roles: remove `LOCKED_RESOURCES = new Set(['company_settings'])` from `roles-y-permisos/page.tsx` so base roles (`Empresario`, `Empleado`, `Analista`) and custom roles behave identically under pure RBAC, filtering `policy.catalog` through `delegablePermissions` (`Administrador` remains fixed/read-only; and per **`A5`**, `INITIAL_GRANTS` keeps `log:read_*` exclusive to `Administrador` by default).
2. **Sibling-`Empresa` Reachability on Invitations, Deletions & User Directory (`VULN-02`, `VULN-03`, `VULN-05`, `VULN-07` — HIGH / MEDIUM):**
   - Holding `organization:manage_users` or `organization:manage_roles` as a single-company `Administrador` grants user/role administration **only within `empresas` the actor is assigned to**, unless the actor also holds `organization:manage_other_companies` (or `isOrganizationOwner` in that `organizationId`).
   - `assertCanCreateCompanyUserInvitation` MUST verify `canActorReachCompanyAction(actorId, organizationId, companyId, 'create')` and reject assigning any role holding permissions outside the actor's delegable ceiling.
   - `deleteManagedUser` MUST verify actor reachability on `scopedCompanyId` AND `canActorReachCompanyAction(actorId, organizationId, assignment.companyId, 'delete')` on **every** company assignment of `targetUserId` (requiring `organization:manage_other_companies` or `isOrganizationOwner` to delete 0-assignment org users).
   - `GET /authorization/users` MUST verify caller reachability on `query.companyId` and `query.excludeCompanyId`, and filter returned `memberships[]` to companies reachable by `actorId`.
   - `GET /authorization/users/:userId/memberships` MUST verify that `:userId` belongs to `allowedOrgIds` even when `query.companyId` is omitted (returning `404` otherwise).
3. **Zero-Role Protection on Global Catalogs & Demo Endpoints (`VULN-04`, `VULN-12b` — HIGH / LOW):**
   - `POST /geo/sync` and `POST /geo/codigos-postales/sync` MUST require `CRON_SECRET` Bearer authentication (fail-closed `503`/`401`) and replace non-transactional pre-fetch `deleteMany({})` with post-validation transactional/bulk-upsert writes.
   - Legacy demo routes (`GET /items`, `GET /items/:id`, `POST /demo-object`) MUST be removed or disabled when `NODE_ENV === 'production'`.
4. **Catalog Permission Enforcement, Resource Coupling & UI Parity (`VULN-06`, `VULN-08`, `VULN-09`, `VULN-10`, `VULN-11`, `VULN-12a/c`):**
   - `data_viewer:download` MUST be enforced alongside `data_viewer:read` (and `virtual_parameter:read`) on `GET /table-data/:externalDbId/:tableName/parameter-template` and `all-params-template`, and mirrored in FE download controls.
   - `getSyncRunDetail` and `prepareTableRetry` MUST filter `SyncRun` by `{ _id: runId, externalDbId: params.id, companyId }`.
   - When `companyId` / `activeCompanyId` is provided to `GET /authorization/capabilities` or `POST /companies`, capabilities and company creation MUST be evaluated strictly against that company's `organizationId` without falling back to the user's personal `ownedExists` organization.
   - Report Excel/PDF exports MUST enforce `report:export` and emit `report.export.completed` on the Server; `POST /reports/:reportKey/run` MUST serve bounded/paginated view payloads rather than unpaginated full-table dumps.
   - `GET /companies/:companyId/external-dbs` MUST accept `anyOf(report:read, data_viewer:read, data_source:read, virtual_parameter:read)`; `POST /external-dbs` MUST link `$addToSet: { externalDbs: created._id }` on `Company`; **every parameter-value mutation on existing records (`A3`)** — `RowDetailModal` single-row updates (`PATCH .../params`, `PATCH .../virtual-params`), `ColumnPopulationModal` cell/batch updates (`PATCH .../virtual-params/:parameterId`, `POST .../bulk`), and single/full-table Excel uploads (`POST /virtual-params/:id/upload`, `POST /virtual-params/upload-all/:externalDbId/:tableName`) — MUST uniformly require **`allOf(data_viewer:update, virtual_parameter:update)`** on both BE and FE; pending user invitations (`PendingCompanyInvitation`, **`A4`**) MUST be surfaced in `Usuarios` and revocable via `DELETE /authorization/invitations/:invitationId` (`canActorReachCompanyAction(..., 'delete')`, logging `managed_user.invitation.revoked`); `/view-preferences` MUST use `companyAuthorizationFacade` (`data_viewer:read` for `table`, `report:read` for `report`); `GET /external-dbs/pingByDbURL` MUST accept `anyOf(data_source:create, data_source:update)`; and `centro-de-ajustes`, `fuentes-de-datos`, `DataSourceModal`, `parametros`, and `Reportes` nav MUST gate actions with `useCompanyPermissions()`.

### 2. Fail-Closed Auditable Governance Architecture (Anthropic / OpenAI / Google / Muse Standard)

To guarantee that no future endpoint, domain service, or UI feature can bypass `roles-facade` or omit Activity Logger coverage silently, the monorepo enforces **four coupled layers**:

1. **Layer 1 — Declarative Endpoint Governance Manifest (`defineEndpoint` / `ENDPOINT_GOVERNANCE_MANIFEST`):**
   - Every HTTP route across `apps/databi-server/routes/**` MUST register an explicit descriptor with two mandatory fields (TypeScript rejects omitting either):
     - **`authz`:**
       - `{ kind: 'company', requirement: CompanyPermissionRequirement, resolveTarget: TargetResolver }` (delegating to `companyAuthorizationFacade.authorize` with `ownedResources` whenever any resource ID appears in `params`, `query`, or `body`), OR
       - `{ kind: 'organization', action: OrganizationAction, requireCompanyReachability: boolean }`, OR
       - `{ kind: 'authenticated_self' }` (strictly own account profile `/auth/account`, `/auth/change-password`, or static ISO `/countries`), OR
       - `{ kind: 'cron_secret' }` (fail-closed `CRON_SECRET` Bearer verification), OR
       - `{ kind: 'public', reason: 'oauth_handshake' | 'local_login_or_signup' | 'token_consumption' | 'public_geo_read' }`.
       - Bare `requireAuth`-only tenant or mutation routes are **banned**.
     - **`audit`:**
       - `{ mode: 'committed_mutation', category: LogCategory, actionCodes: readonly [LogActionCode, ...LogActionCode[]] }` (awaited MongoDB persistence before HTTP response), OR
       - `{ mode: 'low_latency_telemetry', category: 'advanced_activity' | 'reports', actionCodes: readonly [LogActionCode, ...LogActionCode[]] }`, OR
       - `{ mode: 'exempt', reason: 'read_only_query' | 'session_bootstrap_or_refresh' | 'per_user_ui_preference' | 'public_auth_challenge' | 'cron_catalog_seed' }`.
2. **Layer 2 — Capability-Token Domain Facade (`AuthorizedCompanyScope` / `AuthorizedOrgScope`):**
   - Following Google Zanzibar's *Capability-Based Security* model, `companyAuthorizationFacade.authorize(...)` returns an opaque branded object (`declare const AUTHORIZED_SCOPE_BRAND: unique symbol; type AuthorizedCompanyScope = Readonly<{ [AUTHORIZED_SCOPE_BRAND]: true; actorId: string; companyId: string; organizationId: string }>`).
   - Mutating and tenant-sensitive domain service functions accept `scope: AuthorizedCompanyScope` (instead of raw `companyId: string`), making it a **compile-time TypeScript error** for any controller, background job, or sibling service to invoke a domain mutation without first passing through the authorization facade and `ownedResources` cross-reference validation.
3. **Layer 3 — Coupled Mutation & Pre-Delete Snapshot Executor (`executeAuditedMutation`):**
   - Mutating domain services run inside `executeAuditedMutation(scope, auditSpec, async (ctx) => ...)`, which:
     1. Enforces transactional coupling for `data` mutations (`withCompanyLog`) and **genuinely awaited** `recordCompanyLog` writes for administrative/configuration mutations (eliminating the `setImmediate` race).
     2. Requires `entity.label` (snapshotted *before* any `findByIdAndDelete` / `deleteMany`) so deleted users, roles, sources, templates, and companies preserve encrypted human-readable labels in current and historical logs.
     3. Automatically fans out `organizationId`-wide mutations (`company_role.*`, `authorization.policy.*`, `company.deleted`) to all active `empresas` in the `Compañía` and suppresses `0`-delta no-op events.
     4. Types `changes[].field` against `ALLOWED_FIELDS[entityType]` so sanitizer drops like `'category'` vs `'categories'` fail `tsc --noEmit` immediately.
4. **Layer 4 — Automated CI Router & Spec Governance Gate (`tests/endpointGovernance.test.ts` + Workflow Skills):**
   - Databi Server CI runs `test:governance` in the dedicated **Validate endpoint governance manifest** step, before running the server unit and integration suites. The default server `test` command also runs both. A missing or orphaned manifest entry in the API router fails `verify` and prevents the production deploy job from running.
   - An automated server test mounts the Express router tree in CI and asserts:
     1. **100% route registration:** Every `(METHOD, fullPath)` mounted on `app` has a matching entry in `ENDPOINT_GOVERNANCE_MANIFEST` with valid `authz` and `audit` policies.
     2. **Zero dead catalog permissions:** Every `resource:action` in `AUTHORIZATION_CATALOG` is referenced by at least one route/service policy check (catching dead permissions like `data_viewer:download`).
     3. **100% logger contract & i18n parity:** Every `actionCode` declared in `ENDPOINT_GOVERNANCE_MANIFEST` exists in `LOG_ACTION_CODES` (`packages/sharedtypes`), `ENTITY_TYPE_BY_ACTION_PREFIX` & `ALLOWED_FIELDS` (`apps/databi-server/services/logService.ts`), `LOG_ENTITY_TYPE_LABELS` (`apps/databi-server/i18n/es.ts`), and `activityRecords.actionCodes` (`apps/databi-client/src/i18n/es.ts`).
   - Both `spec-generator` and `spec-implementer` mandate an **Authorization, Facade & Activity Logger Decision Table** on every new or modified endpoint/action before code is written.

### 3. Monotonic Authorization Revision Observer Pattern (Eliminating Constant Permission Reloads)

To eliminate repetitive `30s` `/authorization/permissions` and `/authorization/capabilities` reloads during dashboard navigation while reacting immediately when roles, policies, or memberships actually change:

1. **Monotonic Server Revision (`Organization.authzRevision`):**
   - Persist `authzRevision: number` (initialized to `1`) on `Organization`.
   - Every operation that alters effective permissions anywhere in the `Compañía` — `createCompanyRole`, `updateCompanyRole`, `deleteCompanyRole`, `updatePolicy` (when `changes.length > 0`), `restorePolicyRevision`, `assignCompanyUsers`, `setCompanyAssignment`, `removeCompanyAssignment`, `acceptCompanyInvitation`, `deleteManagedUser`, `createCompany`, and `deleteCompany` — atomically increments `Organization.authzRevision` (`$inc: { authzRevision: 1 }`).
2. **Zero-Cost Piggybacked Response Header (`X-Databi-Authz-Rev`):**
   - When handling authenticated `/backend/*` requests, the Server attaches header **`X-Databi-Authz-Rev: <organizationId>:<authzRevision>`** (sourced from a short `1–2s` per-isolate memory cache invalidated synchronously on local mutations, or piggybacked onto `requireAuth`'s parallelized lookup so it adds `0` sequential DB latency).
   - `GET /auth/session`, `GET /authorization/permissions`, and `GET /authorization/capabilities` also include `authzRevision: "<organizationId>:<authzRevision>"` in their JSON response body.
3. **Client Synchronous Store + Multi-Channel Observer (`authzSlice` + `apiFetch` + `BroadcastChannel`):**
   - Client stores `permissionsByCompany[companyId]`, `capabilitiesByOrg[orgId]`, `rolesByCompany[companyId]`, and `knownAuthzRevByOrg[orgId]` in Redux `authzSlice` (with a `15 min` safety fallback TTL, purged synchronously on logout or user change).
   - Navigating across `(dashboard)` pages reads permissions **synchronously on Frame 1 (`0ms`, `0` HTTP calls, `0` spinner flashes)** whenever `knownAuthzRevByOrg[orgId]` is populated and within the `15 min` safety window.
   - **Observer triggers (the ONLY moments permissions re-fetch):**
     1. **Header mismatch on any API call:** `apiFetch` reads `res.headers.get('x-databi-authz-rev')`; if `<orgId>` matches and `<rev> !== knownAuthzRevByOrg[orgId]`, it dispatches a non-blocking *stale-while-revalidate* refresh of active permissions/capabilities/roles.
     2. **Local authz mutation & cross-tab sync:** Completing any role, policy, user, or company mutation locally updates `knownAuthzRevByOrg` and broadcasts `{ orgId, rev }` over `BroadcastChannel('databi:authz')` so all open tabs of the user revalidate in `< 50ms`.
     3. **Tab resume after idle (`> 5 min`) or HTTP `403`:** Returning to a backgrounded tab after `> 5 min` or receiving any `403` triggers immediate background revalidation.

## Authorization, privacy, and errors

- No new user-facing permission keys are invented; existing `AUTHORIZATION_RESOURCES` and `AUTHORIZATION_ACTIONS` in [authorization.ts](../../../packages/sharedtypes/src/authorization.ts) (including `data_viewer:download`, `report:export`, `organization:manage_other_companies`, `organization:manage_users`, and `organization:manage_roles`) are enforced consistently across routes, facades, services, and UI gates.
- `X-Databi-Authz-Rev` exposes only the opaque `<organizationId>:<integer>` revision counter to an already-authenticated member of that organization — never permission bitmasks, role keys, or cross-tenant identifiers.
- Denials return `403` (`ERR_COMPANY_ACCESS_DENIED`) or `404` when hiding cross-organization resource existence (`listUserMembershipOptions`).

## Acceptance criteria

- [ ] `VULN-01`–`VULN-04` (High) have automated negative security tests proving: (a) non-owner `Administrador` / `manage_roles` actors cannot grant or restore `organization:manage_other_companies` via `PUT /authorization/policy` or `POST /authorization/policy/:revision/restore`; (b) single-`empresa` admins cannot invite users into or delete users belonging to unauthorized sibling `empresas`; and (c) 0-role authenticated users receive `401`/`403` on `POST /geo/sync` and `POST /geo/codigos-postales/sync`.
- [ ] `VULN-05`–`VULN-12` (Medium/Low) pass automated BE + FE tests confirming `data_viewer:download` enforcement on `.xlsx` template downloads, `externalDbId`-bound `SyncRun` detail/retry, privacy-filtered `GET /authorization/users` `memberships[]`, organization-scoped `capabilities` / `POST /companies`, `report:export` server enforcement, `companyAuthorizationFacade` on `/view-preferences`, and matching `useCompanyPermissions()` UI gates across `Fuentes de datos`, `Parámetros`, `Centro de ajustes`, and `Reportes`.
- [ ] `apps/databi-server/tests/endpointGovernance.test.ts` passes in CI, verifying 100% Express route coverage in `ENDPOINT_GOVERNANCE_MANIFEST`, `0` unenforced `AUTHORIZATION_CATALOG` permissions, branded `AuthorizedCompanyScope` tokens at mutating service boundaries, and 100% `LOG_ACTION_CODES` / `ALLOWED_FIELDS` / `es.ts` parity.
- [ ] Navigating across 6+ `(dashboard)` routes when `X-Databi-Authz-Rev` is unchanged triggers **`0` redundant `GET /authorization/permissions` or `GET /authorization/capabilities` requests** and **`0` Frame-1 permission spinner flashes**, while mutating a role or policy updates active permissions on the very next API response and across sibling tabs via `BroadcastChannel('databi:authz')`.

## Dependencies and ownership

- [Access, authentication, and companies](../2026-11-28-Acceso-y-empresas/requerimientos.md) — tenant database isolation, session lifecycle, and `Organization` / `Company` ownership model.
- [Access, users, roles, and permissions UI homogenization](../2026-12-25-users-roles-permissions-ui-homogenization/requerimientos.md) — `Usuarios` and `Roles y permisos` UI workflows and role rules.
- [Activity logs](../2026-11-28-Loggers/requerimientos.md) — audit event persistence, encryption, projection, and retention rules.
- [Frontend performance and fluidity](../2026-12-25-frontend-performance-and-fluidity/requerimientos.md) — client Redux `authzSlice`, `peekScopedCached`, and Frame-1 render SLOs (`F-47`).
- [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) & [Reports](../2026-11-28-Reportes/requerimientos.md) — `data_viewer:download` and `report:export` consumer surfaces.

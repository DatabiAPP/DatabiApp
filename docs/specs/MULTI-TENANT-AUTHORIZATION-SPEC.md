# Databi Multi-Tenant Authorization Specification

**Version:** 0.10 (Draft)  
**Status:** V1 scope includes account provisioning, company role assignments and editing the role matrix in Databi  
**Consumers:** `DATABI-Server`, `DATABI-Client`, `databi-sharedtypes`

## 1. Objective and scope

Databi MUST authorize tenant operations by **user, company, resource and action**. In this specification, a tenant is an existing `Company`, identified by `companyId`. Do not introduce a parallel `Organization` model or use a `Business` or `ExternalDb` as a tenant.

V1 uses company-level RBAC with an internal MongoDB-backed Policy Decision Point (PDP). A role grants access across its assigned company, not across the user's other companies. Creator-based restrictions, ReBAC and finer access by business, project or data source are out of scope. Verifying that a resource belongs to the target company is mandatory tenant isolation, not an optional ownership rule.

## 2. Existing Databi context

| Layer | Current baseline | V1 responsibility |
|---|---|---|
| [Server](../..) | Express/TypeScript, Mongoose, cookie-backed authentication; [`requireAuth`](../../middlewares/requireAuth.ts) attaches `req.authSession`. Existing [authorization helpers](../../utils/authorizationUtils.ts) check company membership. | Authoritatively resolve tenant ownership, enforce the PDP decision and scope data access to that tenant. Reuse the current login mechanisms; do not introduce a new token per company. |
| [Client](https://github.com/IKxvxn/DATABI-Client) | Next.js/React and Redux; [`authSlice.ts`](https://github.com/IKxvxn/DATABI-Client/blob/master/src/store/authSlice.ts) tracks `selectedCompanyId`. | Request and render effective capabilities for the selected company. Client state is not a security boundary. |
| [Shared types](https://github.com/IKxvxn/databi-sharedtypes) | [`auth.ts`](https://github.com/IKxvxn/databi-sharedtypes/blob/main/src/auth.ts) exposes the session contract, including `companyIds`. | Share resource/action identifiers and capability DTOs. Do not ship the policy matrix, MongoDB models or decision logic in this package. |

## 3. Policy model and initial V1 grants

The PDP owns role assignments and permission grants. Store one assignment `{ userId, companyId, roleKey }` per user/company pair in V1, with a unique compound index on `{ userId, companyId }`, not on `userId` alone. A single account can be `employee` in multiple companies or hold different roles in different companies. Reuse the same role keys for every company: `admin` (Admin), `client` (Empresario), `employee` (Empleado). Store the grants independently of business models. Changes to grants for an existing resource/action MUST take effect at runtime without a code deployment; adding a new application operation still requires an explicit route mapping.

The table below is the initial policy, not a hardcoded authorization matrix. Role-specific examples describe that initial policy.

| Resource | `admin` | `client` | `employee` |
|---|---|---|---|
| `report` | `read`, `run`, `export` | `read`, `run`, `export` | `read`, `run`, `export` |
| `report_template` | `read`, `create`, `update`, `delete` | Same | Same |
| `report_snapshot` | `read`, `create`, `download`, `delete` | Same | Same |
| `data_viewer` | `read`, `download`, `update` | Same | Same |
| `virtual_parameter` | `read`, `create`, `update`, `delete` | `read`, `create` | None |
| `data_source` | Read and configure sources/tables; start manual sync and read progress | Same | None |
| `company_settings` | `read`, `update`, `manage`, `delete` | `read`, `update` | `read` |
| `company_membership` | Assign, change and revoke company roles for existing users | None | None |

- No assignment or no matching grant means deny. The tenant `admin` role is always scoped to its assigned company. A platform owner with `memberships:manage:any_company` may assign it to any existing account in the selected company; this does not grant platform capabilities or access to other companies. Platform provisioning authority is separate from tenant permissions. Do not grant platform privileges from `User.roles`, tenant roles, or client session claims.
- For `company_settings`, `client` (Empresario) can read/update the company profile, `employee` can read it only, and `analyst` receives no company-profile grant. The `admin` role retains its company-scoped settings and management grants.
- Map permissions by operation, not by HTTP method: a report execution can be `POST` without granting `create`. In [`reportRoutes.ts`](../../routes/reportRoutes.ts), the catalog maps to `read`, report execution and comparison-year lookup to `run`, and `export` / `export-file` to `export`. Report templates and snapshots do not inherit `report:export` automatically.
- Templates and snapshots are available to all three roles only for reports and sources associated with the active company. Lists MUST query only that company; instance operations MUST reject mismatched company, report/source or template references. `read` covers listing and retrieving metadata; snapshot file download is a separate action. Grant only actions implemented by Databi; do not add snapshot editing.
- All three roles can read, download and edit table data in the active company. `data_viewer:update` changes table data, not source/table configuration. Viewer and report workflows may retrieve the source metadata they need for an authorized operation without granting access to the data-source management surface.
- `virtual_parameter:read` gives `client` access to parameters across the selected company, including parameters created by others. Excel import in [`virtualParamRoutes.ts`](../../routes/virtualParamRoutes.ts) follows the parameter permissions: `admin` can import new and existing parameters; `client` can import only when the operation creates new parameters and does not populate, overwrite or otherwise modify an existing one; `employee` cannot import. A mixed import requires both grants and MUST be rejected without partial writes if either grant is absent. Do not grant a create-only importer access to an existing upload endpoint unless that endpoint can enforce create-only behavior. Server-side use of parameters for an authorized report does not imply permission to list or edit those parameters.

### 3.1 Updating the role matrix

- Keep the active version in MongoDB as explicit grants `{ roleKey, resourceKey, actionKey }`, separate from company role assignments. A grant change applies to that role in every company; it does not change anyone's assigned role or grant access to another company.
- Expose the active matrix and revision history through authenticated server endpoints for **Matriz de permisos**. Require a dedicated Databi platform capability for all reads, edits and restores. A tenant `admin` assignment alone is not sufficient. The capability is managed separately and cannot be granted by editing this matrix.
- Validate role keys and registered, editable resource/action pairs on the server. Reject a save based on a stale revision so concurrent edits cannot overwrite each other. Activate each accepted revision atomically and audit the actor, timestamp and changes. Restoring a prior revision uses the same validation and creates a new audited revision. A rejected save or restore leaves the active policy unchanged. Do not require manual MongoDB edits, code changes or a deploy. Startup may seed the initial policy when none exists, but MUST NOT overwrite the active matrix.
- The PDP and the capabilities endpoint MUST use the same active policy. An activated change affects the next protected request and the next capabilities fetch, including for existing sessions. Do not hardcode role-to-action rules in route handlers, shared types or UI components.
- The editor modifies only grants for existing roles and registered actions. Tenant isolation, platform capabilities, company administration and membership rules are not editable in this screen; protected grants MUST be read-only and rejected if modified through the API. Adding a new application operation still requires an explicit route mapping.

## 4. Server enforcement contract

For each tenant-scoped operation:

1. Authenticate via `requireAuth` and take `userId` from the verified `req.authSession`. Do not use a client-supplied identity, a global `roles` claim or the contents of the cookie as a grant.
2. Resolve a single `companyId`. When a route targets a company directly, use its validated `companyId` or company path ID. For an existing resource, derive its company from persisted ownership, e.g. `VirtualParam → ExternalDb → Company`. For operations with multiple references, all references MUST resolve to the same company. If the request also supplies `companyId`, it MUST match that resolved company. Never silently fall back to another company or use the user's first company.
3. Use a centralized policy enforcement helper or middleware to call the PDP with `{ userId, companyId, resource, action }`. A positive decision requires a current assignment and a matching grant. Apply the same decision path to downloads, route aliases and side-effecting requests.
4. Perform the business operation within the authorized company. Scope queries, writes and tenant database connections using the verified tenant and relevant parent IDs. For create operations, assign ownership from that verified context; do not trust a submitted ownership field. Check authorization before returning tenant data, streaming a file, queuing a job or mutating state.

Use `401` for missing/invalid authentication and `403` for a known authorization denial. An instance lookup constrained to the authorized company may produce `404` without revealing whether that ID exists elsewhere. PDP failure MUST fail closed; return `503` for unavailable policy evaluation, not an empty success or a fallback to membership-only access. Reuse the server error and localization conventions.

The PDP is authoritative for assignments and grants after cutover. Existing helpers can be refactored to resolve ownership, but their membership check alone is not policy enforcement. Public, authenticated non-tenant and background/system routes do not acquire access via a tenant `admin` grant. Changes to cron/system authorization and personal preferences are outside V1.

## 5. Client and shared contract

Proposed endpoint: `GET /api/me/permissions?companyId=<id>`. It MUST authenticate the caller, require a current assignment in that company and return `{ companyId, permissions }`, where `permissions` is a list of typed `{ resource, action }` grants computed by the same PDP as protected routes. The response is private and not cacheable by intermediaries or the browser HTTP cache.

- Use `can(resource, action)` for navigation and controls, not role names. Show no granted controls while the current company's permissions are unknown or unavailable.
- On company switch or logout, discard the previous capabilities and ignore late responses from the old company or session. A stale UI decision never overrides an API denial.
- Select the active company inside the authenticated application, not as a required login step. Restore the last selected company only if it still appears in the authenticated session; otherwise select the first assigned company. Users with no company assignment see a clear no-access state. The top-right selector only switches companies; **Gestión de empresas** provides **Crear empresa** only to users with the platform `companies:create` capability.
- Creating a company is a Databi platform-admin operation, not a permission of the `client`/Empresario tenant role. The creator receives the initial `admin` assignment within the same transaction. An Empresario who needs another company must be explicitly assigned to that company by a Databi admin.
- Retain `AuthSession.user.companyIds` for compatibility with the company picker, but after cutover derive it from current assignments. Update login/session discovery and company listing consistently; an unassigned company must not remain selectable. Existing legacy fields are not an independent authorization source.

### 5.1 Admin options in Databi

Databi MUST provide three localized admin options. They are separate workflows with different authorization scopes:

| UI label | Workflow | Required capability |
|---|---|---|
| **Gestión de Usuarios** | Create a Databi user account with an initial password set by the admin. The user must verify their email before signing in. Creating the account does not assign a company or role. | Platform account-provisioning capability for a Databi operator. This option does not require an active company. |
| **Roles de usuario** | In the active company, select an existing account to assign a role, view current company assignments, or change or revoke an assignment. The same account can be assigned independently in other companies. A platform owner can manage a user's memberships across companies from **Gestión de Usuarios**. | Company membership capabilities for a Databi operator with the tenant `admin` assignment in the active company, or `memberships:manage:any_company` for the platform owner. |
| **Matriz de permisos** | View grants by role and resource/action, toggle editable permissions, review changes and confirm before saving. Show a warning that changes apply across companies. View revision history and restore a previous version. | Dedicated role-matrix administration capability for Databi platform admins. This option does not require an active company. |
| **Gestión de empresas** | In the active company, view or edit the group name and its first business profile: business name, entity type, phone, identification number, province/canton/district and economic activity. Users with platform `companies:create` can also create a company and its first business profile here. | `company_settings:read` to view; `company_settings:update` to edit; `companies:create` to create. `admin` and `client` can edit; `employee` is read-only; `analyst` has no profile access. |

Obtain platform capabilities from the server independently of the company permissions response. Gate navigation and controls by the applicable capability, not by email or client-side role checks. The server MUST authorize every operation even if the client hides the option. **Roles de usuario** and the platform owner's membership modal manage assignments to existing roles; neither edits the permission matrix or grants platform operator privileges.

## 6. Migration, provisioning and rollout

1. Prepare an explicit, reviewed mapping of each existing `(userId, companyId)` to a V1 role. Do not infer roles from the global `User.roles` field: the [current schema](../../models/userModel.ts) defaults it to `admin`. Do not default missing rows to any role.
2. Import the mapping idempotently and report missing, duplicate, conflicting and orphaned assignments. Block cutover until every valid existing pair is reconciled, including changes made between the initial inventory and activation.
3. Inventory all routes in [`routes.ts`](../../routes/routes.ts) and their nested routers. For each, record scope, resource/action, tenant source and expected role access. Both report-template mounts MUST enforce the same policy. Replace multi-company template/snapshot listings with an explicit active-company filter in the API and client; never fall back to listing all assigned companies.
4. Deploy the shared contract, server enforcement and client capabilities in compatible order. Once PDP enforcement is active, an absent assignment denies access. A rollback must not silently restore access via legacy global roles or membership-only checks.
5. Only authorized Databi operators can create companies or provision user accounts. The designated initial Databi admin account is `dylanrodbar99@gmail.com`. Bootstrap its platform operator grant, dedicated role-matrix administration capability, and `memberships:manage:any_company` capability by resolving the verified, existing account to its stable server-side user ID through a trusted provisioning process. The email identifies the account for bootstrap only; do not hardcode it in application code or use an email match as a runtime grant. Provision the creating operator as the new company's first tenant `admin` before the company becomes usable. Platform authority does not grant data access to existing companies without an assignment.
6. User provisioning and company membership are separate operations. An account MUST exist before any role assignment; creating it does not grant company access. Admins can add the same existing account to additional companies without creating new credentials or changing its assignments elsewhere.
   - **Admin-created accounts:** The admin sets an initial password. Reuse existing password validation and hashing. While testing with invented email addresses, skip email verification by default for this admin-only provisioning flow and do not send a verification email. `ADMIN_USER_EMAIL_VERIFICATION_REQUIRED=true` restores verification; when enabled, require a configured mail service before creating the account. Never expose the password in logs or API responses. The public self-registration flow still requires email verification.
   - **Temporary public self-registration:** Keep it available in V1 until it is removed separately. It MUST create only an unassigned account, with no company, business, tenant role or platform grant. Replace the existing owner-registration behavior on the server and remove company/business fields from the public form. Reuse account verification; do not reuse the existing flow that creates a company and its owner together.
7. For an existing company, `admin` retains its scoped company management permissions; `client` can view and edit its company profile, `employee` can view it only, and `analyst` cannot view that profile. Membership changes are limited to the active company for tenant administrators; a holder of `memberships:manage:any_company` can manage memberships in any company. That platform capability may assign tenant `admin` to any existing account, but the role remains scoped to the selected company. Audit assignment changes with actor, target user, company and old/new role. Do not revoke or downgrade the last `admin` of an existing company; enforce this even for concurrent changes. Delegation to Empresa or Empleado is not part of V1.

## 7. Acceptance criteria

- An `employee` assigned to companies A and B can use both with one login, but each request and list returns data only for its authorized company. An `admin` assignment in A never grants access to B.
- A `client` can read and create virtual parameters, including create-only imports, but cannot update/delete existing ones. An `employee` cannot access parameter management or Excel import. An import that would also alter existing parameters fails without writes for `client`.
- All three roles can manage report templates and snapshots and read/download/edit viewer data as specified in the matrix, only in the active company. `employee` cannot configure sources or start/monitor manual sync; `client` and `admin` can.
- Non-operators cannot provision companies or user accounts; Empresa and Empleado cannot manage company memberships. Assigning a nonexistent account or revoking/downgrading the last admin is rejected. Creating a company makes its first admin assignment available before any tenant use.
- After bootstrap, the initial Databi admin can use **Gestión de Usuarios** without selecting a company. The new account has no company access until assigned in **Roles de usuario** or the platform owner's membership modal. The platform owner can assign `admin` to a regular account in a selected company; this does not grant platform authority or alter the user's other memberships. Changing an assignment in one company leaves the user's other assignments untouched, and the last company `admin` cannot be removed or downgraded. Direct API calls without the required capability are denied.
- **Cuenta** shows the authenticated user's profile and a server-provided role for each assigned company; platform capabilities are displayed separately and are never treated as tenant roles. Users can update their own display name, which is reflected in the current session. Password changes require the current password, enforce the active password policy, notify the account email, and revoke prior sessions. Accounts without a local password cannot change one from this page.
- **Gestión de empresas** stores the initial business profile when creating a company and allows editing the group name and first business profile only within the active company. `admin` and `client` can read/edit, `employee` can only read, and `analyst` cannot retrieve profile data through the UI or API. Company-list responses used by the switcher expose only company identifiers and names.
- Admin-created accounts are active immediately while `ADMIN_USER_EMAIL_VERIFICATION_REQUIRED` is unset or `false`, have no automatic company membership, and receive no verification email. With the flag `true`, they remain pending until email verification. Public self-registration always requires verification and creates an account only: it never creates a company or business or assigns tenant roles or platform privileges.
- Requests without a valid session, without a current assignment or with conflicting tenant references never reach protected side effects. PDP errors do not fall back to legacy checks.
- Revoking an assignment or deleting a grant blocks the next protected request using the same login cookie. A policy edit for a registered action does not require redeploying server or client.
- A Databi platform admin can remove `report:export` from `employee` in **Matriz de permisos** without selecting a company. The save blocks export in every assigned company on the next protected request and removes the capability on the next fetch, without changing role assignments, removing `report:run` or affecting other roles. Restoring the previous policy from the UI restores the grant without a deploy and records a new revision.
- A tenant `admin` without the platform capability cannot open the editor or call its API. Invalid changes to protected grants and saves based on a stale revision leave the active policy unchanged.
- The client never renders company A's permissions for company B, including when a response arrives late. Direct API calls always enforce the same rule regardless of which controls were visible.

Unclassified actions do not receive implicit permissions. Resolve the route inventory before activating V1 enforcement on affected routes, including which Excel paths can enforce create-only imports and which source metadata is required by report and viewer flows.

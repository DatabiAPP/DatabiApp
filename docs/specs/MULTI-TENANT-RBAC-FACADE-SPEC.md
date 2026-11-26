# DATABI Multi-Tenant RBAC Facade Specification

**Status:** Implemented; the initial rollout used SharedTypes `0.0.114`. The current shared package is `0.0.119`.  
**Scope:** Server facade and protected company-route migration, Client permission-state alignment, and SharedTypes contract.  
**Applies to:** DATABI Server, Client, and SharedTypes  
**Related:** [Multi-Tenant Authorization Specification](./MULTI-TENANT-AUTHORIZATION-SPEC.md)

The Server facade now backs company-permission middleware and the effective-permissions endpoint. Existing company-scoped route handlers use the verified company context for scope-sensitive work; report snapshot creation requires both report execution and snapshot creation grants. Client permission state is scoped to the user, company, and session expiry. SharedTypes marks effective grants as read-only, and version `0.0.119` is consumed by Server and Client.

## 1. Objective

Use the GoF Facade pattern to give Server consumers one small, typed interface for company authorization. Today, [authorization middleware](../../middlewares/authorization.ts) coordinates tenant resolution and permission checks, while the [authorization service](../../services/authorizationService.ts) evaluates grants and computes effective permissions. Consumers should be able to declare **which operation** is being authorized and **what it targets**, without having to coordinate ownership, assignments, and active policy themselves.

A tenant is an existing DATABI company. This is a refactor of how authorization is consumed, not a redesign of who has access. Keep the current company assignments, editable role matrix, platform capabilities, API contracts, and audit history. A new tenant model, subscription or feature-flag enforcement, provider migrations, cross-request authorization caching, and changes to onboarding are out of scope for this migration.

## 2. Responsibilities and dependency direction

```text
Express route / permissions controller
    -> CompanyAuthorizationFacade
        -> Tenant and resource ownership resolution
        -> Existing assignment and active-policy evaluation

Authorized route -> company-scoped business service and data access
Permission matrix -> existing platform-authorized policy administration and audit
```

- **Routes and middleware** authenticate the request, validate input, and declare the target and required permission. They map facade outcomes to existing localized HTTP errors. Controllers consume the verified company context rather than selecting a company independently from the request.
- **The facade** coordinates ownership resolution and policy evaluation. It does not handle Express requests, implement report workflows, maintain its own role rules, or write policy revisions.
- **Subsystems** own lookup and policy logic and do not depend on the facade. Policy administration, membership hierarchy, and safeguards such as last-admin protection remain in their existing services. Reuse existing modules; this design does not require a new class per subsystem.
- **SharedTypes** continues to expose permission identifiers and response DTOs through the [existing authorization contract](https://github.com/IKxvxn/databi-sharedtypes/blob/main/src/authorization.ts). The facade, ownership resolution, and policy evaluation stay on the Server. The Client does not import the facade.

Routes and controllers do not depend on where ownership, assignments, or grants are stored. A future move from shared storage keyed by `companyId` to per-company databases, or to an external identity or authorization provider such as Auth0 or Keycloak, should change the corresponding subsystem behind the facade, not every authorization caller. Such a migration must still preserve verified company scope and policy freshness; a provider's global role claim is not a DATABI company assignment.

Keep the facade small and operation-oriented. Do not add a method for each screen or build a general-purpose `hasRole('ADMIN')` shortcut: the assigned role is an input to the editable policy, not the permission to perform an operation. If a domain needs additional access checks, compose the core facade from a domain-specific entry point (for example, `BillingAccessFacade`) rather than mixing billing, reports, and project rules into one facade.

The facade is a simpler interface, **not a security boundary by itself**. Internal subsystems can still be used directly, for example to test policy evaluation. Protected operations, including route aliases and non-HTTP callers if migrated later, must still enforce authorization and scope data access to the verified tenant. A direct lookup or membership check alone is not sufficient.

## 3. Proposed Server contract

The following interface illustrates the public shape, not a new HTTP API. `EffectivePermission` and `CompanyPermissionsResponse` are existing shared types; `PlatformCapability` is not part of this company-scoped contract.

```ts
type OwnedReference =
  | { kind: 'externalDb'; id: string }
  | { kind: 'reportTemplate'; id: string }
  | { kind: 'reportSnapshot'; id: string }
  | { kind: 'virtualParameter'; id: string };

type CompanyTarget =
  | { kind: 'company'; companyId: string }
  | {
      kind: 'ownedResources';
      references: readonly [OwnedReference, ...OwnedReference[]];
      requestedCompanyId?: string;
    };

type PermissionRequirement =
  | { kind: 'one'; permission: EffectivePermission }
  | { kind: 'anyOf'; permissions: readonly [EffectivePermission, ...EffectivePermission[]] }
  | { kind: 'allOf'; permissions: readonly [EffectivePermission, ...EffectivePermission[]] };

type AuthorizedCompanyContext = Readonly<{ companyId: string }>;

interface CompanyAuthorizationFacade {
  authorize(input: {
    actorId: string;
    target: CompanyTarget;
    requirement: PermissionRequirement;
  }): Promise<AuthorizedCompanyContext>;

  getEffectivePermissions(input: {
    actorId: string;
    companyId: string;
  }): Promise<CompanyPermissionsResponse>;
}
```

`authorize` returns context only after a successful decision. It reports missing or conflicting ownership, denied permissions, and unavailable dependencies as distinct failures. Adapters preserve existing route response formats and localization; errors must not become empty successes, silent fallbacks, or grants. Validate each resource/action pair against the Server catalog; the shared types alone do not guarantee that a pair is registered. `anyOf` preserves routes that intentionally accept alternative permissions. `allOf` requires every listed permission and evaluates them against the same active assignment and policy snapshot.

`getEffectivePermissions` requires access to the requested company and delegates to the same assignment and active-policy logic as `authorize`. It preserves the existing endpoint and `{ companyId, permissions }` response shape. A member with no grants is different from a failed lookup or a caller with no assignment.

For example, the adapter for running a report declares the permission and its source rather than checking a role name:

```ts
const { companyId } = await companyAuthorizationFacade.authorize({
  actorId,
  target: {
    kind: 'ownedResources',
    references: [{ kind: 'externalDb', id: externalDbId }],
    requestedCompanyId,
  },
  requirement: { kind: 'one', permission: { resource: 'report', action: 'run' } },
});
```

Here `actorId` comes from the authenticated session, and the IDs come from validated request input. The report handler uses the returned `companyId`, not `requestedCompanyId`.

## 4. Authorization flow

1. **Authenticate and validate.** Derive `actorId` from the verified Server session, not the body, query, Client state, or a stale role claim. Choose the target kind from the route's operation. A company-level list may use a validated company ID; an instance or source-backed operation must use its relevant ownership references.
2. **Resolve the tenant.** Resolve each relevant reference from persisted ownership (for example, data source to company). If a route accepts a template and a source, both must resolve to the same company; any supplied company ID must agree. Missing, malformed, or mismatched references must not fall back to the UI-selected company or the user's first company. A company match does not replace business checks that a template, snapshot, report, or source are valid in combination.
3. **Evaluate the policy.** Use the actor's current active assignment for that company, the assigned role, and the active policy revision. Missing assignment, inactive role, or missing grant means deny. Resolution or policy failures stop the request before protected work; do not fall back to cookie claims, legacy membership fields, or hard-coded default grants.
4. **Enforce the result.** Use the verified company to scope queries, writes, file access, and tenant data connections. Authorize before returning protected data or triggering side effects. For creates, set ownership from verified context. Do not expose another company's data or ownership details in denial responses.

### 4.1 Tenant context signals

The facade resolves the company from a typed target, not from an Express request. If a future HTTP adapter derives a company candidate from a subdomain, header, or verified token claim, it must map that value to an existing DATABI company through server-controlled configuration or lookup and pass it as a candidate, not an authorization decision. For an owned-resource operation, any such candidate must agree with persisted ownership; conflicting applicable signals are rejected, not resolved by precedence. A verified token may establish identity, but neither a token claim nor a header establishes current membership or grants. This migration adds no new tenant signals.

### 4.2 Future subscription and feature gates

If a later domain requires subscription status or plan-based features, its access entry point can give callers one operation check by combining the company RBAC decision with those domain checks. Evaluate applicable gates only for the verified company. A valid grant, an active subscription where required, and an enabled required feature must all pass; neither a plan nor a feature flag can grant missing RBAC permissions. Distinguish a known business denial from an unavailable dependency, and stop protected work in both cases. Keep these rules outside the role matrix. If the Client needs to reflect those gates, specify that contract separately rather than silently changing the meaning of `{ companyId, permissions }`.

## 5. Reports as the first consumer

[Report routes](../../routes/reportRoutes.ts), [template and snapshot routes](../../routes/reportTemplateRoutes.ts), and the [ReportViewer](https://github.com/IKxvxn/DATABI-Client/blob/master/src/components/reports/ReportViewer.tsx) are the first migration slice.

| Operation | Required grant | Notes |
|---|---|---|
| Read report catalog | `report:read` | Scope to the requested company or verified source. |
| Run a report or load comparison years | `report:run` | The interactive viewer uses `/run`. Preserve full results where required for local transforms. |
| Export or print | `report:export` | Running a report does not authorize calling an export endpoint. |
| Create a template | `report_template:create` | Resolve company from the source used by the template. Update and delete keep their own grants. |
| Save a report snapshot | `report_snapshot:create` | Validate the source and any referenced template. In the viewer, saving also requires `report:run` because that workflow runs the report. |
| Read saved-report metadata | `report_snapshot:read` | Reading metadata does not grant file access. |
| Download or preview a saved file | `report_snapshot:download` | The current preview uses the download endpoint. |

The Client continues to derive enabled controls from the selected company's effective grants, not from role names. Unavailable or not-yet-loaded permissions do not enable protected actions. On a company or session change, discard old grants and ignore late responses for the previous selection. A stale UI state never overrides an API denial.

For example, with the default matrix an Analista can run reports but cannot create templates or save snapshots. If a platform operator grants `report_template:create` to Analista, that action becomes available after the next successful permissions fetch and is allowed by the Server for users assigned that role in their respective companies. It does not grant snapshot creation, export, or access to any company where the user has no assignment.

## 6. Policy and platform compatibility

- The same account can hold different roles in different companies. Policy grants apply to a role across all companies where that role is assigned; editing a grant does not change any assignments.
- The permission matrix remains editable for Analista wherever the grant is normally editable. Do not add role-name exceptions to routes, the facade, or Client controls. Preserve existing protected grants and server-side matrix validation.
- Platform capabilities such as `policy:manage` and `users:manage` remain separate from tenant roles and are not granted by the matrix. Preserve existing authorization for policy edits and restores, revision checks, and policy and assignment audits.
- An accepted policy change or assignment revocation affects the next protected request and next permissions fetch, without a new login or deployment. No new cross-request decision cache is introduced.

### 6.1 Performance without stale grants

Reuse ownership lookups for identical references within one decision. For an `anyOf` or `allOf` requirement, load the current assignment, active role, and active policy once for the verified actor/company and evaluate all alternatives or required grants against that same policy revision. Do not retain authorization decisions in a singleton, shared memory cache, or JWT. A new request must still observe current policy and assignments. Measure lookup count and latency on representative report requests before proposing any wider cache; a future cache would require a separate design that preserves tenant isolation and the next-request revocation guarantee.

## 7. Migration

1. Record the current permissions, target resolution, and tenant scoping for the initial report routes, including alternate mounts and snapshot file access. Add regression coverage for behavior that must remain unchanged.
2. Implement the facade over existing resolution and policy components. Keep route middleware declarative, adapt the effective-permissions endpoint to the same decision path, and make authorized context available to handlers. Do not introduce a parallel source of grants.
3. Migrate reports, templates, and snapshots first. Then migrate remaining company-scoped consumers route by route with their existing permission requirements and response contracts. Keep old adapters until callers are migrated; remove duplicate orchestration, not still-needed subsystem APIs.
4. A rollback may restore the previous implementation path, but must not restore membership-only authorization, bypass tenant scoping, or discard active policy revisions.

## 8. Acceptance criteria

| Scenario | Required result |
|---|---|
| Facade orchestration | Unit tests verify that unresolved or conflicting ownership never reaches policy evaluation and that a successful decision returns only the verified company. An unavailable dependency does not produce a grant. |
| Different roles in two companies | With one session, a user assigned Empleado in A and Analista in B can run reports in both under the default policy but can create templates only in A. B never inherits A's grants. |
| Cross-company resource references | Integration tests use an A-scoped request with a B-owned source, template, or snapshot, and include a mixed-owner create. The request does not return protected data, stream a file, or write a record. |
| Tenant context is not authority | An explicit company candidate that conflicts with persisted ownership is rejected, even if the actor has valid grants in both companies. Stale company or role claims do not replace the current assignment. |
| `anyOf` and `allOf` evaluation and freshness | Alternatives or required grants use one load of the assignment, role, and active policy for that decision. A subsequent request re-evaluates against the current assignment and policy rather than reusing the prior allow. |
| Reports and aliases | Direct API tests verify that `report:run` does not enable export; snapshot metadata access does not enable file download; and every supported route mount enforces the same grant and ownership rules. |
| Matrix edit and restore | Grant template creation to Analista and verify the next permissions fetch and protected request with the same session. Restore the prior policy and verify both deny creation again and the restore creates a new audited revision. No unrelated grant changes. |
| Revocation and platform separation | Revoking a company assignment stops the next request for that company on the same session, without changing access elsewhere. A tenant role alone cannot manage the platform permission matrix. |
| Client controls | Client tests verify that action controls track fetched grants, including after a company switch with a late response from the previous company. A disabled control is not relied on for Server enforcement. |


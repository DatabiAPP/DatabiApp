# Requirements: Application security remediation

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Scope

Protect tenant data, report artifacts, account sessions, connector credentials and operational records. Actors include authenticated users with company and organization roles, unauthenticated callers, scheduled workers and integration services. A company ID, client gate, cached result or queued job is not independent authorization. The server is authoritative; the client preserves existing permission gates and clears stale state. No new routes, permissions, UI surfaces, audit event codes or SharedTypes changes are defined here.

| ID | Boundary and OWASP mapping | Owner | Required behavior and acceptance assertion |
| --- | --- | --- | --- |
| SEC-1 | Verified actor to persisted company/organization data, including export/download. A01, A05, A10 / API1, API3, API5, API9. | Server; client for matching gates; SharedTypes only if a confirmed fix changes a public contract. | For each covered operation, a permitted actor receives only approved fields and can write only approved fields. A denied actor, incompatible company hint, mixed references or authorization dependency failure produces no protected output, mutation, cache hit disclosure or storage read. Use synthetic assignments across two companies in one organization and a separate organization. Check spreadsheet output with inert fixtures and require safe text representation where the format can interpret imported values. |
| SEC-2 | Server to integrations, storage and deferred jobs. A02, A05, A06, A08, A10 / API4, API6, API7, API10. | Server and platform. | Verify approved destinations, redirect handling, response schema and operation limits with mocked transport. Denied destinations or invalid responses must not trigger a prohibited outbound connection or a protected write. Bind jobs and cache to persisted scope and verify policy for permission changes before deferred protected effects. Allowed jobs complete within configured bounds; mismatched sources or companies expose no rows. |
| SEC-3 | Browser session to authenticated mutation; company switch to client state. A02, A04, A07 / API2, API8. | Server and client. | Expired and credential-change-revoked sessions are denied. Disallowed browser origins cannot cause protected mutations. Verify the approved logout contract separately from deletion of the browser cookie. Switching company or session must not show the previous scope's protected data or apply its late responses. |
| SEC-4 | Build, runtime configuration and security telemetry. A02, A03, A08, A09, A10 / API8, API9. | Platform, server and security maintainers. | Obtain redacted evidence of intended cookie/origin policy, private storage access, dependency advisory review, workflow/deployment provenance, alert delivery and log retention. Assert that relevant events omit credentials and sensitive fields; keep committed business activity separate from operational security telemetry. |

## Authorization and audit governance

This phase adds no endpoints, service mutations or user actions. Use the [governance requirements](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md) and route manifest as the source for the current policy of each operation reviewed. Record the following for each future runtime fix before editing:

| Operation class | Server authorization and client gate | Audit policy to verify |
| --- | --- | --- |
| Company report, download or sync-data action | Existing distinct company permission via `companyAuthorizationFacade`, persisted `ownedResources` and `AuthorizedCompanyScope`; existing matching `useCompanyPermissions()` gate. | Preserve the manifest's `low_latency_telemetry` or typed `exempt` decision for that read. |
| Company or organization mutation | Existing company facade policy or organization reach and delegation via `canActorReachCompanyAction` and `allowedDelegablePermissions`, with the corresponding existing client gate. | Preserve `committed_mutation` and awaited persistence where declared, required pre-delete label and org-wide fan-out; preserve localized SharedTypes codes. Document any existing typed exemption. |
| Account or scheduled operation | Match the operation's registered `authenticated_self`, `cron_secret` or justified `public` policy; do not add a company client gate where none belongs. Verify any downstream resource scope independently. | Preserve the registered policy; do not substitute operational telemetry for committed business activity. |

Close an item only with observed evidence or an owner-approved non-applicability rationale. Where review confirms a defect, record exact scope and the smallest compatible fix with a defensive regression. If evidence remains unavailable, retain `NOT VERIFIED`; apply the [assurance verdict rules](../2026-12-29-application-security-assurance/requerimientos.md) to any confirmed findings. No exploit reproduction, production probing or customer data is needed.

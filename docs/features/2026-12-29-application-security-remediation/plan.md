# Plan: Application security remediation

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

Proposed follow-up to the December 29 defensive audit. The audit exercised selected regressions and inspected selected controls; it did not establish app-wide assurance or confirm vulnerabilities in the reviewed diff. This plan prioritizes unresolved controls, not presumed defects. No runtime fix is approved by this document.

## Sequence

1. [ ] **Server — tenant data boundaries (SEC-1):** use the endpoint inventory to enumerate authorization, response/write fields and downstream scope for company and organization operations, beginning with reports, stored exports and sync rows. Add focused isolated assertions where evidence is missing.
2. [ ] **Server and platform — external and deferred operations (SEC-2):** map connector destination policy, external payload validation, artifact storage policy and job authority. Collect evidence for allowed operations and side-effect-free denial.
3. [ ] **Server and client — session lifecycle and request integrity (SEC-3):** document the approved logout contract before proposing a behavior change. Verify expiry, credential-change revocation, origin checks, and removal of old tenant state when the company or session changes.
4. [ ] **Platform and server — operational controls (SEC-4):** gather approved, redacted evidence for deployed settings, storage, alert delivery and supply chain. Keep deployment-only gaps open if evidence is unavailable.
5. [ ] **Owning layer — remediation:** record confirmed missing controls with severity, source location, impact and regression assertion. Confirm scope and authorization/audit policy before implementation. Fix in severity order; rerun focused regressions and the governance suite when affected.

## Decisions and dependencies

- Preserve existing permissions, report semantics, and audit contracts. Do not assume that sibling-company access is universally allowed or denied: use the policy for the operation and actor.
- Coordinate with [security assurance](../2026-12-29-application-security-assurance/requerimientos.md), [RBAC governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md) and [Activity Logger](../2026-11-28-Loggers/requerimientos.md).
- Open decisions: confirm the expected server-side logout lifecycle, approved connector destinations and the available deployment evidence with the owning teams. No live probing or changes to production are authorized.

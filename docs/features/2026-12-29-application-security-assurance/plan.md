# Plan: Application security assurance

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Scope

Add defensive security planning and verification to the spec workflows, plus a separately invoked audit of existing code. No runtime API, UI, permission, deployment, or branch-protection changes.

## Implementation steps

1. Create a change-focused skill and a shared reference mapping OWASP risks to DATABI controls and defensive evidence.
2. Invoke the change-focused skill from `spec-generator` before drafting and `spec-implementer` before editing and at completion. Verify the references and workflow wiring; validate the behavior in a fresh compatible agent session.
3. Provide an on-demand application audit procedure. The initial baseline covers tenant isolation, RBAC, sessions, the endpoint inventory, and exports. Keep the resulting restricted report separate from this spec.

## Dependencies and risks

- Reuse [RBAC and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md) as the owning contract.
- Prompt-level workflow instructions are not CI enforcement. Do not treat missing execution evidence or incomplete scope as a pass.

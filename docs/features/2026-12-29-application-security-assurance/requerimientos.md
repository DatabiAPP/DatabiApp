# Requirements: Application security assurance

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Scope

This is engineering workflow tooling spanning client, server, SharedTypes and CI configuration. It does not change runtime contracts, permissions, or audit event types. Existing endpoints and service mutations remain governed by [RBAC, facade, and audit governance](../2026-12-27-rbac-facade-and-audit-governance/requerimientos.md).

## Required workflows

| Entry point | Required outcome |
| --- | --- |
| `spec-generator` | Invoke [cybersecurity-code-audit](../../../.github/skills/cybersecurity-code-audit/SKILL.md) before drafting. Identify trust boundaries, controls, owners and defensive acceptance assertions, or justify non-applicability. |
| `spec-implementer` | Invoke the same skill before editing. Review the final diff, including new files; add missing applicable regressions and run the selected tests. Record commands, observed results and omissions in the feature's validation document. |
| `app-audit` | Run [on-demand](../../../.github/skills/app-audit/SKILL.md) against an agreed revision and scope. Deliver redacted evidence, verified controls, unresolved coverage, and a prioritized remediation backlog without automatically changing the product. |

Both skills use the [shared OWASP reference](../../../.github/skills/cybersecurity-code-audit/references/owasp.md) for the web and API lists. Use applicable categories, not a fixed test suite for every diff. For example, a new tenant export must verify allowed output fields, denied out-of-scope fixture access, and absence of protected effects when authorization fails.

## Evidence and safety

- Only local, isolated defensive regression tests with synthetic fixtures and existing test seams; no production access, exploit artifacts, or offensive automation. Redact sensitive evidence.
- Inspect real authorization and data scope in addition to the endpoint inventory. For applicable tests assert both positive access and negative denial, including absence of protected effects.
- A confirmed Critical or High finding yields advisory `BLOCK MERGE`; missing required evidence yields `NOT VERIFIED` and cannot be reported as passing. A valid `PASS` only covers the inspected scope. These outcomes do not add a GitHub merge gate.

## Acceptance criteria

- Both spec workflows resolve and apply the change-focused skill in the correct mode.
- A security-relevant sample implementation leaves executed regression evidence, while a copy-only sample explains why no security regressions apply.
- An on-demand baseline can distinguish findings from coverage gaps across the facade, tenant scope, sessions, endpoints and exports.

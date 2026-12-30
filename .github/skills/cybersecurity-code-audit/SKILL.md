---
name: cybersecurity-code-audit
description: Plan and verify DATABI security controls for new or modified code. Required by spec-generator and spec-implementer; also use for defensive reviews of changes to endpoints, authorization, data flows, dependencies, and CI configuration.
---

# Cybersecurity Code Audit

Use the [OWASP reference](references/owasp.md) and the [security assurance spec](../../../docs/features/2026-12-29-application-security-assurance/requerimientos.md). This is a defensive workflow: use code and configuration inspection and isolated regression tests of intended controls. Do not create exploit proofs, probe live services, automate attacks, use production credentials or data, or send repository evidence to external tools.

## Plan mode (`spec-generator`)

Before drafting, identify the assets, trust boundaries, actors, allowed and denied operations, and applicable OWASP categories. In the spec, map each applicable control to an owner, a concrete acceptance assertion, and a verification method. Use the existing RBAC facade and Activity Logger governance matrix where applicable. Record why any otherwise relevant checks do not apply. Do not record planned checks as executed.

## Verification mode (`spec-implementer`)

1. Inspect the change against the stated base, including new files. Trace affected boundaries through callers and consumers, including jobs, export storage, logs, and caches. Separate introduced regressions from pre-existing observations. Do not automatically widen to an application-wide audit.
2. For each changed security boundary, select the smallest relevant existing suites. Add focused regressions for changed invariants not already covered, using synthetic fixtures, mocks, or isolated test databases. Assert intended behavior, not an exploit: an authorized request succeeds with the allowed output; an out-of-scope fixture is denied with no protected data or side effect; an authorization dependency error performs no protected operation. For applicable changes also verify DTO field restrictions, session lifecycle, atomic state changes, bounded resources, or sanitized logs.
3. **Execute** the selected security tests before closing the implementation. Record command, expected control, observed result, and affected surface. Run `npm run test:governance` from `apps/databi-server` for route or governance changes; use the targeted existing suites for the other controls. If a relevant test is unavailable or unsafe to run locally, record it as not verified with the reason. No applicable boundary change means document why no security regressions were required; do not imply tests ran.
4. Confirm findings from code and control evidence, not pattern matches alone. For each finding report severity, file/line, trust boundary or missing control, impact, minimal remediation, and defensive regression assertion. Limit output to redacted evidence.

## Verdict

- `BLOCK MERGE`: confirmed Critical or High finding affecting the change. Critical means broad or high-impact compromise; High means a material compromise under narrower conditions. This is an advisory verdict, not a GitHub check.
- `NOT VERIFIED`: a required control or check lacks evidence. Report this gap even when confirmed findings already require `BLOCK MERGE`.
- `PASS WITH WARNINGS`: required checks complete, with confirmed Medium or Low findings. Medium indicates material but constrained impact; Low is defense in depth.
- `PASS`: required checks complete with no confirmed findings in scope, or explicitly no security-relevant changes. List the controls checked and any surfaces out of scope.

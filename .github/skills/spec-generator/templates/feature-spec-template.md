# Feature Specification Template

Use this as the starting structure for a feature's three canonical documents. Replace the placeholders, keep the prose in English, and remove subsections that truly do not apply. Do not omit a relevant cross-layer requirement merely because the example is scoped to one layer.

The [Advanced Company Settings specification](../../../../docs/features/2026-12-17-Configuracion-avanzada-empresa/plan.md) is the full repository example for depth and evidence. This template captures its structure and specificity without copying its feature decisions or historical test results.

## `plan.md`

```markdown
# Plan: {{FEATURE_TITLE}}

> Canonical monorepo specification for FE, BE, and SharedTypes. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

{{State whether this is proposed, approved, in progress, or complete. Define what this plan covers and what it does not.}}

## Decisions and dependencies

- {{Record approved decisions, constraints, owners, and dependencies. Mark unresolved decisions explicitly.}}

## Implementation steps

1. [ ] {{Concrete change, owning layer, dependency, and observable completion evidence.}}
2. [ ] {{Next independently verifiable change.}}

## Risks and open questions

- {{State unresolved risks or write "None identified" only when assessed.}}
```

## `requerimientos.md`

```markdown
# Requirements: {{FEATURE_TITLE}}

> Canonical monorepo specification for FE, BE, and SharedTypes. Keep layer responsibilities and public contracts in this feature set; do not create package-local copies.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

{{Describe the user/problem, current behavior, requested outcome, non-goals, and implementation status. Cite relevant existing feature specs.}}

## Cross-layer responsibilities

| Concern | FE | BE | SharedTypes |
| --- | --- | --- | --- |
| {{Behavior or contract}} | {{Presentation/consumption}} | {{Authority/validation}} | {{Public shape, if any}} |

## Approved behavior and rules

1. {{State exact inputs, conditions, defaults, precedence, side effects, and expected result.}}
2. {{State compatibility, persistence, concurrency, and migration requirements where relevant.}}

## Authorization, privacy, and errors

- {{Name existing permissions and the resource/tenant used to authorize. Never invent permission names.}}
- {{Define denial, invalid input, stale update, unavailable dependency, and partial-result behavior as applicable.}}

## Acceptance criteria

- [ ] {{Observable, testable requirement and relevant layer(s).}}
- [ ] {{Relevant edge case, compatibility condition, or failure behavior.}}

## Dependencies and ownership

- {{Link to the owning feature/spec for each related contract; avoid duplicating its rules.}}
```

## `validacion.md`

```markdown
# Validation: {{FEATURE_TITLE}}

> Record evidence for the canonical monorepo specification. Separate completed checks from planned checks.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

{{State what has and has not been validated. Do not claim completion based on a plan or code inspection alone.}}

## Executed evidence

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| {{Test or manual check}} | {{Exact command, OS/runtime, or test environment}} | {{Actual result and date}} | {{Known gaps}} |

## Acceptance matrix

| Requirement | FE evidence | BE evidence | SharedTypes evidence | Status |
| --- | --- | --- | --- | --- |
| {{Requirement link or identifier}} | {{Test/check or pending}} | {{Test/check or pending}} | {{Test/check or not applicable}} | {{Pass/fail/not run}} |

## Cross-layer validation and remaining gaps

- [ ] {{Owner feature/spec, required regression, and evidence needed to close it.}}
- {{Record unresolved contradictions, environmental limits, and follow-up owners.}}
```

## Specificity calibration

Avoid vague statements such as:

> Support multiple currencies per company.

Write requirements that define behavior and boundaries, for example:

> Store one base currency per company and resolve local currency per persisted source. Prefer verifiable source metadata, then an existing saved declaration. If both are absent, use CRC as the approved default and label it as a default, not as a detected value. If the source currency differs from the company base, require explicit confirmation before saving. Save the declaration with the existing `data_source:update` permission, resolve the tenant from the persisted source rather than trusting a client-supplied tenant ID, and reject stale revisions without overwriting an existing declaration.

This example is adapted from the latest feature spec. Apply its level of precision only where relevant; do not copy its currency or permission decisions into unrelated features.

For validation, distinguish a plan from evidence:

- **Not evidence:** "Currency handling was tested successfully."
- **Evidence format:** "Command: `{{exact command}}`; environment: `{{environment}}`; result: `{{actual output}}`; gaps: `{{what remains unverified}}`."

Never invent a passing result, test count, production observation, or completed status.

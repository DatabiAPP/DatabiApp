# Validation: Application security assurance

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Scope and evidence

The skills do not themselves certify the application. Test-suite results are evidence for the tested controls only, not an application-wide audit verdict.

## Executed checks

- `node --test tests\featureDocs.test.cjs` in each of `apps/databi-client`, `apps/databi-server`, and `packages/sharedtypes`: six tests passed.
- Both workflow instructions resolve to the same security skill, and local links in the new deliverables resolve. `corepack pnpm run skill:eval` also passed the existing DATABI skill suite; that suite does not simulate the new skill's invocation.
- `node --import tsx --test --test-concurrency=2 tests\endpointGovernance.test.ts tests\session.test.ts tests\authorization.test.ts` in `apps/databi-server`: 50 local regression tests passed. Observed coverage includes company boundaries, fail-closed facade storage errors, session revocation, endpoint inventory, and logging contract parity.

## Pending checks

| Check | Evidence needed |
| --- | --- |
| Discovery and invocation | Fresh compatible agent session invokes the security skill from each parent workflow; separately invoke `app-audit` on a bounded scope. |
| Planning and implementation | A synthetic security-relevant change records concrete controls and executed regression evidence; a copy-only change records why tests are not applicable. |
| Handling incomplete checks | Blocked applicable checks are marked `NOT VERIFIED`, not passed. |
| Initial audit baseline | Restricted, redacted report covering agreed surfaces and listing findings, verified controls and exclusions. |

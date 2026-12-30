# Validation: Application security remediation

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Observed baseline

December 29, 2026: Windows, Node.js 24.16.0, `0079262` plus local changes. Server: 18 files, 185 passing tests with `node --import tsx --test --test-concurrency=2 --test-reporter=dot` and MongoDB runtime downloads disabled. Client: 4 files, 132 passing tests with `node --test --test-concurrency=2 --test-reporter=dot`. Static review of the diff and selected existing controls is separate from these results. No fix, authenticated browser session, full route inventory exercise, deployed configuration check, or external scan was validated. Baseline verdict: `NOT VERIFIED`.

## Playwright follow-up

On `localhost:3000`, a signed-out visit to `/inicio` redirected to `/login`. Switching between two test companies triggered a fresh HTTP 200 permissions response matching the new company. The viewer showed 50 rows before switching and zero in all four samples afterward. The second company had no selectable source in the viewer and returned the same effective permissions, so the run does not establish replacement with new data or permission-gate differences. Normal logout returned HTTP 200, and a new visit to `/inicio` redirected to `/login` without showing the protected heading. Natural expiry, server-side invalidation, late responses and out-of-scope download denial were not verified in the browser. The verdict is unchanged.

## Planned acceptance evidence

| Requirement | Verification to run | Current status |
| --- | --- | --- |
| SEC-1 | Server: authorization, governance, report and export regressions plus scoped, no-effect denial assertions for uncovered operations. Run `npm run test:governance` for route or governance changes. Client: existing permission-gate checks when affected; SharedTypes contract tests only if a public shape changes. | Partial baseline; uncovered operations not verified. |
| SEC-2 | Server: synthetic jobs, cache and storage mocks, mocked connector resolution and transport, invalid external responses and bounded operations. Platform: redacted private storage policy evidence. | Partial baseline; policy and deferred work cases not verified. |
| SEC-3 | Server: session, password reset, auth flow and origin regressions; add logout assertions once the contract is confirmed. Client: local fixture for stale or late results across a company/session change. | Partial baseline; logout and integrated client scenarios not verified. |
| SEC-4 | Platform: approved redacted config exports, workflow and dependency evidence, storage permissions and non-production alert delivery evidence. Server: relevant redaction and fail-closed tests. | Static CI and selected log controls only; deployment evidence not verified. |

Record the implementation revision, commands, expected and observed results, suite ownership and omissions here after execution. Do not treat audit baseline results or documentation tests as evidence that a remediation shipped.

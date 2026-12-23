# Validation: Report File Management and Parameter Label Cleanup

> Record evidence for this new feature specification. Existing results from related features do not validate this proposal.

[Plan](plan.md) | [Requirements](requerimientos.md) | **Validation** | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status

**Implemented with partial automated validation.** No production data, production email, or authenticated browser acceptance is claimed.

## Executed evidence

| Check | Command/environment | Result | Limitations |
| --- | --- | --- | --- |
| Shared contract build/typecheck | `corepack pnpm --filter '@dyland.blue/databi-sharedtypes' build` and `corepack pnpm --filter '@dyland.blue/databi-sharedtypes' typecheck` | Passed on Windows. | Does not exercise API handlers. |
| Client typecheck, lint, and regression tests | `corepack pnpm --filter databi-app typecheck`; `corepack pnpm --filter databi-app lint`; `corepack pnpm --filter databi-app test` | Passed; typecheck and lint completed without errors, and the client suite reported 214 tests passing. Lint retained 6 pre-existing warnings. | No authenticated browser flow was available. |
| Server typecheck, lint, and focused tests | `corepack pnpm --filter servidor typecheck`; `corepack pnpm --filter servidor lint`; `node --import tsx --test tests/authorization.test.ts tests/logSafety.test.ts tests/loggersFeature.test.ts tests/logicalRuleCompiler.test.ts` from `apps/databi-server` | Passed; focused server suite reported 86 tests passing and lint had no errors. | Existing server tests do not cover every new bulk endpoint or multi-tenant compensation path. |
| ZIP utility and feature documentation tests | `node --import tsx --test tests/zipArchive.test.ts tests/featureDocs.test.cjs` from `apps/databi-server` | Passed; 3 tests passed. | ZIP storage integration and browser download were not exercised. |
| Canonical documentation tests after direct-population scope update | `node --test apps/databi-client/tests/featureDocs.test.cjs`; `node --test apps/databi-server/tests/featureDocs.test.cjs`; `node --test packages/sharedtypes/tests/featureDocs.test.cjs` | Passed; all three package checks reported 2 tests passing and 0 failures. | Verifies document links and index structure only; it does not validate runtime population behavior. |
| Documentation and whitespace hygiene | `git diff --check` | Passed. | Does not validate runtime behavior. |

## Acceptance matrix

| Requirement | FE evidence | BE evidence | SharedTypes evidence | Status |
| --- | --- | --- | --- | --- |
| Ten-item pages and contained scroll | Source implementation and client typecheck/lint | Not applicable beyond response/list behavior | Not applicable | Implemented; browser check pending |
| Cross-page selection and individual preview | Source implementation and full client regression suite | Bulk IDs are authorized from persisted snapshots | Shared bulk result types exported | Implemented; focused interaction/browser test pending |
| ZIP download | Source implementation and ZIP utility test | Private blob/state/size handling implemented; integration test pending | Bulk request/result types exported | Implemented; storage/isolation test pending |
| Bulk deletion | Databi confirmation modal for the selected scope, including a single selected report, plus action loading state | Existing per-item permission and audit path reused; bulk integration test pending | Bulk result type exported | Implemented; integration test pending |
| Email attachments | Authenticated email displayed and recipient is not editable | Session email and attachment transport implemented; provider integration test pending | Delivery result type exported | Implemented; provider/browser test pending |
| Direct Excel/PDF/print without saving | `ReportViewer` export submenu invokes the client Excel/PDF exporters and the existing print action | Existing export endpoint preserved | Existing report export contracts preserved | Implemented; browser check pending |
| Category-value propagation | Rename confirmation, revision-aware client update, and cache refresh path implemented | Exact trim matching, collision, selected-connection compensation, concurrency, authorization, and audit path implemented; required-rule model absent | Rename request/result types exported | Implemented with required-rule count limited to zero; integration test pending |

## Cross-layer validation and remaining gaps

- [ ] Add focused Client tests for list scrolling, ten-item pagination, selection across pages, preview behavior, confirmation, loading, and errors.
- [ ] Add focused Server integration tests for private storage, snapshot states, per-item authorization, email attachments, provider failures, and company isolation.
- [ ] Add focused parameter integration tests for exact category matching, collision, selected-connection all-or-nothing behavior, stale updates, cache invalidation, and audit safety.
- [x] Add SharedTypes contracts for public bulk operations and category rename without storage paths or client company IDs; contract build/typecheck passed.
- [ ] Run authenticated browser checks at desktop and narrow mobile widths. Verify keyboard focus, screen-reader labels, contained scroll, confirmation dialogs, progress, and responsive actions.
- [x] Decide and document ZIP/email size limits, synchronous delivery, retry policy, and compensation strategy. Required-parameter rule values remain unavailable in the current data model.

---
name: spec-implementer
description: Implement an approved DATABI feature specification across the monorepo. Use when asked to implement all or part of a canonical feature spec and verify its FE, BE, contract, and UI acceptance criteria.
argument-hint: "[feature spec path or name]"
user-invocable: true
---

# DATABI Spec Implementer

## Purpose

Implement the user's requested scope from the canonical feature specification in `docs/features/`. Carry approved requirements through every affected layer and verify them; do not stop after changing the first package.

## Required foundation

Invoke the [cybersecurity-code-audit skill](../cybersecurity-code-audit/SKILL.md) for every implementation. If it is already loaded, use its verification workflow; if nested skill invocation is unavailable, read the linked instructions and apply them explicitly. Identify the relevant controls before editing.

1. Read and apply the repository's [ponytail skill](../ponytail/SKILL.md) in `full` mode. Keep the change minimal, but complete every directly required caller, test, fixture, and documentation update.
2. Read the target feature's `plan.md`, `requerimientos.md`, and `validacion.md`, plus the [global documentation overview](../../../docs/README.md). Treat the specification as the feature contract; distinguish approved behavior from pending work and historical evidence.
3. Use Graphify as the first code-discovery step. If `graphify` is available and `graphify-out/graph.json` exists, query the graph using feature terms or symbols from the spec. Use the results to locate the owning code, callers, shared contracts, and tests before searching or opening implementation files.
4. Read the relevant package guidance before editing:
   - [Client AGENTS](../../../apps/databi-client/AGENTS.md), [Client contribution guide](../../../apps/databi-client/CONTRIBUTING.md), and [Client constitution](../../../apps/databi-client/constitución.md).
   - [Server AGENTS](../../../apps/databi-server/AGENTS.md), [Server contribution guide](../../../apps/databi-server/CONTRIBUTING.md), and [Server constitution](../../../apps/databi-server/constitución.md).
   - [SharedTypes AGENTS](../../../packages/sharedtypes/AGENTS.md), [SharedTypes contribution guide](../../../packages/sharedtypes/CONTRIBUTING.md), and [SharedTypes constitution](../../../packages/sharedtypes/constitución.md).
   Read the root `AGENTS.md` too if one exists.
5. Open only the source sections needed to make the change, verify behavior and impacted callers, and select the right tests. Reuse context already read; do not reread unchanged files unless a concrete question requires it. If the graph is missing, unusable, or does not reflect the current code, use targeted source searches for the gaps. Verify relevant graph findings against the current source before editing; a missing edge is not proof that there are no other callers. Do not install or rebuild the graph while implementing a spec; use the [start-workday skill](../start-workday/SKILL.md) for a local refresh.
6. If updating specification files or their validation evidence, also follow the [spec-generator skill](../spec-generator/SKILL.md).
7. For ANY change touching `apps/databi-client` UI or shared UI/audit contracts — whether a full-page redesign, a modal, an **incremental new section/tab/control inside an existing or legacy page**, loading/skeleton polish, or `i18n/es.ts` — read and enforce the [databi-app-guide skill](../databi-app-guide/SKILL.md) first (4-level Reuse -> Extend -> `shadcn` -> Promote protocol, never copy legacy debt from host pages, and use closed `as const` SharedTypes contracts + `satisfies` for Logger localization).

## Scope and implementation

- Implement only what the user asked for and the approved, applicable requirements. If they request the full spec, work through all approved pending items and their cross-layer dependencies. Do not silently implement unrelated roadmap items.
- Map each applicable acceptance criterion to its owner: FE presentation/interaction, BE validation/authorization/data behavior, and SharedTypes public contracts. Keep one canonical feature spec; do not create app-local copies.
- Preserve existing authorization, tenant isolation, validation, error handling, privacy, accessibility, and data compatibility. Never trust a client-supplied tenant or permission, hide failures, or perform destructive migrations without explicit approval.
- **Enforce fail-closed RBAC facade & Activity Logger coupling ([RBAC, Facade, and Audit Governance](../../../docs/features/2026-12-27-rbac-facade-and-audit-governance/requerimientos.md)):** Every added or modified Express route MUST declare its `{ authz, audit }` entry in the endpoint governance manifest, resolve resource-to-tenant ownership through `companyAuthorizationFacade` (`ownedResources` -> `AuthorizedCompanyScope`, enforcing `allowedDelegablePermissions` and `canActorReachCompanyAction` on multi-company org actions), mirror exact `useCompanyPermissions()` gates in FE UI, await committed Activity Log writes for mutations (snapshotting `entity.label` before deletes and bumping `Organization.authzRevision` on authz mutations), and maintain 1:1 parity across `LOG_ACTION_CODES`, `ALLOWED_FIELDS`, `LOG_ENTITY_TYPE_LABELS`, and `src/i18n/es.ts`.
- Search affected callers and consumers before changing a shared function or contract. Update every directly affected caller and test; avoid unrelated refactors.
- If the spec is ambiguous, contradictory, or missing a product decision that materially affects behavior, ask the user before coding. Do not invent permissions, defaults, formulas, migration behavior, or public contracts.
- Do not deploy, publish packages, use production accounts, or change production data unless explicitly authorized.

## Verification

### Automated checks

- Before reporting completion, complete security verification: review the final diff, add missing focused security regressions and **run** the applicable tests. Record commands, results and any `NOT VERIFIED` checks in `validacion.md`. Do not report a passing security review when required evidence is missing.

- Inspect the relevant `package.json` scripts and contribution guide. Run the smallest existing test, lint, typecheck, and build commands that cover the change; expand to broader suites only when targeted checks warrant it.
- For client UI or `i18n/es.ts` changes, run `npm --prefix apps/databi-client run audit:ui` (zero errors required on touched files) before finishing.
- For SharedTypes changes, test the contract and affected FE/BE consumers. Do not publish a package as part of local verification.
- Update the feature's `validacion.md` with commands and results actually observed. Mark plan items complete only when their acceptance evidence exists. Keep unrun checks and environmental limitations explicitly pending.
- Preserve the existing language of the canonical feature set. Do not mix languages or translate a legacy set without approval; follow the spec-generator's language rule and ask when it conflicts with the feature's current language.

### Playwright UI checks

For any change that affects FE behavior, layout, navigation, responsive behavior, or a shared contract consumed by the UI:

1. Use a local development/test environment with isolated test data; never use production credentials or modify production data. Check `playwright-cli --help` for the installed CLI commands. Do not install additional packages unless the user approves or the repository instructions require them.
2. If the UI should remain visually unchanged, capture a baseline before editing. Afterward, use the same local route, state, data, and viewport to compare the relevant screen. Do not claim "no visual change" without a baseline comparison.
3. Exercise the affected user flow with `playwright-cli`: open the local app, take a snapshot, interact with the returned element references, inspect the resulting state, and check relevant console errors. Capture a screenshot for meaningful visual changes.
4. Check the affected viewport sizes (`1280x800` desktop and `390x844` mobile) and states, including **frame-0 -> frame-N loading choreography** (zero generic full-page `loading.tsx` skeleton flash, real static chrome visible immediately, atomic `.databi-reveal` / `SkeletonTransition` without staggered pop-in), **instant pre-hydrated modal opens** (`0ms` spinner for company-scoped catalogs), **post-mutation row-order stability** (inline updates never shift row position), **pixel reference parity** (step dividers, localized input placeholders, zero `primaryIcon` on `ModalFooter`, icon-only hoverable `Detalles` columns where specified), empty, error, disabled (`useHasChanges` dirty-state `Guardar` gate), and responsive states (1-row `ModalFooter`, full vertical modal fill, overflow-only tooltips, and mobile `⋮` row menus where `> 2` actions exist). Reuse local fixtures or test accounts; do not guess selectors or rely on production data.
5. Close the browser session when finished. Keep temporary screenshots and state outside tracked source, preferably under the ignored `.playwright-cli/` directory. Do not commit generated snapshots.

If the app cannot be started, test data or authentication is unavailable, or Playwright is missing, report that UI validation as blocked or not run. Do not substitute a successful build for a browser check, and do not claim a UI regression is ruled out without checking the affected flow.

## Completion report

Summarize the implemented criteria and affected layers, list the exact checks and Playwright flows run, update the feature validation evidence, and state remaining gaps and risks. End with the brief skipped-check/risk note required by ponytail.

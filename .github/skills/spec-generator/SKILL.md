---
name: spec-generator
description: Generate or update a canonical, end-to-end DATABI feature specification from a user description. Use when asked to draft, plan, refine, or validate a feature spec spanning the monorepo.
argument-hint: "[feature description]"
user-invocable: true
---

# Global Feature Specification Generator

## Purpose

Turn a user-provided feature description into one new canonical specification set for the DATABI monorepo by default. The specification is shared by the frontend (FE), backend (BE), and public SharedTypes contracts where applicable. Do not create separate copies inside individual packages.

**Prospective English-by-default rule (2026-12-25 onward):** Automatically write all newly authored specifications in English without asking — including the dated folder slug (`YYYY-MM-DD-<english-kebab-slug>`), headings, prose, TODOs, and global index row. Preserve the repository's three required filenames (`plan.md`, `requerimientos.md`, and `validacion.md`) because the global index and documentation tests depend on them. Keep code identifiers, routes, API fields, permission names, and quoted Spanish user-facing strings exactly as they exist. If the target is an existing Spanish specification, ask before translating it or adding English to only part of its three-file set.

**New-spec default.** A related or overlapping existing feature is not a reason to update its documents. Create a new dated feature folder and add a new topic-oriented row to the global index unless the user explicitly asks to update, extend, replace, or merge an identified existing specification. If the user has not clearly chosen between a new spec and an existing spec, ask before writing. When a new spec touches an existing domain, link the existing spec as an owner/dependency and leave its documents unchanged.

## Required repository context

Before drafting or updating a spec, invoke the [cybersecurity-code-audit skill](../cybersecurity-code-audit/SKILL.md) in **plan mode**. If it is already loaded, use its plan workflow; if nested skill invocation is unavailable, read the linked instructions and apply them explicitly. Record applicable trust boundaries, controls and security regression assertions, or the reason none apply.

Before drafting:

1. Read the [global documentation overview](../../../docs/README.md) and the [global feature index](../../../docs/features/2026-11-28-Navegacion-de-features/requerimientos.md).
2. Read the [feature specification template](./templates/feature-spec-template.md); use its structure and specificity bar.
3. Check the index and `docs/features/` for an existing specification for the same or a closely related feature. Use that inspection to identify owners, dependencies, and conflicts, but create a new canonical set by default. Only update an existing set when the user explicitly requests that change.
4. Use the latest feature specification, [Advanced Company Settings](../../../docs/features/2026-12-17-Configuracion-avanzada-empresa/plan.md), [requirements](../../../docs/features/2026-12-17-Configuracion-avanzada-empresa/requerimientos.md), and [validation](../../../docs/features/2026-12-17-Configuracion-avanzada-empresa/validacion.md), as a structural example. Reuse its clarity, cross-layer ownership, explicit pending decisions, validation matrix, and evidence discipline; do not copy its business rules or historical test results into a new feature.
5. Inspect only the relevant code, public contracts, and neighboring feature specs needed to ground the request. Treat the user's description as the requested behavior, not as evidence that it is already implemented.
6. Whenever the feature adds or modifies client UI — including a **new section, tab, modal, filter, table control, loading state, or auditable log filter** — read the [databi-app-guide skill](../databi-app-guide/SKILL.md) (especially [components-catalog](../databi-app-guide/references/components-catalog.md) and [redesign-playbook](../databi-app-guide/references/redesign-playbook.md)) so the spec mandates existing reusable DATABI/`shadcn` components, component promotion rules, closed `as const` SharedTypes audit-filter contracts, `Loggers` coverage, and 2-viewport (`1280x800` + `390x844`) validation rather than ad-hoc UI patterns.
7. **Cross-spec invariant conflict & pixel-reference verification gate (mandatory):**
   - **Zero silent invariant contradictions:** Before drafting requirements, cross-check proposed behavior against every non-negotiable invariant in `databi-app-guide` and transversal specs (`Refactorizacion`, `Modales-y-dialogos`, `Loggers`, `Frontend performance`). Never specify a performance or UX change (e.g., generic full-page `loading.tsx` skeletons) that contradicts an existing invariant without explicitly amending the owning spec and resolving the conflict.
   - **Pixel-strict reference checklists:** Whenever a requirement cites a live DATABI reference (`Configuración avanzada`, `Crear plantilla`, `Registros de actividad`, `Parámetros`), inspect the reference component source and enumerate its exact structural contract (step dividers, input `placeholder`s, `ModalFooter` icon absence, icon-only vs text summary columns, atomic `.databi-reveal` loading choreography) instead of relying on vague `"modeled after X"` prose.
   - **Pre-hydration, deterministic ordering & backend model verification:** Explicitly specify (a) page-scoped prefetching when list/create modals share company catalogs (`0ms` open), (b) deterministic BE + FE row sorting by stable display keys (`name` -> `email` -> `id`, never mutable indexed fields like `roleKey`) for any inline-editable table, and (c) verified backend model/seed alignment (`Company` vs multi-company organization grouping, startup seed resurrection traps on deletable default roles) before writing scope claims — flagging any schema gap as an explicit BE requirement or unresolved architectural decision.
   - **Mandatory Fail-Closed RBAC Facade & Activity Logger Governance Matrix:** For EVERY new or modified HTTP endpoint, service mutation, or user action, read [RBAC, Facade, and Audit Governance](../../../docs/features/2026-12-27-rbac-facade-and-audit-governance/requerimientos.md) and include an explicit table in `requerimientos.md` declaring: (1) `authz` policy (`company` permission via `companyAuthorizationFacade` `ownedResources` + `AuthorizedCompanyScope` token, `organization` permission with `canActorReachCompanyAction` + `allowedDelegablePermissions`, `authenticated_self`, `cron_secret`, or justified `public`) + matching FE `useCompanyPermissions()` gate, and (2) `audit` policy (`committed_mutation` with awaited persistence, pre-delete `entity.label` snapshot, org-wide fan-out where applicable, and SharedTypes `LOG_ACTION_CODES` + `es.ts` localization; `low_latency_telemetry`; or typed `exempt` reason). Never leave RBAC or Activity Logger coverage implicit.

## Clarify before writing when necessary

Ask focused questions if the description leaves a material product decision unresolved, such as feature boundaries, user roles, defaults, data ownership, permissions, migration behavior, failure handling, or acceptance criteria. Do not invent business rules, formulas, permission names, persistence changes, migration guarantees, test results, or production status.

If a reasonable assumption is safe and reversible, state it explicitly in the spec. If requirements conflict with an existing canonical decision, surface the conflict and request approval instead of silently changing the contract.

## Output structure

For a new feature, create:

```text
docs/features/YYYY-MM-DD-<feature-slug>/
  plan.md
  requerimientos.md
  validacion.md
```

Use the current date and a concise, topic-based **English** kebab-case slug (`YYYY-MM-DD-<english-kebab-slug>`). Do not prefix the folder with `client`, `server`, or `sharedtypes`. When updating an existing feature by explicit user request, retain its folder and update its three canonical files. Otherwise, create the new dated folder even when related specs exist.

Keep all three files in English and use the shared structure and worked specificity example in the [template](./templates/feature-spec-template.md):

- **`plan.md`**: purpose and scope, ordered implementation steps, dependencies, constraints, and unresolved decisions. Distinguish proposed work from completed work; mark a step complete only when its required evidence exists.
- **`requerimientos.md`**: the cross-layer product and technical contract. Cover scope, approved decisions, behavior, data and API contracts, authorization and tenant boundaries, compatibility, errors and edge cases, and acceptance criteria as applicable. Use clear FE, BE, and SharedTypes sections within the same document. For a genuinely single-layer feature, state its layer scope without inventing requirements for other layers.
- **`validacion.md`**: acceptance checks and evidence. Separate completed checks from planned checks; record actual commands, results, environment, limitations, and cross-layer owners. Never present an unrun test as passed or copy historical results as current evidence.

Link the three files to one another and to the global feature index using relative Markdown links. For a new feature, add one new row in `docs/features/2026-11-28-Navegacion-de-features/requerimientos.md` linking the new plan, requirements, and validation; do not replace or silently merge an existing row. For an explicitly requested update, update the existing row without adding a duplicate. Keep the index topic-oriented and make each row point to one shared spec set.

## Quality checks

Before finishing:

1. Verify the three files exist and their links resolve.
2. Confirm the global index links to all three files and no duplicate feature entry was added.
3. Run the focused documentation tests:

   ```sh
   node --test apps/databi-client/tests/featureDocs.test.cjs
   node --test apps/databi-server/tests/featureDocs.test.cjs
   node --test packages/sharedtypes/tests/featureDocs.test.cjs
   ```

4. Report what was created or updated, any assumptions or unresolved questions, and validation actually performed. Do not implement application code unless the user separately asks for implementation.

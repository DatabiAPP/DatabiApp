---
name: databi-app-guide
description: Mandatory engineering and design-system handbook for DATABI. Trigger on ANY creation, addition of a new section/tab/modal/filter, redesign, polish, or audit of UI pages, modals, tables, forms, selects, menus, skeletons, animations, Spanish copy/i18n, activity logs, SharedTypes audit contracts, or feature specs across apps/databi-client, apps/databi-server, packages/sharedtypes, and docs/features. Enforces the 4-level Reuse-Extend-shadcn-Promote protocol, DATABI visual/motion/a11y invariants, static invariant auditing, and visual browser verification.
argument-hint: "[page, new section, modal, feature, or audit scope]"
user-invocable: true
---

# DATABI App Guide — Design System, Reuse, and Governance

> **Skill locations:** `.agents/skills/databi-app-guide/` (Antigravity) and `.github/skills/databi-app-guide/` (GitHub/repo links). Keep both synced with `node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs --sync-mirror`.

## 1. Sources of Truth and Boundaries

1. **Constitutions (read-only unless explicitly approved by the user):**
   - [Client](../../../apps/databi-client/constitución.md) · [Server](../../../apps/databi-server/constitución.md) · [SharedTypes](../../../packages/sharedtypes/constitución.md).
2. **Canonical feature specs (`docs/features/YYYY-MM-DD-<slug>/` containing `plan.md`, `requerimientos.md`, `validacion.md`):**
   - Global index: [Feature Navigation](../../../docs/features/2026-11-28-Navegacion-de-features/requerimientos.md).
   - Shared-component owner: [Shared Components](../../../docs/features/2026-11-28-Refactorizacion/requerimientos.md).
   - Modal protocol owner: [Modals and Dialogs](../../../docs/features/2026-12-01-Modales-y-dialogos/requerimientos.md).
   - Audit-coverage rule: [Activity Logs](../../../docs/features/2026-11-28-Loggers/requerimientos.md).
3. **Monorepo navigation:** if `graphify-out/graph.json` exists, run `graphify query "<topic>"` before opening multiple files; after structural code changes, run `graphify update .`.
4. **Live reference views:** **Reportes**, **Registros de actividad**, **Listados generales**, and **Gestión de empresas (Configuración avanzada)**. Never copy UI patterns from unmigrated legacy pages, even when adding a single section inside them.

## 2. Mandatory Pre-Code Protocol (4 Levels — Pages, New Sections, and Modals)

Follow this order before writing UI code — both for full-page redesigns **and** incremental additions (new section, tab, card, filter, modal, or table column inside an existing page). See [redesign-playbook.md](references/redesign-playbook.md):

1. **Baseline audit & boundary check:** run `node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs <target-path>` to separate compliant parts from legacy debt on the host page. Keep incremental additions 100% DATABI-compliant without rewriting unrelated legacy blocks; integrate cleanly into existing `Card` + `<Separator />` or `<Tabs>` seams.
2. **Level 1 — Reuse without building:** check [components-catalog.md](references/components-catalog.md) first. Never reinvent modals, checklists, search bars, config summaries, bulk bars, date pickers, accordions, or native controls (`<select>`, `<input type="checkbox">`, `<input type="date">`).
3. **Level 2 — Extend an existing DATABI component:** if an approved component covers ~80% of the requirement, add a backward-compatible prop (e.g., `fillHeight`, `descriptionAction`, `belowSearch`, `singleLine`) instead of forking it.
4. **Level 3 — Build new on a `shadcn` primitive adapted to DATABI:** only when no DATABI component covers the pattern. Check `apps/databi-client/src/components/ui/` first; if the base primitive is missing, invoke the `shadcn` skill and wrap it with DATABI tokens (`h-9`, `font-normal` over base `250`, `--databi-primary`, `--color-error`, `motion-safe`/`motion-reduce`, `es.ts`).
5. **Level 4 — Promote if usable in >= 2 views:** any cross-cutting component belongs directly under `src/components/` or `src/components/appModals/` (never buried inside a page folder) and must be registered in [components-catalog.md](references/components-catalog.md) and `2026-11-28-Refactorizacion/requerimientos.md`.

## 3. The 12 Non-Negotiable DATABI Invariants

1. **100% real vertical fill:** main page cards and inner modal bodies use `flex min-h-0 flex-1 flex-col` (plus `content-start` on CSS Grid) down to the pinned footer; never leave dead whitespace or `max-h-52` caps inside full-height modals.
2. **Unified modal geometry & header (`Plantillas` standard):** every modal uses `w-[95vw] sm:w-full sm:max-w-4xl`, default `DialogContent gap-4` + `SeccionTitleGroup` without `balancedSpacing`, `<DialogTitle>`/`<DialogDescription>`, sentence-case title without repeating context, logger-style subtitle metadata, and trailing controls (`descriptionAction`) aligned to the subtitle row.
3. **Horizontal footer & `< 640px` mobile parity:** `ModalFooter` stays `flex-row` on all viewports (`leadingContent` on the left via `mr-auto`, actions on the right in the same row). Bulk actions live in a pinned top `SelectionBulkBar` (open only when `selected > 1`). Below `640px`, list rows with `> 2` actions collapse into a `⋮` (`EllipsisVertical`) `DropdownMenu`.
4. **Zero modal-over-modal:** configuration previews use a lazy inline `ExpandableListItem` accordion (at most 1 item expanded at a time).
5. **Typography, alignment & 1-word CTAs:** preserve light base weight `250`, `font-normal` on selects/checkboxes, shared `h-5` label rows when a neighbor has an `(i)` tooltip, `h-9` (`36px`) controls, and `36px` `ActionButton` with **1-word verb labels** (`"Crear"`, `"Agregar"`, `"Guardar"`, `"Filtrar"`, `"Enviar"`, `"Imprimir"`, `"Organizar"`).
6. **Continuous loading & centered modal/exact skeletons:** never skeletonize static titles, tabs, or labels; never flash intermediate empty states during auto-selection (`ReportControls` mounted + `<Skeleton className="h-9" />` from frame 1). Center every modal loading state inside its container (`<TableState icon={<Spinner className="size-8 text-muted-foreground" />} className="min-h-0 flex-1" />` or centered `LoadingState`), wrap skeleton-to-data transitions in `SkeletonTransition`, and render metadata skeletons inside `<StatItem>` with `<Skeleton className="my-0.5 h-3 ..." />`.
7. **Compositor-only accessible motion:** animate only `opacity`/`transform` or `.expandable-list-content` (`closed <-> open` via `requestAnimationFrame` on enter, `exitingIds` before unmount on exit); never use `transition-all` or the `0.01ms` reduced-motion hack.
8. **Overflow-only tooltips:** in tables and list cards (`TruncatedTooltipText`, `ActivityResourceLabel singleLine`), open a tooltip **only** when `scrollWidth > clientWidth + 1`.
9. **Exclusive selects hide used options:** in mutually exclusive selectors (e.g., `Moneda de origen` in currency links), filter out already-linked origins rather than rendering them disabled.
10. **Menus & zero-redundancy copy:** standardize `Visor` -> `Columnas y filas` across table viewers; use typographic ellipsis `…` (never `...`); keep zero hardcoded JSX strings; move explanatory notes into `(i)` tooltips instead of verbose subtitles.
11. **Decoupled 3-layer localization:** declare closed `as const` key tuples in `packages/sharedtypes`, enforce Spanish completeness in `apps/databi-client/src/i18n/es.ts` via `satisfies Record<..., string>`, and route Logger details through shared domain presenters (passing `omitHiddenColumns: true` for report logs).
12. **Zero memo-breaking defaults:** never use inline `= new Set()` or `= []` default props on `DataTable`; isolate expensive lookups (e.g., `useCountries`) per field type; evaluate accordion summaries lazily.

## 4. On-Demand Reference & Blueprint Map

Load **only** the files relevant to your task (1 level deep):

| Task scope | Read first | Starting blueprint |
| --- | --- | --- |
| Pick, extend, or build a component | [components-catalog.md](references/components-catalog.md) | — |
| Add a new section/tab inside an existing page | [redesign-playbook.md](references/redesign-playbook.md) | [section-addition.tsx](templates/section-addition.tsx) |
| Redesign an entire existing page | [redesign-playbook.md](references/redesign-playbook.md) | [page-viewer-shell.tsx](templates/page-viewer-shell.tsx) |
| Build/fix list, bulk, or preview modals | [modals-and-responsive.md](references/modals-and-responsive.md) | [modal-searchable-list.tsx](templates/modal-searchable-list.tsx) |
| Build/fix step or form modals | [modals-and-responsive.md](references/modals-and-responsive.md) | [modal-form-steps.tsx](templates/modal-form-steps.tsx) |
| Fix skeletons, initial load, or animations | [motion-and-loading.md](references/motion-and-loading.md) | [page-viewer-shell.tsx](templates/page-viewer-shell.tsx) |
| Align menus, microcopy, i18n, or Logger | [copy-menus-i18n-logs.md](references/copy-menus-i18n-logs.md) | — |
| Pre-delivery self-review | [anti-patterns.md](references/anti-patterns.md) | — |

## 5. Definition of Done — 4-Layer Enforcement Pipeline

Do not report any UI or cross-layer task done until all 4 layers pass:

1. **Layer 1 — Contracts & Types:** compile SharedTypes cleanly if edited (`pnpm --filter './packages/sharedtypes' exec tsup --clean` — **never** `run build`), run `typecheck`, and confirm `satisfies` compiles.
2. **Layer 2 — Static Invariant Audit (< 2 s):**
   ```powershell
   npm --prefix apps/databi-client run audit:ui
   ```
   Zero errors on touched files. When editing this skill, run `--sync-mirror` and `eval-skill-competence.mjs`.
3. **Layer 3 — Lint & Tests (run sequentially on Windows PowerShell):**
   - `apps/databi-server`: `npm run typecheck`, `npx eslint <files>`, `node --import tsx --test --test-concurrency=2 <suites>`.
   - `apps/databi-client`: `npx tsc --noEmit --incremental false`, `npx eslint <files>`, affected test suites run one by one (`featureDocs.test.cjs`, `logsPage.test.cjs`, `dataTable.test.cjs`, `companyAdvancedSettings.test.cjs`, `createCompanyUser.test.cjs`).
4. **Layer 4 — Real Browser Gate (mandatory for layout/CSS/modal changes):** verify via the `browser` subagent at **`1280x800`** and **`390x844`**: zero console/Radix errors, zero horizontal overflow, full vertical fill, 1-row `ModalFooter` on mobile, exact skeleton dimensions, smooth motion, and overflow-only tooltips.

## 6. Environment & Privacy Guardrails

Never print `.env`, tokens, credentials, or expose resource names/IDs when `canReadResourceNames === false`. On Windows PowerShell 5.1, chain commands with `;` and check `$LASTEXITCODE` (never `&&` / `||`), and run `pnpm install`/`add`/`remove` with `BypassSandbox: true`.

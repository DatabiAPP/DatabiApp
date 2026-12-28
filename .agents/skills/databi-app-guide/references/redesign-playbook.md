# Playbook: Full-Page Redesigns & Incremental New Sections

Follow the matching track below whenever you **Track A: redesign an entire existing page** or **Track B: add a new section, tab, filter, card, or modal into an existing (possibly legacy) page**.

---

## Step 0 — Mandatory Brand & Surface Archetype Gate (Before Editing)

Read [brand-identity.md](brand-identity.md) and classify every surface before writing JSX:
- **Tabular data (`>= 3` columns)** -> **`DataViewerProvider` + `DataViewer` (`DataTable`) + `ReportControls` + `Más acciones -> Visor -> Columnas y filas`** (extend `DataViewer` with `renderRowActions` if custom row icons are needed — NEVER hand-roll `<TableHeader>` or `<table>` on dashboard pages).
- **Primary entity lists** -> **`EntityListCard`** (`ParameterCardShell` + `EntityStatusBar` left colored strip + `ParameterFilters` + 5 structural card skeletons + `<Separator />` + `<DataPagination>`).
- **Multi-section settings/forms** -> Unified `Card flex-1` + `SubseccionTitleGroup` + `<Separator />` + `SkeletonTransition` + pinned footer `"Guardar"` gated by `useHasChanges` (enabled only on real diff).
- **Modal pickers / inline configuration accordions** -> `SearchableListModalContent` + `ExpandableListItem` (zero modal-over-modal).

---

## Step 1 — Baseline Audit Before Editing (Both Tracks)

1. Run the static invariant auditor against the host page and its sibling components:
   ```powershell
   node .github/skills/databi-app-guide/scripts/audit-ui-invariants.mjs <host-page-or-folder>
   ```
2. Check the canonical feature owner in [Feature Navigation](../../../../docs/features/2026-11-28-Navegacion-de-features/requerimientos.md) for active permissions, Logger rules, and open TODOs.
3. Classify every piece of the host page into:
   - **Compliant primitives to reuse** (`Card`, `Tabs`, `SeccionTitleGroup`, `SubseccionTitleGroup`, etc.)
   - **Legacy debt to avoid copying** (`<select>`, `<input type="checkbox">`, `<input type="date">`, `general-modal-container` with `sm:max-w-lg`, verbose button text, raw `<p role="alert">`, unguarded `LoadingState` hiding static headers)

---

## Track A — Full-Page Redesign (All 8 Page Blocks)

Inventory and upgrade every block systematically:
1. Header (`SeccionTitleGroup` + `ActionButton responsive`)
2. Outer workspace (`flex min-h-0 flex-1 flex-col gap-4 p-4 pb-20 md:pb-4` + `Card flex-1 min-h-0`)
3. Filters, search (`SearchInput`), dropdowns (`Select`/`FilterSelect`), dates (`DatePicker`)
4. Data surface matched to archetype (`DataViewer` + `ReportControls` + `Más acciones -> Visor -> Columnas y filas` for tables; `EntityListCard` + `ParameterFilters` + 5 card skeletons for entity lists)
5. Modals & submodals (`SearchableListModalContent` / `ReportDialogContent`, `ModalFooter`, zero modal-over-modal)
6. Continuous initial load, atomic dependent skeletons, and `SkeletonTransition`
7. Microcopy, tooltips (overflow-only), and `es.ts` localization
8. Audit logger coverage (`2026-11-28-Loggers`)

Starting blueprint: [page-viewer-shell.tsx](../templates/page-viewer-shell.tsx).

---

## Track B — Incremental Addition (Adding a New Section, Tab, Card, Filter, or Modal to an Existing Page)

When adding a new capability **without** redesigning the whole page, prevent two classic mistakes: *(1) reinventing components that already exist elsewhere in DATABI, and (2) copying legacy habits from an unmigrated host page.*

1. **Check the repo catalog FIRST, not only the host page:**
   - Look up the new block in [components-catalog.md](components-catalog.md) (Levels 1-4 below). Never imitate `<select>`, `<input type="checkbox">`, `<label class="grid">`, or narrow modals if the host page still has them.
2. **Choose the right structural seam:**
   - **Adding a sibling configuration block inside a unified `Card`:** follow [section-addition.tsx](../templates/section-addition.tsx). Place `<Separator />` -> `<section className="grid min-w-0 gap-3">` -> `<SubseccionTitleGroup title={...} Icon={...} balancedSpacing action={...} />`, and wire into the card's single footer `"Guardar"` button when sharing save semantics: enable `"Guardar"` **only** when at least one authorized section has `hasChanges` (`useHasChanges` / structural baseline diff) and persist only the dirty sections (keeping each section's API permissions independent).
   - **Adding a new tab to a tabbed page:** reuse `<TabsList>` + `<TabsTrigger>` + `<TabsContent className="min-h-0 flex-1">` (inherits `.databi-reveal`), with `<Card className="flex min-h-0 flex-1 flex-col gap-4 p-4">` inside.
   - **Adding a collapsible block alongside existing blocks:** use `ExpandableListItem` collapsed by default, enforcing 1 expanded block at a time when sibling accordions exist.
   - **Adding a modal/drawer triggered from an existing page:** always build the new modal strictly to the `Plantillas` standard ([modal-searchable-list.tsx](../templates/modal-searchable-list.tsx) or [modal-form-steps.tsx](../templates/modal-form-steps.tsx)) even if older modals on that page are still unmigrated.
   - **Adding a filter/control row or action:** align labels at `h-5` when an `(i)` tooltip sits beside one control; put single-action verbs (`"Crear"`, `"Agregar"`, `"Filtrar"`) on `ActionButton h-9`; group table/viewer actions inside `Visor` -> `Columnas y filas`.
3. **Wire cross-layer rules from Day 1:**
   - Independent permission checks (`hasPermission(...)`) + continuous `SkeletonTransition` only for dynamic fields (keep static `<SubseccionTitleGroup>` and `<Label>` rendered immediately).
   - Add audit logging (`2026-11-28-Loggers`) for any mutation or sensitive read, and register closed `as const` filter keys in SharedTypes + `es.ts` `satisfies`.
4. **Enforce clean scope on exit (Boy-Scout Boundary):**
   - Leave unrelated legacy blocks intact unless requested, **fix any existing violation in files you touch**, and run `npm --prefix apps/databi-client run audit:ui` to confirm **0 errors** across your diff.

---

## Step 2 — Mandatory 4-Level Decision Matrix (Before Coding)

Complete this check for every UI block being added or redesigned (strict order — never skip a level):

| UI block / requirement | Decision level | Exact target | Debt prevented or removed |
| --- | --- | --- | --- |
| *(e.g. date filter in legacy page)* | **1 — Reuse** | `DatePicker` (`ui/date-picker.tsx`) | Avoids `<input type="date">` |
| *(e.g. list modal + bulk actions)* | **2 — Extend** | `SearchableListModalContent` (`belowSearch`) + `SelectionBulkBar` | Avoids bespoke modal shell or footer bulk buttons |
| *(e.g. segmented view toggle)* | **3 — New on `shadcn`** | `ToggleGroup` wrapped with DATABI `h-9` + `font-normal` tokens | Avoids unstyled custom pill buttons |
| *(e.g. reusable summary block)* | **4 — Promote** | Place in `src/components/appModals/` + update catalog & spec | Avoids trapping reusable UI inside one page folder |

### Level 3 Rules (Creating a New Component on `shadcn`)
1. Confirm in [components-catalog.md](components-catalog.md) that neither an existing component nor an additive prop satisfies the need.
2. Inspect `apps/databi-client/src/components/ui/`: reuse existing `shadcn` primitives if already present.
3. If the base primitive is missing, run the `shadcn` skill to add it, then adapt it immediately to DATABI tokens:
   - Heights: `h-9` (`36px`) desktop controls, `[@media(pointer:coarse)]:min-h-11` for touch list checkboxes.
   - Weight & borders: light base weight `250`, `font-normal` on selects/checkboxes, CSS variables (`--databi-primary`, `--color-error`, `border-border`, `text-muted-foreground`) — zero hardcoded hex colors.
   - Motion & a11y: `motion-safe:` + `motion-reduce:transition-none`, keyboard navigation, `Escape` dismissal, `:focus-visible` ring, localized labels in `es.ts`.

### Level 4 Rules (Component Placement & Promotion)
- **Usable in >= 2 pages or modals?** Create directly under `src/components/` or `src/components/appModals/` with generic domain-free props, and document it in [components-catalog.md](components-catalog.md) and [`2026-11-28-Refactorizacion/requerimientos.md`](../../../../docs/features/2026-11-28-Refactorizacion/requerimientos.md).
- **Strictly single-feature?** Place in the feature's component folder, composed 100% from approved DATABI/`shadcn` primitives.

---

## Step 3 — Cleanup & Verification

1. Remove dead local components, unused props, duplicate CSS rules, and orphan `es.ts` keys.
2. If the page uses `ActionButton responsive` (mobile FAB), ensure `pb-20 md:pb-4` on the root page container so the FAB never obscures pagination or footer CTAs on mobile.
3. Pass all 4 Verification Layers in [SKILL.md §5](../SKILL.md#5-definition-of-done--4-layer-enforcement-pipeline) (Types -> Static Audit -> Lint/Tests -> Browser `1280x800` & `390x844`).
4. Sync `plan.md`, `requerimientos.md`, and `validacion.md` in the owning feature spec, and verify with `node --test apps/databi-client/tests/featureDocs.test.cjs`.

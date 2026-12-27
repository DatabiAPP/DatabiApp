# Animations, Initial Loading, and Skeletons

Aligned with modern web guidance and verified across **Registros de actividad**, **Listados generales**, **Reportes**, and **Gestión de empresas**.

## 1. Skeleton Discipline & Continuous Loading

1. **Never skeletonize static chrome & NEVER build generic full-page route skeletons (`Configuración avanzada` gold reference):**
   - **Gold standard:** **`Configuración avanzada`** (`apps/databi-client/src/components/companies/CompanyAdvancedSettingsTab.tsx`). Every page across DATABI (reference views and new views alike) MUST render the maximum amount of real static chrome immediately on frame 1: `SeccionTitleGroup` (title + subtitle + icon), `Card` frame, `TabsList`, `SubseccionTitleGroup`s, `ReportControls`, `SearchInput`, **all filter `<FilterSelect>` controls**, red `FilterX`, `<Separator />`s, `<Label>`s, and disabled primary action controls — never conditionally hiding or popping in filter controls/sections after permissions or roles finish loading.
   - **Hard ban on generic route placeholders:** `(dashboard)/loading.tsx` MUST NEVER render a generic full-page skeleton of fake titles, subtitles, CTA buttons, filter bars, and card rows. Keep route transitions crisp via `SidebarLinkPendingHint` (`useLinkStatus`) on the clicked link and `return null` in `(dashboard)/loading.tsx` so the previous screen stays clean until the target route mounts its real static chrome.
   - Apply `<Skeleton>` **strictly** to server-dependent values and selectors (`aria-busy="true"`, `inert`, `motion-reduce:animate-none`).
   - **Zero staggered element-by-element pop-in:** reveal related dynamic sections atomically inside ONE `.databi-reveal` / `SkeletonTransition` wrapper. Whenever a late-arriving dynamic block is genuinely unavoidable, animate its entrance smoothly using `.databi-reveal` or `.expandable-list-content` (never abrupt raw DOM pops).
2. **Page-scoped modal pre-hydration (zero loading wait on modal open):**
   - Whenever a list page or `"Crear"` button opens a modal whose reference catalog is company-scoped and shared across rows (e.g., `getDelegableCompanyPermissionsCached` + `policy` on **Roles y permisos**, `getCompanyRolesCached` + Redux `companiesById` on **Usuarios**, preloaded row details on **Registros de actividad**), prefetch that catalog in parallel during page hydration.
   - Clicking a list card or `"Crear"` MUST open the modal with data already hydrated (**`0ms` spinner**). Reserve modal `<TableState>` spinners strictly for truly per-row or heavy on-demand payloads (e.g., `ManageUserCompaniesModal` memberships for arbitrary users, PDF/Excel previews, or fallback retry if prefetch failed).
2. **Continuous auto-selection loading (`Registros de actividad` standard):**
   - In views that auto-select the initial data source/table/report (**Listados generales**, **Reportes**):
   - **Never** flash intermediate empty prompts (`"Selecciona una base de datos..."`, `"No hay fuentes..."`) during session/permission hydration or catalog loading.
   - **Never** flicker `<Select>` -> `<Skeleton>` -> `<Select>`: show `<Skeleton className="h-9 w-full" />` from frame 1 until permissions and options resolve.
   - Keep `<ReportControls>` mounted from frame 1 so `Ocultar controles` never pops in/out.
   - **Entity card lists (`Parámetros` / `Fuentes de datos` standard):** render `SKELETON_COUNT = 5` structural `EntityListCard loading` skeletons (including the left `EntityStatusBar` skeleton, title/metadata bars, and counter placeholders) while keeping search/filter controls visibly mounted and disabled, then swap to real cards wrapped in `.databi-reveal`. Never replace an entity list with a bare centered spinner.
   - **Abort-safe async hydration:** always reset async state on `companyId`/navigation changes and distinguish `AbortError` cleanup from remounts so rapid route switching never leaves a selector stuck in `<Skeleton>` indefinitely.
   - Show a single centered loading state in initial `DataViewer` viewports (before first layout measurement) and modal loading sections (`<TableState icon={<Spinner className="size-8 text-muted-foreground" />} ... className="min-h-0 flex-1" />`); never left-align modal loaders and never render two `"Cargando datos"` banners simultaneously.
3. **Zero-CLS geometry-matched skeletons:**
   - **`h-9` selectors/inputs:** `<Skeleton className="h-9 w-full" />`.
   - **`ReportControls` dynamic title:** `<Skeleton className="h-5 w-36" />` next to `NotepadText className="size-4"`.
   - **`StatItem` metadata (`totalItems`, `lastSync`):** reuse `<StatItem inline icon={...}>` itself wrapping `<Skeleton className="my-0.5 h-3 w-9" />` (count) and `<Skeleton className="my-0.5 h-3 w-16" />` (date) — `inline` avoids `<div>` inside `<p>` hydration warnings while keeping identical `.icon-xs` (`12px`), `.text-detail` (`mt-0.5 gap-1`), and `16px` line height. Never pair `size-4` icons with `h-4` bars.
4. **Atomic reveal for dependent cascades:**
   - Cascading dropdowns (`Provincia` / `Cantón` / `Distrito`) stay synchronized in `<Skeleton className="h-9 w-full" />` until all dependent catalogs resolve, then reveal together via `SkeletonTransition` (never one by one).
5. **Mandatory `SkeletonTransition` fade-in:**
   - Wrap every `Skeleton -> ready` transition in `<SkeletonTransition>` (`src/components/ui/skeleton.tsx`), applying `.databi-reveal` (`opacity`/`transform`, compositor-only). Never place an inline `<Spinner>` inside a disabled `<Select>`.

## 2. List, Accordion, and Conditional Column Motion

1. **Accordions & collapsible sections (`.expandable-list-content`):**
   - Transitions `grid-template-rows: 0fr <-> 1fr` over a `min-h-0 overflow-hidden` child (`200ms–280ms`, `data-state="closed" | "open"`), setting `aria-hidden` and `inert` while closed.
   - Repeated long configuration blocks (`Cliente` / `Artículos`, Templates, Report Files) start **collapsed by default** and enforce **1 expanded item at a time**.
2. **Dynamic list add/remove motion (e.g., `Vínculos entre monedas`):**
   - **Enter:** mount new item with `data-state="closed"` (`newlyAddedId`) and flip to `"open"` inside `requestAnimationFrame`.
   - **Exit:** mark item in `exitingIds` -> transition `data-state="closed"` + `inert` -> exclude logically from active validation/save immediately (`activeItems`) -> unmount after transition timer (or immediately when `prefers-reduced-motion: reduce`).
3. **Horizontal reveal/collapse of sibling columns (e.g., `Multimoneda`):**
   - To reveal right-to-left and exit left-to-right cleanly without diagonal jumps or wrapping text:
     - Animate `grid-template-columns` with `cubic-bezier(0.22, 1, 0.36, 1)` (never animate `gap`; place `md:pl-4` inside the collapsible column).
     - Apply `whitespace-nowrap` on inner controls plus subtle `opacity`/`translateX`.
4. **Stable control icons:**
   - Chevrons and leading action icons must stay anchored (`shrink-0`) and never slide toward center when toggled.

## 3. Motion Performance & `prefers-reduced-motion`

- **Compositor-only:** animate `opacity` and `transform` (`translate`/`scale`). Never use `transition-all`, and never animate `width`, `height`, `max-height`, `top`, `left`, or `margin`.
- **Canonical timings:** `--transition-fast` (`120ms`), `--transition-normal` (`180ms`), modal close (`150ms`), collapsible rows (`200ms–280ms`).
- **Proper reduced-motion handling:**
  - Guard spatial transforms (`zoom`, `slide`, `translate`, `scale`) with `motion-safe:` / `@media (prefers-reduced-motion: no-preference)`.
  - Under `prefers-reduced-motion: reduce`, degrade gracefully to `motion-reduce:duration-100` fade or `motion-reduce:transition-none` / `motion-reduce:animate-none` while keeping focus rings and final visible state intact. Never use the global `* { animation-duration: 0.01ms }` hack.
- **Stable table memoization:**
  - Use module-level constants (`EMPTY_SELECTED_KEYS`) instead of inline `= new Set()` or `= []` default props so `DataTable` never busts `useMemo` or re-triggers skeletons.

# Modals, Dialogs, and Responsive Behavior

Canonical reference derived from [`2026-12-01-Modales-y-dialogos/requerimientos.md`](../../../../docs/features/2026-12-01-Modales-y-dialogos/requerimientos.md) and the twin **Plantillas** (`ReportTemplatesList.tsx`) / **Archivos de reportes** (`ReportFilesList.tsx`) modals.

## 1. Standard Geometry & 100% Vertical Fill

- **Single app-wide modal width:** `w-[95vw] sm:w-full sm:max-w-4xl` (matching Logger). Never use `sm:max-w-lg`, `max-w-2xl`, `sm:max-w-3xl`, or `sm:max-w-5xl`.
- **Opaque surface & focus cleanliness:** Keep modal surfaces opaque (`bg-card` / `bg-background`) so table text never bleeds through mid-transition, and use `onOpenAutoFocus` whenever an `(i)` tooltip trigger sits near the top so opening the modal never leaves a floating tooltip covering row 1.
- **Heights by modal role (3-tier ZERO empty-to-filled jump rule):**
  - Searchable lists, tables, document previews, bulk/column editors, **and ANY modal with dynamic or async-loaded lists/permissions** (`CreateCompanyRoleDialog`, `Permisos del rol`, `ManageUserCompaniesModal`, `Historial de cambios`): **fixed `h-[90vh] max-h-[90vh]`** from frame 1 (**`0px` jump** when loading resolves — NEVER `min-h-[60vh]` on dynamic async loaders!).
  - Static/synchronous forms OR fixed-field forms whose `h-9` skeletons reserve exact final field height (`Crear plantilla`, `CreateCompanyUserModal` — `0px` jump without giant white void): `min-h-[60vh] max-h-[90vh]`.
  - Confirmations, notifications & single-field quick actions (`ConfirmModal`, `Cambiar rol`): `min-h-[14rem]` while keeping the exact same `sm:max-w-4xl` width.
- **Full vertical stretch down to the footer (critical invariant):**
  - Body container uses `flex min-h-0 flex-1 flex-col overflow-hidden` (or `overflow-y-auto overscroll-contain` for scrollable forms).
  - Every primary body child (`ColumnSelectionChecklist fillHeight`, `DataViewer`, `PdfCanvasViewer`, Excel table, summary preview box in `ReportTemplateDialog`) must use `min-h-0 flex-1` so there is no dead gap above `ModalFooter`.
  - Any CSS Grid with `flex-1` **must include `content-start`** so short lists keep natural row height instead of stretching tracks vertically.
  - Center every modal loading section horizontally and vertically inside its container using `<div role="status" aria-busy="true" className="flex min-h-0 flex-1"><TableState icon={<Spinner className="size-8 text-muted-foreground" />} text={...} className="min-h-0 flex-1" /></div>` (never `<LoadingState className="flex-1" />`).
  - **Structured empty-state containers & zero modal growth:** Modals stay fixed at `h-[90vh] max-h-[90vh]` and NEVER grow; scrolling happens strictly inside bounded subcontainers (`min-h-0 flex-1 overflow-y-auto`). Never render bare muted `<p>` text floating in a large blank modal void — fill remaining vertical space with a centered bordered message container (`EmptyState`/`TableState` inside a `rounded-lg border` container), and use a compact card-height bordered message container (`min-h-[62px] rounded-lg border`) when an upper entity list (e.g., `"Empresas actuales"`) has zero linked rows.
  - Never hardcode `max-h-52` or similar caps inside `h-[90vh]` modals.

## 2. Unified Modal Header (`Plantillas` Standard)

- Default `DialogContent` (`gap-4`) + `<DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">` + `<DialogTitle className="sr-only">` + `<SeccionTitleGroup>` **without `balancedSpacing`**.
- **Title:** sentence case (capitalize first letter and acronyms only), concise, without appending view names (e.g., **`"Generar reporte"`**, **`"Plantillas"`**, **`"Archivos de reportes"`**, **`"Poblar columna específica"`**).
- **Contextual subtitle with mandatory icon tooltips:** use `ActivityResourceLabel` (`contextOnly`, `showContextValues`) or `<StatItem inline icon={...} iconTooltip={...}>` (or an inline `<span>` `<Tooltip>` wrapper — never block `<div>`/`<p>` inside `SeccionTitleGroup` `<p>`) so **every** subtitle icon+value pair (`User`, `Building2`, `Users`, `ShieldCheck`, `Database`, `Table2`, `NotepadText`, `Mail`) carries a localized `<Tooltip>` explaining what entity the text describes (never leave bare unlabeled icons beside subtitle text, and avoid multi-sentence helper prose).
- **Trailing subtitle controls (`descriptionAction`):** render `ReportControlsToggle` or `(i)` limits tooltips via `descriptionAction` on `SeccionTitleGroup` / `ReportDialogContent` so they align cleanly on the subtitle row without disturbing title-to-subtitle spacing.

## 3. Twin Pattern for Searchable List Modals (`SearchableListModalContent`)

See complete blueprint in [modal-searchable-list.tsx](../templates/modal-searchable-list.tsx):

1. **Consistent labeled filter bars (app-wide Image 5 standard):** Render visible `<Label>` headings above `SearchInput` and every `FilterSelect` aligned on `items-end` with red `FilterX` or `SelectionActionButtons` (`ListChecks` / `ListX`) — omit `hideSearchLabel` on filter bars and pair multi-control filter bars with `<SubseccionTitleGroup ordinal={1} title="Seleccione filtros" />` when heading a structured list/console modal.
2. **Pinned top bulk bar (`belowSearch`):** pass `SelectionBulkBar` into `SearchableListModalContent`'s `belowSearch` prop so it **stays pinned above the list scroll container**. Expand it **only when `selectedCount > 1`**.
3. **Stacked icon-text cards (`ExpandableListItem` Option 3A, matching `DataSourceCard`):**
   - Selectable left avatar (`selectable`, `selected`, `selectionMode={selectedCount > 0}`, `onSelectedChange`): reveals circle/check cleanly on hover or active selection without reserving an extra column.
   - Line 1: `<TruncatedTooltipText text={...} />` only (zero `<Badge>` pills for format, status, or role).
   - Metadata rows below title: stacked one-icon-per-row `<StatItem inline icon={...} iconTooltip={...}>` items inside `<span className="flex min-w-0 flex-1 flex-col gap-0.5">` (format, non-completed status, data source, report, date, or read-only role — matching `DataSourceCard`), keeping overflow-only tooltips on truncated text.
   - Entity-list modal card actions (`EntityListCard`): use crisp `36x36` icon-only `ActionButton` (`variant="outline"`, zero button text, `aria-label` + `<Tooltip>`), keeping protected/disallowed actions visible and disabled with their `<Tooltip>` reason instead of a restriction `<Badge>`.
   - Vertical divider before chevron `⌄`; allow **at most 1 expanded item at a time**, and evaluate accordion details (`ConfigurationSummaryGrid`) lazily only when expanded.
   - **Zero modal-over-modal:** never open a nested dialog to preview configuration before loading/inspecting an item.
4. **Exclusive multi-select batch pickers & cross-entity admin consoles (zero modal-over-modal):**
   - **Exclusive multi-select pickers** (e.g., `"Desde compañía"` / `AddCompanyUsersModal`): exclude already-assigned members server-side (`excludeCompanyId`), place any shared batch selector (e.g., `"Rol inicial"` `<Select>` pre-hydrated from the host page, `h-9` with visible `<Label>` above) inline inside `filters` directly between `SearchInput` and `SelectionActionButtons` (never in a separate bordered `belowSearch` pill box), retain selections across server pages, show selected count in `ModalFooter.leadingContent` (`StatItem icon={ListChecks}`), and submit with danger `"Cancelar"` + plain 1-word `"Agregar"` (zero `primaryIcon`).
   - **Cross-entity admin consoles** (e.g., `"Gestión avanzada"` / `CompanyUsersAdvancedModal`): list parent entities in `ExpandableListItem` rows (collapsed by default, max 1 open at a time, lazy-loaded children on expand), support inline `size="xs"` `<Select>` updates, show an exclusive inline `"+ Vincular"` bar for unassigned target entities, and execute both child-removal and account-deletion confirmations **inline via `.expandable-list-content`** — never opening `ConfirmModal` or a second `Dialog` on top of the modal.
5. **Mobile responsiveness (`< 640px`):**
   - Detect viewport with `useIsMobile(640)`.
   - Collapse rows with `> 2` actions into a single `⋮` (`EllipsisVertical`) `<DropdownMenu>` on `< 640px` so titles and metadata stay readable.
   - Pass `isMobile` to `SelectionBulkBar` so bulk CTAs show compact icon + `<Tooltip>` on `< 640px`.

## 4. `ModalFooter` & Multi-Step Form Alignment

- **`ModalFooter` horizontal mobile invariant:** `flex-row shrink-0 flex-wrap items-center justify-end gap-2 pt-4`. `leadingContent` (`mr-auto`) MUST always pass a descriptive `iconTooltip` on `StatItem` counters (e.g., `"Permisos seleccionados"`, `"Empresas vinculadas"`) — never render an unexplained raw icon + digit — staying opposite the primary action button on the **same row even at `390px`**.
- **Dirty-state `"Guardar"` invariant (all edit modals & forms):**
  - Every modal whose primary CTA is `"Guardar"` MUST pass `primaryDisabled={!hasChanges || saving || ...}` (derived from **`useHasChanges`** in `apps/databi-client/src/hooks/useHasChanges.ts` or an equivalent structural baseline diff such as `roles-y-permisos` grant sets or `ColumnPopulationModal` pending edits).
  - **Lifecycle contract:** hydrate server data -> capture baseline with `setOriginal(snapshot)` (never treat initial prefill as a change) -> re-disable immediately if the user reverts back to baseline -> call `setOriginal(savedState)` after in-place saves (modals that stay open or transition Create -> Edit like `DataSourceModal`) -> call `resetOriginal()` on close or entity/company change.
  - **Submit guard:** mirror the check in `onSubmit` (`if (!hasChanges || saving) return;`) so pressing `Enter` cannot fire a no-op mutation or empty Activity Log entry.
  - **Scope boundary:** pure creation dialogs (`"Crear"`) and non-persistence actions (`"Filtrar"`, `"Enviar"`, `"Descargar"`, `"Restaurar"`) gate on required fields/selection rather than edit diff — unless the dialog switches into Edit mode in place (`DataSourceModal`), which immediately activates the dirty-state gate.
- **Horizontal `TabsList` on mobile:** Keep `TabsList` single-row (`flex-nowrap overflow-x-auto`) with `whitespace-nowrap shrink-0` triggers so 2-tab headers never stack vertically at `390px`.
- **Permission & capability editors (`RolePermissionGroups`):** Render resource/action permission matrices as a 2-column CSS Grid of resource cards with **pinned `SearchInput` + `SelectionActionButtons` outside the scroll area**, `pb-4` inside the scroller, **zero nested double `overflow-y-auto` wrappers**, wide or organization-level groups (`> 6` checkboxes such as `Registros de actividad`, and `organization` / `"Compañía"`) spanning **`sm:col-span-2`** with an inner 2-column checkbox grid, **concise child labels** (never repeating the parent card noun), and **tooltip restraint** (omit redundant `(i)` tooltips on self-explanatory resource card titles; reserve tooltips for the header scope warning `(i)`, locked resource `Lock` `"Protegido"`, icon-only controls, and footer counter `iconTooltip`).
- **Localized placeholders:** Every free-text `<Input>` inside forms and modals MUST provide a localized `placeholder` from `apps/databi-client/src/i18n/es.ts`.
- **Mobile primary-CTA FAB parity & zero dual-FAB collision (`< 640px`):** Never render two `ActionButton responsive` buttons in the same `SeccionTitleGroup` (both stack on `fixed bottom-4 right-4`, hiding the first CTA!). Keep ONE mobile FAB (`Más acciones` or single primary CTA) exposing all header actions (`Crear`, `Historial`, `Visor`).
- **Extra-UI triage rule:** Every non-reference badge, `Alert` banner, or multi-line prose block in a modal must be classified: **delete** clearly redundant clutter (e.g., a role `<Badge>` above an editable role `<Select>` or 2-line subtitle prose already covered by `Crear plantilla` icon context), and **log** ambiguous potentially useful items in the feature spec `TODO`.
- **Page-scoped modal pre-hydration:** Prefetch company-wide catalogs (`delegablePermissions`, `companyRoles`, `policy`) when the host page mounts so clicking any list item or `"Crear"` opens the modal immediately with hydrated options/permissions (`0ms` loading spinner).
- **Step forms (`ordinal={1}`, `ordinal={2}` — strict `Crear plantilla` pixel contract):**
  - Match live **`Crear plantilla`** (`ReportTemplateDialog.tsx`) pixel-for-pixel in every creation dialog (`Crear usuario`, `Crear rol personalizado`, `Crear plantilla`):
    1. Icon-only contextual subtitle (`ActivityResourceLabel` or `[Icon] <entity name>`, zero multi-line prose paragraphs).
    2. Numbered `<SubseccionTitleGroup ordinal={1} balancedSpacing />` and `<SubseccionTitleGroup ordinal={2} balancedSpacing />` separated by an explicit **horizontal divider (`border-t border-border pt-4` or `<Separator />`)** between Step 1 and Step 2.
    3. Every form `<Input>` MUST define a concise, localized `placeholder` from `es.ts` (e.g., `"Escriba un nombre"`, `"correo@empresa.com"`); never ship blank un-placeholdered inputs.
    4. **`ModalFooter` primary CTA has ZERO icon:** never pass `primaryIcon` to `ModalFooter` (`"Crear"` / `"Guardar"` / `"Cerrar"` render as clean 1-word text buttons matching **`Crear plantilla`**).
  - Keep a consistent **`20px` (`mb-5`)** vertical gap between `SubseccionTitleGroup` and the immediately following element (built into `SubseccionTitleGroup` via `data-slot="subsection-title"`, matching **`General y conexiones` → `Origen de datos`** — do **not** stack extra `gap-2`/`gap-3`/`gap-5` on its direct parent wrapper).
  - Whenever two controls sit side-by-side and one label carries an `(i)` tooltip, wrap both label rows in `flex h-5 items-center gap-1.5` so `<SelectTrigger>` and `<Input>` stay aligned on the Y axis.
  - See blueprint in [modal-form-steps.tsx](../templates/modal-form-steps.tsx).

## 5. Embedded Document Previews (PDF & Excel)

- **PDF:** never mount a cropped `<iframe>`; use `pdfjs-dist` (`PdfCanvasViewer` with `ResizeObserver`, `devicePixelRatio`, `- / + / Ajustar` zoom, and `loadingTask.destroy()` cleanup).
- **Excel / Tables:** stretch `min-h-0 flex-1` to the footer and move row-limit notices to an `(i)` tooltip in `descriptionAction`.

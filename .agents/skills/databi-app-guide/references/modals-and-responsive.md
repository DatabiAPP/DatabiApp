# Modals, Dialogs, and Responsive Behavior

Canonical reference derived from [`2026-12-01-Modales-y-dialogos/requerimientos.md`](../../../../docs/features/2026-12-01-Modales-y-dialogos/requerimientos.md) and the twin **Plantillas** (`ReportTemplatesList.tsx`) / **Archivos de reportes** (`ReportFilesList.tsx`) modals.

## 1. Standard Geometry & 100% Vertical Fill

- **Single app-wide modal width:** `w-[95vw] sm:w-full sm:max-w-4xl` (matching Logger). Never use `sm:max-w-lg`, `max-w-2xl`, or `sm:max-w-3xl`.
- **Heights by modal role:**
  - Searchable lists, tables, document previews, bulk/column editors: `h-[90vh] max-h-[90vh]`.
  - Standard forms & step dialogs (`ReportDialogContent`): `min-h-[60vh] max-h-[90vh]`.
  - Confirmations / notifications (`ConfirmModal`): `min-h-[14rem]` while keeping the exact same `sm:max-w-4xl` width.
- **Full vertical stretch down to the footer (critical invariant):**
  - Body container uses `flex min-h-0 flex-1 flex-col overflow-hidden` (or `overflow-y-auto overscroll-contain` for scrollable forms).
  - Every primary body child (`ColumnSelectionChecklist fillHeight`, `DataViewer`, `PdfCanvasViewer`, Excel table, summary preview box in `ReportTemplateDialog`) must use `min-h-0 flex-1` so there is no dead gap above `ModalFooter`.
  - Any CSS Grid with `flex-1` **must include `content-start`** so short lists keep natural row height instead of stretching tracks vertically.
  - Center every modal loading section horizontally and vertically inside its container using `<div role="status" aria-busy="true" className="flex min-h-0 flex-1"><TableState icon={<Spinner className="size-8 text-muted-foreground" />} text={...} className="min-h-0 flex-1" /></div>` (never `<LoadingState className="flex-1" />`).
  - Never hardcode `max-h-52` or similar caps inside `h-[90vh]` modals.

## 2. Unified Modal Header (`Plantillas` Standard)

- Default `DialogContent` (`gap-4`) + `<DialogHeader className="shrink-0 [&>div>div]:h-auto [&_h2]:break-words">` + `<DialogTitle className="sr-only">` + `<SeccionTitleGroup>` **without `balancedSpacing`**.
- **Title:** sentence case (capitalize first letter and acronyms only), concise, without appending view names (e.g., **`"Generar reporte"`**, **`"Plantillas"`**, **`"Archivos de reportes"`**, **`"Poblar columna específica"`**).
- **Contextual subtitle:** use `ActivityResourceLabel` (`contextOnly`, `showContextValues`) with semantic icons (report `NotepadText`, data source `Database`, table `Table2`, recipient email `Mail` with tooltip) instead of multi-sentence helper prose.
- **Trailing subtitle controls (`descriptionAction`):** render `ReportControlsToggle` or `(i)` limits tooltips via `descriptionAction` on `SeccionTitleGroup` / `ReportDialogContent` so they align cleanly on the subtitle row without disturbing title-to-subtitle spacing.

## 3. Twin Pattern for Searchable List Modals (`SearchableListModalContent`)

See complete blueprint in [modal-searchable-list.tsx](../templates/modal-searchable-list.tsx):

1. **Zero redundant steps or pagination:** keep `SearchInput` (`hideSearchLabel`) + `SelectionActionButtons` (`ListChecks` / `ListX`) on the top bar.
2. **Pinned top bulk bar (`belowSearch`):** pass `SelectionBulkBar` into `SearchableListModalContent`'s `belowSearch` prop so it **stays pinned above the list scroll container**. Expand it **only when `selectedCount > 1`**.
3. **Max 2-line cards (`ExpandableListItem` Option 3A):**
   - Selectable left avatar (`selectable`, `selected`, `selectionMode={selectedCount > 0}`, `onSelectedChange`): reveals circle/check cleanly on hover or active selection without reserving an extra column.
   - Line 1: `<TruncatedTooltipText text={...} />` + optional concise format badge (`PDF` / `Excel`).
   - Line 2: `singleLineDescription` + `<ActivityResourceLabel singleLine ... />` (tooltip **only** on overflow).
   - Vertical divider before chevron `⌄`; allow **at most 1 expanded item at a time**, and evaluate accordion details (`ConfigurationSummaryGrid`) lazily only when expanded.
   - **Zero modal-over-modal:** never open a nested dialog to preview configuration before loading/inspecting an item.
4. **Mobile responsiveness (`< 640px`):**
   - Detect viewport with `useIsMobile(640)`.
   - Collapse rows with `> 2` actions into a single `⋮` (`EllipsisVertical`) `<DropdownMenu>` on `< 640px` so titles and metadata stay readable.
   - Pass `isMobile` to `SelectionBulkBar` so bulk CTAs show compact icon + `<Tooltip>` on `< 640px`.

## 4. `ModalFooter` & Multi-Step Form Alignment

- **`ModalFooter` horizontal mobile invariant:** `flex-row shrink-0 flex-wrap items-center justify-end gap-2 pt-4`. `leadingContent` (e.g., `<StatItem icon={ListChecks}>{selected} / {total}</StatItem>`) uses `mr-auto`, staying opposite the primary action button on the **same row even at `390px`**.
- **Step forms (`ordinal={1}`, `ordinal={2}`):**
  - Keep consistent vertical gap between `SubseccionTitleGroup` and step controls (`flex flex-col gap-2`).
  - Whenever two controls sit side-by-side and one label carries an `(i)` tooltip, wrap both label rows in `flex h-5 items-center gap-1.5` so `<SelectTrigger>` and `<Input>` stay aligned on the Y axis.
  - See blueprint in [modal-form-steps.tsx](../templates/modal-form-steps.tsx).

## 5. Embedded Document Previews (PDF & Excel)

- **PDF:** never mount a cropped `<iframe>`; use `pdfjs-dist` (`PdfCanvasViewer` with `ResizeObserver`, `devicePixelRatio`, `- / + / Ajustar` zoom, and `loadingTask.destroy()` cleanup).
- **Excel / Tables:** stretch `min-h-0 flex-1` to the footer and move row-limit notices to an `(i)` tooltip in `descriptionAction`.

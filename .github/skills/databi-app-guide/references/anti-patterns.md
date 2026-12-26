# DATABI Anti-Patterns (Never -> Always)

Cataloged from real regressions fixed during reference standardization. Run this check (and `audit-ui-invariants.mjs`) before finishing any UI change.

| # | Never (Anti-Pattern) | Always (DATABI Standard) |
| --- | --- | --- |
| 1 | Use native `<select>` or `<input type="checkbox">` | Use `<Select>` (`ui/select.tsx`), `<Checkbox>` (`ui/checkbox.tsx`), or `<Switch>` (`ui/switch.tsx`) |
| 2 | Use native `<input type="date">` | Use `<DatePicker>` (`ui/date-picker.tsx`) with **Month** and **Year** dropdowns |
| 3 | Set `sm:max-w-lg`, `max-w-2xl`, or `sm:max-w-3xl` on a dialog | Use `w-[95vw] sm:w-full sm:max-w-4xl` consistently across modals |
| 4 | Cap a `h-[90vh]` modal body/checklist with `max-h-52` | Use `min-h-0 flex-1` (`fillHeight` on `ColumnSelectionChecklist` + `content-start` on CSS Grid) |
| 5 | Use `SeccionTitleGroup balancedSpacing` in `<DialogHeader>` or ad-hoc `gap-2` | Use `Plantillas` standard: default `DialogContent gap-4` + `SeccionTitleGroup` without `balancedSpacing` + `descriptionAction` |
| 6 | Open a modal on top of a modal to preview configuration | Use a single-open lazy `ExpandableListItem` accordion + `ConfigurationSummaryGrid` |
| 7 | Place bulk action buttons in `ModalFooter` or a separate step | Mount `SelectionBulkBar` in `belowSearch` of `SearchableListModalContent`, opening only when `selected > 1` |
| 8 | Stack `ModalFooter` vertically on mobile (`< 640px`) | Keep `ModalFooter` `flex-row` with `leadingContent` (`mr-auto`) left and CTAs right on one row |
| 9 | Render 3-4 visible icon buttons per row on `< 640px` | Use `useIsMobile(640)` and collapse row actions into a `⋮` (`EllipsisVertical`) `<DropdownMenu>` |
| 10 | Render PDF previews with a cropped `<iframe>` | Use `PdfCanvasViewer` (`pdfjs-dist` + `ResizeObserver` + `- / + / Ajustar` zoom) |
| 11 | Skeletonize static headings, tabs, or `<Label>` controls | Skeletonize **only** server-dependent fields inside `SkeletonTransition` |
| 12 | Flash `"Selecciona una base de datos..."` or `<Select> -> <Skeleton> -> <Select>` | Continuous load from frame 1 (`<Skeleton className="h-9" />` + mounted `ReportControls` + 1 `<Spinner>`) |
| 13 | Build `StatItem` skeletons with `size-4` + `h-4` + `text-sm` | Wrap `<Skeleton className="my-0.5 h-3 w-9" />` inside `<StatItem>` itself |
| 14 | Attach tooltips to non-truncated list/table text | Use `TruncatedTooltipText` / `ActivityResourceLabel singleLine` (`scrollWidth > clientWidth + 1`) |
| 15 | Keep already-used mutually exclusive options visible (`disabled`) | Hide already-linked origins in sibling selects (`Moneda de origen`) for clarity |
| 16 | Apply `font-semibold` to `<Label>`, `<SelectTrigger>`, or checkboxes | Preserve base weight `250` and `font-normal` on inputs, selects, and checkboxes |
| 17 | Use `transition-all`, animate layout heights, or unmount list rows instantly | Animate `opacity`/`transform` or `.expandable-list-content` (`rAF` enter / `exitingIds` exit) with `motion-reduce:` |
| 18 | Use ASCII `"..."`, verbose CTAs (`"Aplicar filtros"`), or raw JSX strings | Centralize copy in `es.ts` with `…` (U+2026) and 1-word verbs (`"Filtrar"`, `"Crear"`, `"Enviar"`, `"Imprimir"`) |
| 19 | Patch Logger translations inline or display `Columnas ocultas` in logs | Use `AUDITABLE_*` + `satisfies` in `es.ts` + `buildReportConfigurationSummary(..., { omitHiddenColumns: true })` |
| 20 | Write `selectedRowKeys = new Set()` inline default props in `DataTable` | Use module-level constants (`EMPTY_SELECTED_KEYS`) to preserve `useMemo` stability |
| 21 | Invoke `useCountries()` or mount 50 heavy `<Select>` trees eagerly | Isolate field hooks (`CountryCategorySelect`) and evaluate accordions/editors lazily |
| 22 | Misalign adjacent `<Select>` / `<Input>` when one label has `(i)` | Wrap both sibling label rows in `flex h-5 items-center gap-1.5` |
| 23 | Copy legacy patterns when adding a **new section** inside an unmigrated page | Follow `redesign-playbook.md` Track B + `templates/section-addition.tsx`: keep the addition 100% DATABI-compliant |
| 24 | Left-align a loading spinner/label inside a modal body or section | Center every modal loading state with `<TableState icon={<Spinner className="size-8 text-muted-foreground" />} className="min-h-0 flex-1" />` |
| 25 | Dump extra wide-table free space into `Acciones` or a compact last column | Keep `Acciones` capped (`96px`) and allocate excess horizontal space across flexible data columns |

# DATABI Reusable Component Catalog

> **Golden rule:** scan this catalog top-to-bottom before creating any component. All component paths are relative to `apps/databi-client/src/components/` unless stated otherwise.

## 1. Adapted `shadcn` Base Primitives (`ui/`)

All of these primitives are **already installed and styled for DATABI** inside `apps/databi-client/src/components/ui/`:

| Primitive | Path (`ui/`) | Canonical DATABI usage |
| --- | --- | --- |
| `ActionButton` | `ui/action-button.tsx` | Primary CTAs (`variant="primary"`, `.btn-primary`, `h-9` `36px`), outline add actions (`variant="outline" color="primary"`), destructive/cancel actions (`variant="outline" color="danger"`), `responsive` mobile FAB, `loading`, and domain `icon`. |
| `Button` | `ui/button.tsx` | Row icon triggers (`variant="ghost" size="icon"`), menu triggers, and internal controls. |
| `Switch` | `ui/switch.tsx` | Binary mode toggles (e.g., `Multimoneda`, `Solo incompletas`); never use checkboxes to toggle modes. |
| `Checkbox` | `ui/checkbox.tsx` | Selection in tables, checklists, and forms (`min-h-9` / `[@media(pointer:coarse)]:min-h-11`); never raw `<input type="checkbox">`. |
| `Select`, `SelectTrigger`, `SelectContent`, `SelectItem` | `ui/select.tsx` | Single-choice dropdowns (`h-9` default, `size="sm"` `h-8`, `size="xs"` `h-7 py-0` for compact inline `DataTable` cells preserving `37px` row height; inherit base weight `250` — **never** add `font-normal`/`font-medium`/`font-semibold`/`font-bold`; never raw `<select>`). Automatically disables when no item is enabled. Supports optional `trailing?: ReactNode` on `SelectItem` (`ml-auto tabular-nums text-xs text-muted-foreground`) for right-aligned positive pending counts (`count > 0`, pairing cleanly with an `"all pending"` option instead of a separate boolean checkbox) while keeping `<SelectValue>` clean. |
| `DatePicker` | `ui/date-picker.tsx` | Single `h-9` date picker with `Popover`, month arrows, **Month** & **Year** selectors, and optional `clearable`; never `<input type="date">`. |
| `Input`, `Textarea`, `Label` | `ui/input.tsx`, `ui/textarea.tsx`, `ui/label.tsx` | `h-9` inputs paired with sibling `<Label htmlFor>` above (`flex flex-col gap-1.5`), never `font-semibold`. |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `ui/tabs.tsx` | Section tabs with built-in `.databi-reveal` panel entrance; `TabsList` stays single-row horizontal (`flex-nowrap overflow-x-auto`, never `flex-wrap`). |
| `ToggleGroup` | `ui/toggle-group.tsx` | Short segmented mode selectors (e.g., `Tabla` / `Totales`). |
| `Alert`, `AlertTitle`, `AlertDescription` | `ui/alert.tsx` | Persistent inline status/warning blocks (`mismatch`, `staleNames`, validation alerts). |
| `Badge` | `ui/badge.tsx` | Read-only pills/chips (`variant="secondary" className="font-normal"`). |
| `Skeleton`, `SkeletonTransition` | `ui/skeleton.tsx` | `Skeleton` (`motion-reduce:animate-none`) and `SkeletonTransition` (compositor-only `.databi-reveal` swap between loading and ready states). |
| `LoadingState`, `Spinner` | `ui/loading-state.tsx`, `ui/spinner.tsx` | Centered or inline loading indicator (`role="status" aria-busy="true"`). |
| `Dialog`, `DropdownMenu`, `Popover`, `Tooltip`, `Command`, `Collapsible`, `Sheet`, `Card`, `Separator`, `Avatar`, `Breadcrumb`, `Pagination`, `Sidebar`, `Table`, `Sonner`, `Chart` | `ui/*.tsx` | Core UI primitives. Only invoke the `shadcn` skill if a base primitive does not exist here, then wrap it in DATABI tokens immediately. |

## 2. Modal Shells & Dialog Building Blocks (`appModals/` and `reports/`)

| Need | Component | Path | Key props & rules |
| --- | --- | --- | --- |
| Searchable/filterable list modal (`h-[90vh] sm:max-w-4xl`) | `SearchableListModalContent` | `appModals/SearchableListModalContent.tsx` | `Plantillas` standard header (tooltipped subtitle icons), visible `<Label>` above `search` and `filters` (`items-end`, optional `filterHeader` / `(1) Seleccione filtros`), `belowSearch` (pinned `SelectionBulkBar`), `adaptiveHeight`, pinned `footer`. |
| Form, multi-step, or detail modal (`min-h-[60vh] max-h-[90vh] sm:max-w-4xl`) | `StandardModalContent` *(re-exported as `ReportDialogContent`)* | `appModals/StandardModalContent.tsx` | Generic dialog shell with zero domain coupling: opaque `bg-card`, fixed header, `DialogTitle sr-only`, `descriptionAction`, `onCloseAutoFocus`, `onOpenAutoFocus`, `bodyClassName`, scrollable body, fixed footer. |
| Grouped resource/action permission editor | `RolePermissionGroups` *(Level 4 target)* | `authorization/RolePermissionGroups.tsx` | 2-column CSS Grid of resource cards listing ONLY valid actions per resource with `<Checkbox>`, `SearchInput`, and `SelectionActionButtons`; spans `> 6`-action groups and `organization` (`"Compañía"`) across `sm:col-span-2` with an inner 2-col grid. |
| Confirmation dialog (`Confirm`, `Delete`, `Action`) | `ConfirmModal` | `appModals/ConfirmModal.tsx` | Critical/destructive confirmation (`min-h-[14rem]`, `sm:max-w-4xl`, `CircleAlert`, async `loading`). |
| Modal footer | `ModalFooter` | `appModals/ModalFooter.tsx` | Always horizontal `flex-row` on mobile/desktop: `leadingContent` (`mr-auto`, e.g., `StatItem` count), `extraButton`, `secondaryText` (`color="danger"`), `primaryText` (`36px`, `primaryType="submit"`, `primaryForm`). |
| Two-column configuration summary | `ConfigurationSummaryGrid` | `appModals/ConfigurationSummaryGrid.tsx` | 2-column label/value grid rendering chips (`TagValueList`) and sort arrows (`SortDirectionValue`). Used across Templates, Files, Create Template/Report, and Logger. |
| Sequenced step card | `StepWrapper` | `appModals/StepWrapper.tsx` | Numbered form steps with `inert`, no static `tabIndex={0}`, `180ms` transition. |
| Read-only key/value pair | `DetailField` | `appModals/DetailField.tsx` | Metadata & configuration display (replaces ad-hoc `<dl>/<dt>/<dd>`). |
| Visible columns picker modal | `ColumnVisibilityModal` | `columnVisibility/ColumnVisibilityModal.tsx` | Full-height (`fillHeight`) column selector shared by Listados generales and Registros de actividad. |
| PDF / Excel preview modal | `ReportFilePreviewDialog` | `reports/ReportFilePreviewDialog.tsx` | 100%-width `pdfjs-dist` canvas viewer (`ResizeObserver` + zoom `- / + / Ajustar`) and full-height Excel viewer + truncated-rows `(i)` in `descriptionAction`. |

## 3. Selection, Expandable Lists, Filters, and Metadata

| Need | Component | Path | Key props & rules |
| --- | --- | --- | --- |
| Page / modal / section headings | `SeccionTitleGroup`, `SubseccionTitleGroup`, `SeccionSubtitleTitleGroup` | `seccionTitleGroups.tsx` | `descriptionAction` for trailing subtitle controls (`ReportControlsToggle`, `(i)`), circular `ordinal` `(1)`/`(2)`; `SubseccionTitleGroup` and `SeccionSubtitleTitleGroup` default to `balancedSpacing` + `mb-5` (`20px` gap to next element, `data-slot="subsection-title"`, matching `General y conexiones` → `Origen de datos` — never stack duplicate parent `gap-*`). Keep `SeccionTitleGroup` without `balancedSpacing` inside modal headers. |
| Primary entity list card (`Parámetros` / `Fuentes de datos` signature) | `EntityListCard` *(promote from `parameters/ParameterCardShell.tsx`)*, `EntityStatusBar`, `ENTITY_CARD_CLASS_NAME` | `entityListCard.tsx`, `entityStatusBar.tsx`, `entityCardStyles.ts` | Full-height colored left status strip (`w-8`), `font-normal` title, `StatItem` metadata rows, right circular colored `StatItem` counters and/or crisp icon actions, and 5 structural card skeletons on load (`loading`). Mandatory for primary entity lists (Parameters, Data Sources, Custom Roles, User Memberships). |
| Selectable / collapsible modal accordion card | `ExpandableListItem`, `ExpandableListIcon`, `TruncatedTooltipText` | `expandableListItem.tsx` | Option 3A left avatar (`selectable`, `selected`, `selectionMode`, `onSelectedChange`), `singleLineDescription`, `pl-3 sm:pl-4`, vertical chevron divider, and overflow-only `TruncatedTooltipText`. Use for modal pickers, inline configuration accordions, and **collapsed-by-default multi-item warning summaries inside detail modals** (`RowDetailModal` / `CompanyRequiredParametersTab` pattern — not primary page entity lists). |
| Pinned contextual bulk bar | `SelectionBulkBar` | `selectionBulkBar.tsx` | Mounted in `belowSearch` (pinned above scroll), `.expandable-list-content`, opens only when `selected > 1`; full labels on `sm:`, icon + tooltip on `< 640px`. |
| Select-all / clear icon pair | `SelectionActionButtons` | `selectionActionButtons.tsx` | Primary `ListChecks` + danger `ListX` icon buttons with tooltips; replaces text checkboxes (`"Seleccionar todos"`). |
| Searchable multi-column checklist | `ColumnSelectionChecklist` | `columnVisibility/ColumnSelectionChecklist.tsx` | `3 \| 5` columns, accent-insensitive search, `SelectionActionButtons`, `fillHeight` inside modals (`content-start`), `maxHeightClassName="overflow-visible"` in accordions/cards. Optional `reorder` mode uses the [manual row reordering](#manual-row-reordering) pattern. |
| Chip list + sort arrows | `TagValueList`, `SortDirectionValue` | `logActivity/TagValueList.tsx` | `<Badge variant="secondary" font-normal>` + `(i) +N` overflow badge; `ArrowUp`/`ArrowDown` with tooltip + `sr-only`. |
| Logger-style context line | `ActivityResourceLabel` | `logActivity/ActivityResourceLabel.tsx` | Supports `contextOnly`, `showContextValues`, and `singleLine` (overflow-only tooltip). |
| Icon metadata readout | `StatItem` | `statItem.tsx` | Uses `.text-detail` (`text-xs`, `mt-0.5`, `gap-1`) and `.icon-xs` (`12px`). Prefer stacked one-icon-per-row `<StatItem inline iconTooltip>` metadata over `<Badge>` pills in report/template/membership cards (`DataSourceCard` pattern). Wrap `<Skeleton className="my-0.5 h-3 w-…" />` inside `<StatItem>` for zero-CLS loading. |
| Collapsible viewer controls | `ReportControls`, `ReportControlsToggle` | `reports/ReportControls.tsx` | Supports `titleLoading` (`SkeletonTransition`), `leadingContent`, `trailingContent` (compact top-right `icon - text` indicators such as pending incomplete-row counts next to `"Ocultar controles"`, replacing bulky yellow `<Alert>` banners), and controlled `hidden`/`hideHeader` + `ReportControlsToggle` in `descriptionAction`. |
| Search input with clear (`X`) | `SearchInput` | `searchInput.tsx` | Standard text filter input. |
| Filter & currency dropdowns | `FilterSelect`, `SelectOptions`, `CurrencySelector` | `filters/FilterSelect.tsx`, `SelectOptions.tsx`, `CurrencySelector.tsx` | Standardized `ALL_FILTER_VALUE` handling, `id` + visible `<Label>` pairing above each select, base weight `250` (never bold), and `Skeleton` loading (never `<Spinner>` inside a `<Select>`). |
| Field + add (`+`) control | `FieldAddControl`, `SearchableFieldAddControl` | `fieldAddControl.tsx` | Input or searchable combobox paired with outline primary `ActionButton`. |
| Digits-only input | `NumericInput` *(promote out of `login/`)* | `login/NumericInput.tsx` | Phones, tax IDs, fixed-width numeric fields (`inputMode="numeric"`). |
| Table viewer & column controls | `DataViewer`, `DataTable`, `DataViewerProvider`, `ColumnSizingMenu`, `TableSelector` | `tableViewer/` | **Mandatory for all page-level tables (`>= 3` columns).** Crisp white sticky header (`40px`), strict `37px` rows (`TableColumn.compactCell` `h-[37px] py-0.5` for inline controls so rows never inflate), border-contained frame-1 pagination, `Columnas y filas` menu integration, typed inline editing, Level-2 `onRowClick` (click non-interactive cells to open a row modal), bounded sticky `Acciones` (`96px`, supporting `onRowDetail` or Level-2 `renderRowActions`), and excess free-width distribution to flexible columns. |
| Notices, empty states & pagination | `DismissibleNotice`, `EmptyState`, `TableState`, `DataPagination` | `feedback/DismissibleNotice.tsx`, `emptyState.tsx`, `tableState.tsx`, `dataPagination.tsx` | Accessible feedback banners, empty/error states, and standard pagination. |

### Manual row reordering

Use the existing **Visor → Columnas y filas** picker as the reference: [ColumnSelectionChecklist](../../../../apps/databi-client/src/components/columnVisibility/ColumnSelectionChecklist.tsx) in optional `reorder` mode. Reuse it for checklists; for other row types, extend a shared component rather than copying the interaction. This pattern applies to changing a manual order, not sorting data by a field.

- Use a dedicated grip for pointer drag and keep **up and down buttons visible** on each reorderable row, not inside an overflow menu. Each button moves the row one position by click, tap, or keyboard. Disable unavailable directions and use localized labels that identify the row. Announce its new position to assistive technology.
- While dragging, the row follows the pointer vertically and only the rows it crosses slide aside. Use transforms and respect reduced motion. Dropping outside cancels the preview; dropping inside settles the new order immediately so a second drag cannot grab a row still moving from the previous drop.
- Drag and arrows update the same order by stable row identity without changing selection or visibility. If the host uses a draft, keep its Apply/Cancel behavior. Verify two quick consecutive drags and the keyboard and touch alternatives at the guide's desktop and mobile viewports.

See [column layout requirements](../../../../docs/features/2026-12-28-public-pricing-and-column-layout/requerimientos.md) for the reference feature's behavior and persistence.

## 4. Shared Domain Utilities, Hooks & Contracts

- `apps/databi-client/src/utils/parameterValue.ts` -> `normalizeTypedParameterValue` (shared across `ColumnPopulationModal`, `DataTable`, `DataViewer`).
- `apps/databi-client/src/components/reports/reportCatalogUtils.ts` -> `buildReportConfigurationSummary` (`omitDefaultRowVisibility`, `omitHiddenColumns`), `formatDynamicReportColumnKey`, `HANDLED_REPORT_SUMMARY_FILTER_KEYS`.
- `apps/databi-client/src/components/logActivity/activityRecordPresentation.ts` -> `buildActivityFieldLabels`, `resolveActivityFieldLabel`.
- `apps/databi-client/src/hooks/useHasChanges.ts` -> `useHasChanges<T>(currentState)` recursive structural baseline diff (`hasChanges`, `setOriginal`, `getOriginal`, `resetOriginal`; zero `JSON.stringify` per keystroke). Mandatory default for gating every `"Guardar"` CTA across forms and edit modals.
- `apps/databi-client/src/hooks/use-mobile.ts` -> `useIsMobile(640)` for collapsing row actions into a mobile `⋮` menu.
- `apps/databi-client/src/hooks/useScopedQuery.ts` -> cancellable tenant/permission-scoped query cache.
- `packages/sharedtypes/src/loggers.ts` -> `AUDITABLE_REPORT_FILTER_KEYS` and `AuditableReportFilterKey` (compile-time i18n lock with `es.ts`).

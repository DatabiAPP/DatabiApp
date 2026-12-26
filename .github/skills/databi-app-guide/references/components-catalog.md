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
| `Select`, `SelectTrigger`, `SelectContent`, `SelectItem` | `ui/select.tsx` | Single-choice dropdowns (`h-9`, `font-normal`); never raw `<select>`. Automatically disables when no item is enabled. |
| `DatePicker` | `ui/date-picker.tsx` | Single `h-9` date picker with `Popover`, month arrows, **Month** & **Year** selectors, and optional `clearable`; never `<input type="date">`. |
| `Input`, `Textarea`, `Label` | `ui/input.tsx`, `ui/textarea.tsx`, `ui/label.tsx` | `h-9` inputs paired with sibling `<Label htmlFor>` above (`flex flex-col gap-1.5`), never `font-semibold`. |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `ui/tabs.tsx` | Section tabs with built-in `.databi-reveal` panel entrance. |
| `ToggleGroup` | `ui/toggle-group.tsx` | Short segmented mode selectors (e.g., `Tabla` / `Totales`). |
| `Alert`, `AlertTitle`, `AlertDescription` | `ui/alert.tsx` | Persistent inline status/warning blocks (`mismatch`, `staleNames`, validation alerts). |
| `Badge` | `ui/badge.tsx` | Read-only pills/chips (`variant="secondary" className="font-normal"`). |
| `Skeleton`, `SkeletonTransition` | `ui/skeleton.tsx` | `Skeleton` (`motion-reduce:animate-none`) and `SkeletonTransition` (compositor-only `.databi-reveal` swap between loading and ready states). |
| `LoadingState`, `Spinner` | `ui/loading-state.tsx`, `ui/spinner.tsx` | Centered or inline loading indicator (`role="status" aria-busy="true"`). |
| `Dialog`, `DropdownMenu`, `Popover`, `Tooltip`, `Command`, `Collapsible`, `Sheet`, `Card`, `Separator`, `Avatar`, `Breadcrumb`, `Pagination`, `Sidebar`, `Table`, `Sonner`, `Chart` | `ui/*.tsx` | Core UI primitives. Only invoke the `shadcn` skill if a base primitive does not exist here, then wrap it in DATABI tokens immediately. |

## 2. Modal Shells & Dialog Building Blocks (`appModals/` and `reports/`)

| Need | Component | Path | Key props & rules |
| --- | --- | --- | --- |
| Searchable/filterable list modal (`h-[90vh] sm:max-w-4xl`) | `SearchableListModalContent` | `appModals/SearchableListModalContent.tsx` | `Plantillas` standard header, `search`, `hideSearchLabel`, `filters`, `belowSearch` (pinned `SelectionBulkBar`), `adaptiveHeight`, pinned `footer`. |
| Form, multi-step, or detail modal (`min-h-[60vh] max-h-[90vh] sm:max-w-4xl`) | `ReportDialogContent` *(promote to `appModals/StandardModalContent`)* | `reports/ReportDialogContent.tsx` | Generic dialog shell with zero report coupling: fixed header, `DialogTitle sr-only`, `descriptionAction`, `bodyClassName`, scrollable body, fixed footer. |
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
| Page / modal / section headings | `SeccionTitleGroup`, `SubseccionTitleGroup`, `SeccionSubtitleTitleGroup` | `seccionTitleGroups.tsx` | `descriptionAction` for trailing subtitle controls (`ReportControlsToggle`, `(i)`), circular `ordinal` `(1)`/`(2)`, `balancedSpacing` in `p-4` cards (never inside modal headers). |
| Selectable / collapsible list card | `ExpandableListItem`, `ExpandableListIcon`, `TruncatedTooltipText` | `expandableListItem.tsx` | Option 3A left avatar (`selectable`, `selected`, `selectionMode`, `onSelectedChange`), `singleLineDescription`, `pl-3 sm:pl-4`, vertical chevron divider, and overflow-only `TruncatedTooltipText`. |
| Pinned contextual bulk bar | `SelectionBulkBar` | `selectionBulkBar.tsx` | Mounted in `belowSearch` (pinned above scroll), `.expandable-list-content`, opens only when `selected > 1`; full labels on `sm:`, icon + tooltip on `< 640px`. |
| Select-all / clear icon pair | `SelectionActionButtons` | `selectionActionButtons.tsx` | Primary `ListChecks` + danger `ListX` icon buttons with tooltips; replaces text checkboxes (`"Seleccionar todos"`). |
| Searchable multi-column checklist | `ColumnSelectionChecklist` | `columnVisibility/ColumnSelectionChecklist.tsx` | `3 \| 5` columns, accent-insensitive search, `SelectionActionButtons`, `fillHeight` inside modals (`content-start`), `maxHeightClassName="overflow-visible"` in accordions/cards. |
| Chip list + sort arrows | `TagValueList`, `SortDirectionValue` | `logActivity/TagValueList.tsx` | `<Badge variant="secondary" font-normal>` + `(i) +N` overflow badge; `ArrowUp`/`ArrowDown` with tooltip + `sr-only`. |
| Logger-style context line | `ActivityResourceLabel` | `logActivity/ActivityResourceLabel.tsx` | Supports `contextOnly`, `showContextValues`, and `singleLine` (overflow-only tooltip). |
| Icon metadata readout | `StatItem` | `statItem.tsx` | Uses `.text-detail` (`text-xs`, `mt-0.5`, `gap-1`) and `.icon-xs` (`12px`). Wrap `<Skeleton className="my-0.5 h-3 w-…" />` inside `<StatItem>` for zero-CLS loading. |
| Collapsible viewer controls | `ReportControls`, `ReportControlsToggle` | `reports/ReportControls.tsx` | Supports `titleLoading` (`SkeletonTransition`), `leadingContent`, and controlled `hidden`/`hideHeader` + `ReportControlsToggle` in `descriptionAction`. |
| Search input with clear (`X`) | `SearchInput` | `searchInput.tsx` | Standard text filter input. |
| Filter & currency dropdowns | `FilterSelect`, `SelectOptions`, `CurrencySelector` | `filters/FilterSelect.tsx`, `SelectOptions.tsx`, `CurrencySelector.tsx` | Standardized `ALL_FILTER_VALUE` handling and `Skeleton` loading (never `<Spinner>` inside a `<Select>`). |
| Field + add (`+`) control | `FieldAddControl`, `SearchableFieldAddControl` | `fieldAddControl.tsx` | Input or searchable combobox paired with outline primary `ActionButton`. |
| Digits-only input | `NumericInput` *(promote out of `login/`)* | `login/NumericInput.tsx` | Phones, tax IDs, fixed-width numeric fields (`inputMode="numeric"`). |
| Table viewer & column controls | `DataViewer`, `DataTable`, `DataViewerProvider`, `ColumnSizingMenu`, `TableSelector` | `tableViewer/` | Border-contained pagination, `Columnas y filas` menu integration, `37px` rows, typed inline cell editing, batch updates, and bounded `Acciones` (`96px`) while distributing free width to flexible data columns. |
| Notices, empty states & pagination | `DismissibleNotice`, `EmptyState`, `TableState`, `DataPagination` | `feedback/DismissibleNotice.tsx`, `emptyState.tsx`, `tableState.tsx`, `dataPagination.tsx` | Accessible feedback banners, empty/error states, and standard pagination. |

## 4. Shared Domain Utilities, Hooks & Contracts

- `apps/databi-client/src/utils/parameterValue.ts` -> `normalizeTypedParameterValue` (shared across `ColumnPopulationModal`, `DataTable`, `DataViewer`).
- `apps/databi-client/src/components/reports/reportCatalogUtils.ts` -> `buildReportConfigurationSummary` (`omitDefaultRowVisibility`, `omitHiddenColumns`), `formatDynamicReportColumnKey`, `HANDLED_REPORT_SUMMARY_FILTER_KEYS`.
- `apps/databi-client/src/components/logActivity/activityRecordPresentation.ts` -> `buildActivityFieldLabels`, `resolveActivityFieldLabel`.
- `apps/databi-client/src/hooks/use-mobile.ts` -> `useIsMobile(640)` for collapsing row actions into a mobile `⋮` menu.
- `apps/databi-client/src/hooks/useScopedQuery.ts` -> cancellable tenant/permission-scoped query cache.
- `packages/sharedtypes/src/loggers.ts` -> `AUDITABLE_REPORT_FILTER_KEYS` and `AuditableReportFilterKey` (compile-time i18n lock with `es.ts`).

# Requirements: Data Viewer Parameter Population

> Canonical monorepo specification for FE, BE, and SharedTypes. This feature provides inline and bulk population of existing virtual-parameter values from the Data Viewer.

[Plan](plan.md) | **Requirements** | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status, scope, and context

**Spec updated (modal architecture pending implementation).** Users have two complementary paths to populate existing virtual parameters for the active connection and table in **Listados generales**, both organized under **`Más acciones` → `Poblar tabla`**:

- **Submenu `Todas las columnas` (`FileSpreadsheet`):** groups the Excel full-table workflow (`Descargar plantilla Guía` and `Subir plantilla con datos`), preserving existing permissions (`virtual_parameter:read` for guide download; `data_viewer:update` + `virtual_parameter:update` for upload) and `tableHasDefaultParams`.
- **Option `Columna específica` (`SquarePen`):** opens the **`Poblar columna específica`** modal conforming to [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) (`w-[95vw] sm:w-full sm:max-w-4xl h-[90vh]`, fixed header with `SeccionTitleGroup`, logger-style `ActivityResourceLabel` showing source `Database` + table `Table2` icons, `<DialogTitle sr-only>` + `<DialogDescription sr-only>`, isolated `DataViewerProvider`, `flex-1` table area, fixed `ModalFooter` with `Cancelar`/`Guardar`, reliable `Escape` close). Inside the modal:
  - **Collapsible header & steps:** `ReportControls` places `ActivityResourceLabel` (`Database` source + `Table2` table) in `leadingContent` with `Ocultar/Mostrar controles` floating right. Inside sit Step **`(1) Seleccione filtros`** (`SearchInput`) and Step **`(2) Defina nuevos valores`** (`Parámetro a poblar` `<Select h-9>` + `Valor` with `(i)` tooltip: *"El valor colocado aquí se usará para poblar las filas seleccionadas. Filas a las cuales se les defina valor específico no usarán este valor."*).
  - **Table interaction & global selection (`include/exclude`):** full-row click toggles the row's DATABI `<Checkbox>` (clickable standalone via `absolute inset-0 opacity-0`); choosing a specific value in a row auto-checks it; unchecking a row clears its draft override. Checking the header "select all" switches to **`mode: 'exclude'`** (selecting all matching rows across all pages without downloading the full table; unchecking individual rows adds them to `excludedIds`). The editable parameter column is pinned right (`sticky right-0`, `min-w-[200px]`) with compact `h-7` controls so row height stays strictly `37px`.
  - **Persistent count, atomic save & grouped logging:** `ModalFooter` displays the selected count on the left (`leadingContent` with `StatItem` + `ListChecks` showing `{selected} / {total}`, no clear button, always visible when controls collapse) and `Cancelar` / **`Guardar`** on the right. Clicking **`Guardar`** sends one single `updateDataViewerParameterBatch` request (`recordIds` or `applyToAll` + `excludedIds` + `search`, plus `value` and optional `recordValues` for per-row overrides), validated and applied inside one `withCompanyLog` transaction producing **one grouped activity log entry**.

**Clean default main grid:** the main table of **Listados generales** remains dedicated to reading and inspection—it must **not** render a permanent bulk-population bar or a permanent row-selection checkbox column outside the `Columna específica` modal. Both modes operate on one parameter and one selected connection/table at a time; they do not create rows, rename category options, or modify other parameters. The existing [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) specification remains the owner of generic viewer behavior, menu rules, and caching/revalidation discipline, while this document defines the `Columna específica` modal workflow and update contract.

## Cross-layer responsibilities

| Concern | FE | BE | SharedTypes |
| --- | --- | --- | --- |
| Entry point & modal shell | Keep `Poblar tabla` in `Más acciones` with submenu **`Todas las columnas`** (Excel download/upload) and option **`Columna específica`** opening a dedicated DATABI modal (`sm:max-w-4xl h-[90vh]`, isolated `DataViewerProvider`, fixed header/footer, `Escape` close). Keep the main viewer grid free of permanent bulk bars and selection checkboxes. | Resolve and authorize the persisted parameter/source relationship. | Represent the selected parameter context without making a client tenant ID authoritative. |
| Parameter selection | Inside the `Columna específica` modal, show available editable parameters for the active connection/table using DATABI `<Select h-9>` + `<Label>` and allow exactly one active editable parameter column. | Resolve and authorize the persisted parameter/source relationship. | Represent the selected parameter context without making a client tenant ID authoritative. |
| Inline population | Render a type-aware editable column using approved DATABI/shadcn controls (`ParamValueEditor`, `GeoParamEditor`, `DatePicker`, boolean `<Select>`, numeric discrete `1..discreteCount`—never raw HTML `<select>`/`<input type="date">`), commit on blur/Enter or selection, and show saving, success, conflict, and validation states per cell. | Validate and update one existing record in the selected connection; reject unauthorized, stale, unknown, or invalid targets. | Represent a single-cell update request/result, revision/conflict data, and typed errors. |
| Bulk population | Inside the modal, use approved DATABI `<Checkbox>` controls for row selection, preserve selection across paginated/filtered modal views for the active parameter, adapt the **`Valor`** control strictly to the parameter type, enable **Aplicar valor** (`ActionButton variant="primary"`), confirm affected count with `ConfirmModal`, and show progress/outcomes. | Validate the entire target set and value before applying it; enforce selected-connection isolation and no-row-creation behavior. | Represent a batch request/result with affected count, rejected count, per-record errors, and compensation/partial status. |
| Search and pagination | Inside the modal, provide shared `SearchInput` and standard paginated `DataViewer` (`DataPagination`) with bounded page queries, keep-previous-data loading (no destructive full-table skeletons on page change), and do not silently clear confirmed edits. | Provide stable, bounded, authorized pages for the selected connection and active filter. | Represent page state and enough metadata to continue a query safely. |
| Audit and refresh | Update affected cached rows optimistically in the main viewer (`updateCachedRow`) and revalidate silently without flashing full-table skeletons on the main `Listados generales` grid. | Audit every effective record change and invalidate affected data caches. | Represent safe operation mode/outcome metadata without secrets or unnecessary values. |

## Approved behavior and rules

### Shared Data Viewer & `Columna específica` modal behavior

1. In **Listados generales**, **`Más acciones` → `Poblar tabla`** presents:
   - Submenu **`Todas las columnas`** containing the existing Excel full-table actions (`Descargar plantilla guía` and `Subir plantilla con datos`).
   - Option **`Columna específica`** (when the active table has editable virtual parameters and the user holds `data_viewer:update` + `virtual_parameter:update`), which opens the dedicated **`Columna específica`** modal.
2. The main **Listados generales** table remains clean in read mode: it does **not** render the bulk population toolbar or a permanent selection checkbox column on the main page.
3. The **`Columna específica`** modal follows [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md): width `w-[95vw] sm:w-full sm:max-w-4xl`, height `h-[90vh]`, fixed header (`SeccionTitleGroup` with domain icon in `--databi-primary`, `<DialogTitle className="sr-only">` and `<DialogDescription className="sr-only">`), `flex-1 min-h-0` body so the table container fills the available space, fixed `ModalFooter` (`Cerrar`), reliable `Escape` close, and an isolated `DataViewerProvider` so column sizing changes inside the modal do not alter the main page viewer.
4. Inside the modal, the user selects one existing virtual parameter via DATABI `<Select h-9>` (`Parámetro a poblar`), which adds that parameter as the only editable column in the modal's `DataViewer`. The remaining table columns keep their read-only display behavior.
5. The modal supports shared `SearchInput` filtering and bounded **standard pagination** (`DataPagination`—never fetching the complete table solely to enable editing and never removing pagination from the main viewer). Changing page or revalidating inside the modal preserves prior rows softly without flashing full-table skeletons unnecessarily.
6. Only existing records can be edited. No population action creates a new record or changes the selected table.
7. Changing the active parameter or closing/reopening the modal for a different connection/table clears the current row selection and pending bulk action. Confirmed values already saved remain saved and are reflected in the main viewer cache without triggering destructive full-table skeletons.
8. Every interactive control inside the modal uses approved DATABI/shadcn primitives (`Select`, `Checkbox`, `SearchInput`, `DatePicker` with Month/Year selectors, `ParamValueEditor`, `GeoParamEditor`, `ActionButton`, `ConfirmModal`); it never uses raw HTML `<select>`, `<input type="checkbox">`, `<input type="date">`, or native browser confirmation dialogs. All visible labels, placeholders, and aria-labels come from `src/i18n/es.ts`.

### Inline population

9. A cell in the active parameter column inside the modal commits when its approved editor confirms (blur/Enter for text/numeric, value selection for `category`/`boolean`/`numeric_discrete`/`date`/`geolocation`). The cell shows a saving state and prevents duplicate submissions while its request is pending.
10. On success, the cell displays the server-confirmed value, updates the cached row in the main viewer, and keeps the current filter, page, and unrelated row edits. On failure, it retains the last confirmed value and shows an actionable cell-level error.
11. Supported parameter types are `category`, `text`, `numeric`, `numeric_discrete` (`1..discreteCount`), `date`, `boolean`, and `geolocation`. Both inline cell editors and the bulk value bar reuse the repository's approved DATABI/shadcn editors and parsers/validators for each type.
12. Category editing selects an existing option from that specific parameter's `categories` in `<Select>`; it does not accept an arbitrary new category label or mix categories from other parameters. Specifically, `ParamValueEditor` must match `clientType` only (never `customerType`), prioritizing `vp.categories` whenever defined so validation never fails with category-mismatch errors.
13. Empty values may be saved as `null`/empty only when the parameter's existing validation and nullability rules allow them. Invalid values are never sent as successful updates.

### Bulk population

14. Inside the modal, the user can select multiple existing rows using approved DATABI `<Checkbox>` controls (individual rows and select-all for visible rows). Selection persists across page navigation for the active parameter/filter and displays the selected count.
15. Once one or more rows are selected and a parameter is active, the modal toolbar enables **`Aplicar valor`** (`ActionButton variant="primary"`). The user chooses one value with the same type-aware DATABI editor used for inline editing and explicitly confirms applying it to the selected count via `ConfirmModal`.
16. Bulk category population selects one existing category option. Text, numeric, numeric discrete, date, boolean, and geolocation values use the same validation, parsing, and empty-value rules as inline editing.
17. The Server validates the value, every selected record, the selected parameter, and the selected connection before changing any record. It rejects duplicate/unknown targets, mixed-connection targets, stale revisions, invalid values, and disallowed empty values explicitly.
18. A valid batch applies the same value only to the selected parameter and selected records. It reports the affected count, refreshes the affected rows in both the modal and main viewer cache without full-table skeleton flashes, and does not alter other parameters or create records.
19. If a batch cannot be applied completely, it must not be presented as full success. The Server uses a native transaction where available or the repository's verified compensation strategy, and returns explicit affected, rejected, and failed outcomes.
20. The UI shows loading/progress during bulk application, prevents duplicate submissions, and remains usable after completion or failure. A failure does not discard previously confirmed edits.

### Public update contract

21. The single-cell request identifies the persisted parameter, record, new value, and expected revision/version as applicable. The batch request identifies the persisted parameter, selected record IDs, one new value, and expected revisions/version data as applicable.
22. Neither request treats a client-supplied company, tenant, connection credential, table connection string, or private storage value as authoritative. The Server resolves the connection from persisted authorized resources.
23. Results distinguish success, validation rejection, authorization denial, stale conflict, unavailable connection, and compensation/partial failure. A result with failures must not have a success-shaped status.
24. Successful updates return the server-confirmed value or batch outcome so the Client does not assume that its local representation is authoritative.

## Authorization, privacy, compatibility, and errors

- Both modes require the existing effective `virtual_parameter:update` permission and authorization for the selected persisted connection/source. Do not introduce a new permission for this feature.
- The Server must enforce tenant and connection isolation independently of the UI. A user cannot update a record by substituting another company's record ID or connection metadata.
- Reject missing parameters, unknown records, invalid type values, disallowed empty values, stale revisions, cross-company targets, mixed-connection batches, duplicate IDs, and unavailable data connections explicitly.
- Do not silently coerce invalid values, create missing records, or report a bulk success when any requested record was not updated.
- Audit each effective record change with actor, company, selected connection, table, parameter, record identifier, operation mode, result, and allowed before/after information. Do not log credentials, private connection strings, or unnecessary sensitive values.
- Preserve the Excel population workflow and existing read-only Data Viewer behavior for users and fields outside this feature.

## Acceptance criteria

- [ ] In **Listados generales**, **`Más acciones` → `Poblar tabla`** shows submenu **`Todas las columnas`** (with `Descargar plantilla guía` and `Subir plantilla con datos`) and option **`Columna específica`**; the main table shows no permanent bulk-population bar or checkbox column.
- [ ] Clicking **`Columna específica`** opens a modal conforming to [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) (`sm:max-w-4xl h-[90vh]`, fixed header/footer, `Escape` close, isolated `DataViewerProvider`, zero Radix `DialogTitle` warnings).
- [ ] Inside the modal, a user can select one parameter (`<Select h-9>`) and display it as the only editable parameter column for the active connection/table.
- [ ] Inline and bulk editors for `category`, `text`, `numeric`, `numeric_discrete`, `date`, `boolean`, and `geolocation` reuse approved DATABI/shadcn components (`ParamValueEditor`, `GeoParamEditor`, `DatePicker`, `<Select>`, `<Checkbox>`), validate correctly, and save without raw HTML `<select>`/`<input type="checkbox">`/`<input type="date">`.
- [ ] Inline saving shows a cell-level loading state, prevents duplicate requests, retains the confirmed value on failure, and displays an actionable error without a browser-native dialog.
- [ ] Search (`SearchInput`) and standard pagination (`DataPagination`) load bounded pages inside the modal while preserving stable ordering and current view context, without flashing destructive skeletons on cached pages or main-table refreshes.
- [ ] A user can select multiple filtered existing rows with DATABI `<Checkbox>` and use **`Aplicar valor`** (`ConfirmModal`) to assign one validated value to the active parameter.
- [ ] Bulk application validates the complete selection before writing, shows progress, reports affected/rejected/failed outcomes, updates main viewer cached rows without full-table skeleton flashes, and never creates rows or changes other parameters.
- [ ] Category values are chosen strictly from that parameter's existing `categories`; empty values are saved only when the parameter allows them.
- [ ] Both modes use `virtual_parameter:update` (plus `data_viewer:update` in UI), derive the selected connection on the Server, reject cross-tenant targets, and audit every effective update.
- [ ] SharedTypes, FE, BE, and authenticated browser tests cover success, validation errors, conflicts, authorization failures, unavailable connections, modal compliance, and bulk failure/compensation.

## Dependencies and ownership

- [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) owns generic Data Viewer/table conventions, `Más acciones` menu structure, caching/revalidation discipline, and existing parameter metadata behavior.
- [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) owns standard modal sizing (`sm:max-w-4xl h-[90vh]`), fixed header/footer layout, accessibility (`DialogTitle`/`DialogDescription`/`Escape`), and approved shell reuse.
- [Access and companies](../2026-11-28-Acceso-y-empresas/requerimientos.md) owns tenant isolation and effective permission evaluation.
- [Loggers](../2026-11-28-Loggers/requerimientos.md) owns audit event structure, safety, and retention.
- [Report file management and parameter label cleanup](../2026-12-22-Report-file-and-parameter-cleanup/requerimientos.md) remains separate; its category-label cleanup is not the same operation as populating record values.

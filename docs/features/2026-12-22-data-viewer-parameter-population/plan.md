# Plan: Data Viewer Parameter Population

> Canonical monorepo specification for FE, BE, and SharedTypes. This feature is independent from report-file management and category-label cleanup.

**Plan** | [Requirements](requerimientos.md) | [Validation](validacion.md) | [Global index](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Status and scope

**Backend/SharedTypes and FE modal (`Poblar columna específica`) + menu submenu (`Todas las columnas`) implemented; cache reuse, lazy cell editing, and authenticated browser validation pending.** This feature adds two ways to populate an existing virtual parameter from **Listados generales** via **`Más acciones` → `Poblar tabla`**:

- Submenu **`Todas las columnas`** groups the existing Excel guide download and spreadsheet upload actions.
- Option **`Columna específica`** opens a dedicated DATABI modal (`sm:max-w-4xl h-[90vh]`, isolated `DataViewerProvider`, approved shadcn/DATABI controls) for:
  1. Inline editing of one cell at a time, with immediate save.
  2. Bulk application of one validated value to multiple selected existing records.

The main **Listados generales** table stays clean in read mode without a permanent bulk-population bar or checkbox column. The feature does not create records, rename parameter categories, change a parameter's technical identity, or replace the existing Excel workflow.

## Decisions and dependencies

- The entry point lives in **Listados generales** under **`Más acciones` → `Poblar tabla`**: submenu **`Todas las columnas`** (Excel) and action **`Columna específica`** (modal).
- Inside the **`Columna específica`** modal, the user selects one existing virtual parameter at a time via `<Select h-9>` and displays it as the only editable column.
- Inline edits use approved DATABI/shadcn type-aware editors and commit on blur/Enter or control selection. Bulk edits require selecting rows via DATABI `<Checkbox>` controls and confirming **`Aplicar valor`** via `ConfirmModal`.
- Search (`SearchInput`) and standard pagination (`DataPagination`) use bounded server queries; the browser must not load the complete table to edit it.
- Bulk selection is limited to existing records in the active connection/table. Changing the connection, table, or active parameter clears the selection.
- Supported types are `category`, `text`, `numeric`, `numeric_discrete`, `date`, `boolean`, and `geolocation`. Category values are strictly chosen from that parameter's existing options.
- Empty values are accepted only when the parameter's existing validation and nullability rules permit them.
- The existing `virtual_parameter:update` (and `data_viewer:update` in UI) permission is reused. The Server derives the connection and tenant from persisted resources rather than trusting client-supplied tenant data.
- Every successful single-cell or bulk record change is audited with the existing audit mechanism and updates the main viewer cache without triggering destructive full-table skeletons.
- The existing [Viewer and parameters](../2026-11-29-Parametros-obligatorios-por-empresa/requerimientos.md) specification owns generic table behavior, `Más acciones` menu structure, and cache/revalidation discipline; [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) owns modal structure and accessibility. This feature owns the `Columna específica` modal interaction and update contract.

## Implementation steps

1. [x] Define SharedTypes for single-cell and multi-record parameter updates, type validation errors, conflicts, affected counts, and per-record outcomes without accepting an authoritative client tenant.
2. [x] Implement Server validation and authorization for single-cell and bulk updates, including selected-connection resolution, nullability, type rules, and no-row-creation enforcement.
3. [x] Apply a validated bulk value atomically in the tenant transaction; failures abort the operation rather than returning a success-shaped partial result.
4. [x] Record audit changes for every effective record change.
5. [x] **[Alta — Reorganizar `Poblar tabla` en `Más acciones`]** En [inicio/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/inicio/page.tsx>) y [es.ts](../../../apps/databi-client/src/i18n/es.ts): agrupadas `Descargar plantilla Guía` y `Subir plantilla con datos` dentro de un `DropdownMenuSub` llamado **`Todas las columnas`** bajo **`Poblar tabla`**, y añadida la opción **`Columna específica`** que abre el modal dedicado.
6. [x] **[Alta — Migrar población por columna a modal estándar DATABI]** Creado [ColumnPopulationModal.tsx](../../../apps/databi-client/src/components/tableViewer/ColumnPopulationModal.tsx) conforme a [Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md) (`sm:max-w-4xl h-[90vh]`, `SeccionTitleGroup`, `<DialogTitle sr-only>`/`<DialogDescription sr-only>`, `ModalFooter`, cierre con `Escape`, `DataViewerProvider` aislado, `SearchInput` y `DataPagination`), y retirada la barra fija de población masiva y la columna permanente de checkboxes de la tabla principal de Listados generales.
7. [x] **[Alta — Homogeneizar editores inline y selección con primitivas aprobadas]** Reemplazados en [DataTable.tsx](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx) los `<input type="checkbox">` nativos por `<Checkbox>` DATABI y migrado `EditableParameterCell` a los editores aprobados por tipo (`ParamValueEditor`, `GeoParamEditor`, `DatePicker`, `<Select>` booleano y `numeric_discrete`); sincronización optimista con `updateCachedRow` sin disparar skeletons completos.
8. [x] **[Alta — Pasos, selección, columna fija, `Guardar` unificado y logger agrupado]** Implementados en [ColumnPopulationModal.tsx](../../../apps/databi-client/src/components/tableViewer/ColumnPopulationModal.tsx), [DataTable.tsx](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx), [checkbox.tsx](../../../apps/databi-client/src/components/ui/checkbox.tsx), [ParamValueEditor.tsx](../../../apps/databi-client/src/components/appModals/rowDetailModalComponents/ParamValueEditor.tsx), [dataViewerParameterPopulation.ts](../../../packages/sharedtypes/src/dataViewerParameterPopulation.ts), [tableData.ts](../../../apps/databi-server/schemas/tableData.ts) y [virtualParamService.ts](../../../apps/databi-server/services/virtualParamService.ts): iconos `FileSpreadsheet`/`SquarePen`, título **`Poblar columna específica`**, subtítulo tipo logger (`ActivityResourceLabel`), pasos `(1)`/`(2)`, tooltip `(i)` en `Valor`, `Checkbox` clicable, clic en fila para seleccionar, auto-check al elegir valor, limpieza al desmarcar, columna editable fija a la derecha con filas de `37px`, fix de categorías `customerType` vs `clientType`, y `recordValues` en `updateDataViewerParameterBatch` para guardar y auditar todo en una única entrada agrupada.
9. [ ] **[Alta — Rendimiento en `ColumnPopulationModal`]** *(Encabezado `Plantillas` + `descriptionAction` + alineación en eje Y del Paso 2 ya implementados).* Pendiente: reutilizar la página ya cargada en `tableViewerSlice` al abrir el modal cuando coincidan `(externalDbId, tableName, search === '')` en lugar de forzar un `fetch` redundante por discrepancia de `limit`, y adoptar edición perezosa por fila en `DataTable` para eliminar la lentitud de 50 `<Select>` montados simultáneamente.
10. [ ] Add focused FE, BE, SharedTypes, and authenticated browser tests covering the `Todas las columnas` submenu, the `Poblar columna específica` modal, `recordValues` grouped logging, approved type editors, both population modes, and failure states.
11. [ ] Run the validation matrix in [Validation](validacion.md) and record actual commands, environments, results, and remaining gaps.

## Risks and open questions

- Large filtered datasets require bounded queries and stable ordering so incremental scrolling does not duplicate or skip records.
- Concurrent edits can make a displayed value stale. The update contract must reject stale revisions or return a conflict without overwriting a newer value.
- Bulk updates across storage layers may not have one native transaction. Compensation and explicit per-record outcomes are required if a single transaction is unavailable.
- Geolocation validation must reuse the repository's existing geolocation representation and rules rather than introducing a second format.

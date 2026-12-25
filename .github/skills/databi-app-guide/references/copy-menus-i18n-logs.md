# Menus, Microcopy, 3-Layer Localization, and Logger Governance

## 1. Unified Menu Anatomy (`Más acciones`)

Every data-table page (**Listados generales**, **Reportes**, **Registros de actividad**) uses the exact same menu hierarchy:

1. **Section `Visor`** -> single submenu **`Columnas y filas`**:
   - `Columnas visibles` (opens `ColumnVisibilityModal` or the columns section)
   - `Ajustar espacio de columnas` / `Liberar espacio de columnas` (`ColumnSizingMenu`)
   - `Fijar columna Acciones` / `Liberar columna Acciones` (`ColumnSizingMenu`)
   - `Vista jerárquica` (inline submenu with levels when hierarchy applies; never open a separate modal)
2. **Section `Poblar tabla`** (Listados generales):
   - Submenu **`Todas las columnas`** (`FileSpreadsheet`) -> `Descargar plantilla Guía`, `Subir plantilla con datos`
   - Action **`Columna específica`** (`SquarePen`) -> opens `ColumnPopulationModal` (`Poblar columna específica`)
3. **Section `Exportar`** (Reportes):
   - `Excel`, `PDF`, **`Imprimir`** (1 word — never `"Imprimir reporte actual"`)

## 2. Microcopy, 1-Word CTAs, and Zero Redundancy

- **Primary actions & buttons (keep `aria-label` full/descriptive):**
  - Use `"Crear"` (not `"Crear empresa"`), `"Agregar"`, `"Guardar"` (not `"Guardar cambios"` / `"Guardar configuración"`), `"Filtrar"` (not `"Aplicar filtros"`), `"Enviar"` (not `"Enviar por correo"`), `"Imprimir"` (not `"Imprimir reporte actual"`), `"Organizar"` (not `"Gestionar empresa"`).
- **Sentence-case headings:** capitalize only the first word and acronyms (`IVA`, `PDF`, `CRC`, `USD`, `EUR`, `DATABI`).
- **Typographic ellipsis:** always use `…` (U+2026) in placeholders and loading strings (`"Buscar por nombre…"`, `"Cargando…"`), never three ASCII dots (`...`).
- **Zero redundant headings or subtitles:**
  - Keep `SeccionTitleGroup` descriptions to 1 brief phrase or logger-style metadata (`ActivityResourceLabel`).
  - Never repeat the active tab/step title as a subheading immediately beneath it (`"Datos de la empresa"`, `"Nombre de la plantilla"`, duplicate `"Columnas visibles"`).
  - Move narrow clarifications into `(i)` `<Tooltip>` buttons.
- **Overflow-only tooltips:** in `DataTable`, `TruncatedTooltipText`, and `ActivityResourceLabel singleLine`, show text tooltips **only** when `scrollWidth > clientWidth + 1`.
- **Clean mutually exclusive selects:** hide options already chosen in sibling records (e.g., already-linked `Moneda de origen` entries in currency links) rather than displaying disabled options.

## 3. Decoupled 3-Layer Localization Architecture

Never patch untranslated log or report keys inside JSX with ad-hoc `if` chains. Enforce localization across 3 layers:

1. **Layer 1 — Closed key contract in `packages/sharedtypes/`:**
   - Export auditable/configurable keys as a `const` tuple and union type (e.g., `AUDITABLE_REPORT_FILTER_KEYS` and `AuditableReportFilterKey` in `packages/sharedtypes/src/loggers.ts`).
   - Guarantee unique table-scoped aliases in `packages/sharedtypes/src/tableAliases.ts`: never map two parameters on the same table to the same label (e.g., keep `clientType` vs `customerType` distinct).
2. **Layer 2 — Compile-time lock in `apps/databi-client/src/i18n/es.ts`:**
   - Type label dictionaries with `satisfies Record<ContractKey, string> & Record<string, string>`.
   - Missing Spanish translations immediately fail `tsc --noEmit`.
   - Reuse `common.*` keys (`common.close`, `common.cancel`, `common.save`, `common.clearSelection`) and remove orphaned keys after refactoring flows.
3. **Layer 3 — Shared domain presenters in Logger + Contract test:**
   - Route structured Logger fields (`filters` on report logs in `ActivityLogDetail.tsx`) through the same domain presenter used by Reports (`buildReportConfigurationSummary` + `formatDynamicReportColumnKey` + `buildActivityFieldLabels` / `resolveActivityFieldLabel`) and render with `ConfigurationSummaryGrid`, `TagValueList`, and `SortDirectionValue`.
   - Exclude non-filter/redundant entries from Logger filter grids (`omitHiddenColumns: true`, leaving `Columnas visibles` in its dedicated section).
   - Collapse batch parameter updates (multi-row `ColumnPopulationModal` saves) into a **single grouped audit entry** (`recordValues`).
   - Maintain a contract test in `apps/databi-client/tests/logsPage.test.cjs` asserting that every key in `AUDITABLE_REPORT_FILTER_KEYS` translates cleanly and zero technical keys leak into the rendered DOM.

## 4. Document Metadata & Navigation

- Keep `<html lang="es">` and `DATABI` metadata in `apps/databi-client/src/app/layout.tsx`.
- Resolve every `DynamicBreadcrumb` segment via `getLocaleTexts()` with exact Spanish accents (`Gestión de empresas`, `Parámetros`, `Artículos`, `Clientes`, `Registros de actividad`, `Inicio`).

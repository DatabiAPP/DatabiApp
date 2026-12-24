# Plan: Visor y parámetros por empresa

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Visor de datos y parámetros

### Implementación

1. [x] Mantener la consulta y la caché en cada consumidor; reutilizar el estado, los estados de carga y la paginación de [DataViewer](../../../apps/databi-client/src/components/tableViewer/DataViewer.tsx).
2. [x] Mantener las reglas de [ancho y acciones](requerimientos.md#ancho-y-acciones-de-fila) compartidas en el visor y las reglas de consulta propias en cada consumidor. La búsqueda paginada se aplica en el servidor antes del conteo.
3. [x] Integrar parámetros virtuales con el [editor](../../../apps/databi-client/src/lib/virtualParamEditorRules.ts), el [contrato](../../../packages/sharedtypes/src/logicalRule.ts) y el [compilador](../../../apps/databi-server/utils/logicalRuleCompiler.ts).
4. [ ] Cerrar la verificación de consultas, anchos, acciones, accesibilidad y diseño responsive según [Validación](validacion.md).
5. [x] Inicializar el visor del detalle masivo en un [contexto independiente](../../../apps/databi-client/src/components/tableViewer/DataViewerContext.tsx), sin ajuste automático.
6. [x] Calcular en [DataTable](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx) el reparto inicial de anchos antes del repintado de las filas y quitar la transición de ancho para evitar desplazamientos durante la carga.
7. [x] Aplazar los campos calculados hasta después de paginar en consultas sin búsqueda, filtros adicionales ni orden, en el [servicio](../../../apps/databi-server/services/tableDataService.ts).
8. [x] Estabilizar las etiquetas booleanas del [visor compartido](../../../apps/databi-client/src/components/tableViewer/DataViewer.tsx) para evitar renderizados de tabla ajenos a sus datos.
9. [x] Organizar los menús de datos, actividad y [reportes](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) con iconos y submenús pertinentes; mantener menú y foco en los ajustes, incluidos ancho y fijación de [ColumnSizingMenu](../../../apps/databi-client/src/components/tableViewer/ColumnSizingMenu.tsx).
10. [ ] Comprobar los menús en navegador autenticado según [validación](validacion.md).
11. [x] Mantener en este paquete solo los componentes genéricos del visor; documentar que catálogo y filtros de tipo pertenecen a Tipos de reportes y reglas de reportes.
12. [x] Inhabilitar selectores sin opciones en [Select](../../../apps/databi-client/src/components/ui/select.tsx) y filtros compartidos; comprobar los roles disponibles en el selector nativo.
13. [x] Seleccionar la primera fuente y tabla en [Listados generales](<../../../apps/databi-client/src/app/(dashboard)/inicio/page.tsx>), reutilizar [opciones por fuente](../../../apps/databi-client/src/config/visibleSchema.ts) y conservar elecciones y resultados válidos durante actualizaciones.
14. [ ] Verificar visualmente los selectores y la carga inicial autenticada conforme a [validación](validacion.md#selectores-y-selección-inicial-2026-12-07).
15. [x] Mostrar la carga y los errores de autorización en el espacio de [Listados generales](<../../../apps/databi-client/src/app/(dashboard)/inicio/page.tsx>), sin montar datos antes de verificar permisos; añadir skeleton de carga al [Centro de ajustes](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/page.tsx>).
16. [x] Conservar el esquema de la tabla activa durante la limpieza de [caché](../../../apps/databi-client/src/store/tableViewerSlice.ts) y comprobar el vencimiento y el límite de capacidad con [pruebas](../../../apps/databi-client/tests/dataTable.test.cjs).
17. [x] Separar la fecha de sincronización de la descarga de páginas, aislar la carga por consulta y refrescar solo filas en [useTableViewer](../../../apps/databi-client/src/hooks/useTableViewer.ts); retirar la invalidación duplicada de Excel en [Listados generales](<../../../apps/databi-client/src/app/(dashboard)/inicio/page.tsx>) y comprobarlo conforme a [validación](validacion.md).
18. [ ] Mostrar `amountInBaseCurrency` como columna de solo lectura con etiqueta de `baseCurrency` y distinguir `null` de `0` en las 6 tablas de ventas de Etapa 1, en coordinación con [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/plan.md).

## Backend (BE) — Plan: Company-required parameters

[Requirements](requerimientos.md) · [Validation](validacion.md) · [Constitution](../../../apps/databi-server/constitución.md)

### Implementation

1. Define typed rule reads and writes, incomplete filters, source/table totals, and row-level missing keys in SharedTypes. Reuse its QuickBooks catalog and canonical names.
2. Persist rules in the [company rule model](../../../apps/databi-server/models/companyRequiredParameterModel.ts) and verify access on every operation in the [rule service](../../../apps/databi-server/services/companyRequiredParameterService.ts). Provision the dedicated owner capability through the existing [bootstrap command](../../../apps/databi-server/scripts/bootstrap-authorization-admin.ts).
3. Use the [completeness utilities](../../../apps/databi-server/utils/requiredParameterUtils.ts) in the [table data service](../../../apps/databi-server/services/tableDataService.ts) to annotate rows, count warnings, and filter before pagination. Preserve the existing virtual-parameter resolution and edit workflows.
4. [ ] Group the existing management section inside Advanced Settings while retaining its independent `company_required_parameters:manage` authorization, per-table state, and save path; do not gate it on `company_settings:update`. Keep user-facing text in the Client locale and Server text catalog (`getServerTexts()`).
5. In a rollback, disable the controls and warnings without deleting rule sets or changing imported rows.
6. [ ] Coordinate with [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/plan.md) to expose read-only `amountInBaseCurrency` on the 6 Stage 1 sales tables in `tableDataService`, deferring the `$lookup` until after pagination when unfiltered/unsorted and keeping it excluded from required parameters and editable `VirtualParam`s.

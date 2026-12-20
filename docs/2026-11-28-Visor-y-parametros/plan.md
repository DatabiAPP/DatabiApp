# Plan: Visor de datos y parámetros

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Mantener la consulta y la caché en cada consumidor; reutilizar el estado, los estados de carga y la paginación de [DataViewer](../../src/components/tableViewer/DataViewer.tsx).
2. [x] Mantener las reglas de [ancho y acciones](requerimientos.md#ancho-y-acciones-de-fila) compartidas en el visor y las reglas de consulta propias en cada consumidor. La búsqueda paginada se aplica en el servidor antes del conteo.
3. [x] Integrar parámetros virtuales con el [editor](../../src/lib/virtualParamEditorRules.ts), el [contrato](../../../../DATABI-SharedTypes/src/logicalRule.ts) y el [compilador](../../../../Servidor/utils/logicalRuleCompiler.ts).
4. [ ] Cerrar la verificación de consultas, anchos, acciones, accesibilidad y diseño responsive según [Validación](validacion.md).
5. [x] Inicializar el visor del detalle masivo en un [contexto independiente](../../src/components/tableViewer/DataViewerContext.tsx), sin ajuste automático.
6. [x] Calcular en [DataTable](../../src/components/tableViewer/DataTable.tsx) el reparto inicial de anchos antes del repintado de las filas y quitar la transición de ancho para evitar desplazamientos durante la carga.
7. [x] Aplazar los campos calculados hasta después de paginar en consultas sin búsqueda, filtros adicionales ni orden, en el [servicio](../../../../Servidor/services/tableDataService.ts).
8. [x] Estabilizar las etiquetas booleanas del [visor compartido](../../src/components/tableViewer/DataViewer.tsx) para evitar renderizados de tabla ajenos a sus datos.
9. [x] Organizar los menús de datos, actividad y [reportes](../../src/components/reports/ReportViewer.tsx) con iconos y submenús pertinentes; mantener menú y foco en los ajustes, incluidos ancho y fijación de [ColumnSizingMenu](../../src/components/tableViewer/ColumnSizingMenu.tsx).
10. [ ] Comprobar los menús en navegador autenticado según [validación](validacion.md).
11. [x] Mantener en este paquete solo los componentes genéricos del visor; documentar que catálogo y filtros de tipo pertenecen a Tipos de reportes y reglas de reportes.
12. [x] Inhabilitar selectores sin opciones en [Select](../../src/components/ui/select.tsx) y filtros compartidos; comprobar los roles disponibles en el selector nativo.
13. [x] Seleccionar la primera fuente y tabla en [Listados generales](<../../src/app/(dashboard)/inicio/page.tsx>), reutilizar [opciones por fuente](../../src/config/visibleSchema.ts) y conservar elecciones y resultados válidos durante actualizaciones.
14. [ ] Verificar visualmente los selectores y la carga inicial autenticada conforme a [validación](validacion.md#selectores-y-selección-inicial-2026-12-07).
15. [x] Mostrar la carga y los errores de autorización en el espacio de [Listados generales](<../../src/app/(dashboard)/inicio/page.tsx>), sin montar datos antes de verificar permisos; añadir skeleton de carga al [Centro de ajustes](<../../src/app/(dashboard)/centro-de-ajustes/page.tsx>).
16. [x] Conservar el esquema de la tabla activa durante la limpieza de [caché](../../src/store/tableViewerSlice.ts) y comprobar el vencimiento y el límite de capacidad con [pruebas](../../tests/dataTable.test.cjs).
17. [x] Separar la fecha de sincronización de la descarga de páginas, aislar la carga por consulta y refrescar solo filas en [useTableViewer](../../src/hooks/useTableViewer.ts); retirar la invalidación duplicada de Excel en [Listados generales](<../../src/app/(dashboard)/inicio/page.tsx>) y comprobarlo conforme a [validación](validacion.md).

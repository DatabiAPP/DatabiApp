# Plan: Visor de datos y parámetros

[Plan](plan.md) · [Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. [x] Mantener la consulta y la caché en cada consumidor; reutilizar el estado, los estados de carga y la paginación de [DataViewer](../../src/components/tableViewer/DataViewer.tsx).
2. [x] Mantener las reglas de [ancho y acciones](requerimientos.md#ancho-y-acciones-de-fila) compartidas en el visor y las reglas de consulta propias en cada consumidor. La búsqueda paginada se aplica en el servidor antes del conteo.
3. [x] Integrar parámetros virtuales con el [editor](../../src/lib/virtualParamEditorRules.ts), el [contrato](../../../../DATABI-SharedTypes/src/logicalRule.ts) y el [compilador](../../../../Servidor/utils/logicalRuleCompiler.ts).
4. [ ] Cerrar la verificación de consultas, anchos, acciones, accesibilidad y diseño responsive según [Validación](validacion.md).
5. [x] Inicializar el visor del detalle masivo en un [contexto independiente](../../src/components/tableViewer/DataViewerContext.tsx), sin ajuste automático.
6. [x] Calcular en [DataTable](../../src/components/tableViewer/DataTable.tsx) el reparto inicial de anchos antes del repintado de las filas y quitar la transición de ancho para evitar desplazamientos durante la carga.

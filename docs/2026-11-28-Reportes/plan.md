# Plan: API y reglas de reportes

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. Las [rutas](../../routes/reportRoutes.ts) exponen catálogo, ejecución, comparación y dos variantes de exportación.
2. El [registro](../../reports/reportRegistry.ts) resuelve el proveedor por tipo de origen y filtra el catálogo según tablas.
3. El [proveedor QuickBooks Desktop](../../reports/origins/quickbooksDesktop/reportProvider.ts) registra facturación, ventas, análisis de clientes/cobros, antigüedad e informes de artículos.

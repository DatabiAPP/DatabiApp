# Plan: Estructura actual de componentes compartidos

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [visor](../../src/components/tableViewer/DataViewer.tsx) y la [tabla](../../src/components/tableViewer/DataTable.tsx) separan composición y presentación de filas.
2. El [visor de reportes](../../src/components/reports/ReportViewer.tsx) delega controles, filtros y acciones de exportación.
3. Las utilidades de [comparación](../../src/components/reports/reportComparisonUtils.ts) separan transformaciones de la composición visual.

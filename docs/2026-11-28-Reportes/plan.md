# Plan: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [selector](../../src/components/reports/ReportSelector.tsx) presenta fuentes y reportes del catálogo.
2. El [visor](../../src/components/reports/ReportViewer.tsx) reúne filtros, resultados y modos de presentación.
3. La [comparación](../../src/components/reports/ReportComparison.tsx) y sus [transformaciones](../../src/components/reports/reportComparisonUtils.ts) presentan los resultados sin sustituir el cálculo del servidor.

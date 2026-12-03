# Plan: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [selector](../../src/components/reports/ReportSelector.tsx) presenta fuentes y reportes del catálogo.
2. El [visor](../../src/components/reports/ReportViewer.tsx) reúne filtros, resultados y modos de presentación.
3. La [comparación](../../src/components/reports/ReportComparison.tsx) y sus [transformaciones](../../src/components/reports/reportComparisonUtils.ts) presentan los resultados sin sustituir el cálculo del servidor.
4. [x] Alinear los filtros de [ReportViewer](../../src/components/reports/ReportViewer.tsx) con el patrón compartido: Buscar primero y a ancho flexible, acciones a su derecha y filtros secundarios adaptables con expansión del último control cuando la fila tiene espacio libre; mantener separación vertical clara entre el subtítulo, la fila de búsqueda/acciones y los grupos de filtros secundarios.

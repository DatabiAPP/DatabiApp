# Plan: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [selector](../../src/components/reports/ReportSelector.tsx) presenta fuentes y reportes del catálogo.
2. El [visor](../../src/components/reports/ReportViewer.tsx) reúne filtros, resultados y modos de presentación.
3. La [comparación](../../src/components/reports/ReportComparison.tsx) y sus [transformaciones](../../src/components/reports/reportComparisonUtils.ts) presentan los resultados sin sustituir el cálculo del servidor.
4. [x] Alinear los filtros de [ReportViewer](../../src/components/reports/ReportViewer.tsx) con el patrón compartido: Buscar primero y a ancho flexible, acciones a su derecha y filtros secundarios adaptables con expansión del último control cuando la fila tiene espacio libre; mantener separación vertical clara entre el subtítulo, la fila de búsqueda/acciones y los grupos de filtros secundarios.
5. [x] Evitar recorridos y normalizaciones repetidas en [filtros locales](../../src/components/reports/reportViewUtils.ts) y reutilizar las opciones de filtro mientras no cambien los datos del [visor](../../src/components/reports/ReportViewer.tsx).
6. [x] Preparar las filas completas de impresión y las secciones de exportación solo cuando se solicitan; conservar la impresión nativa con los eventos del navegador.
7. [x] Reducir trabajo inicial del [servidor](../../../../Servidor/services/reportService.ts) con consultas independientes en paralelo y evitar copiar filas sin filtros en la [consulta de reportes](../../../../Servidor/reports/reportQuery.ts).
8. [x] Usar las capacidades y columnas iniciales del catálogo para el listado de artículos en [columnas](../../src/components/reports/reportColumnUtils.ts) y [visor](../../src/components/reports/ReportViewer.tsx), sin sustituir preferencias guardadas.
9. [x] Reutilizar las mismas capacidades para No Ventas y Facturación-Pagos, sin modificar el mecanismo de filtros del visor.
10. [x] Aplicar formato de decimales y negativos, escala monetaria e indicadores en [formato](../../src/components/reports/reportNumberFormat.ts) y [visor](../../src/components/reports/ReportViewer.tsx); transmitir los ajustes a impresión y archivos del [Servidor](../../../../Servidor/docs/2026-11-28-Reportes/plan.md).
11. [x] Guardar por ámbito los ajustes de [preferencias](../../src/hooks/useColumnVisibilityPreference.ts), reflejarlos inmediatamente y serializar cambios sucesivos con notificación y recuperación ante errores.
12. [ ] Verificar indicadores, guardado e impresión y archivos con datos reales en navegador autenticado conforme a [validación](validacion.md).
13. [x] Enlazar el [estándar integral de reportes](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md#estándar-integral-para-reportes) con este paquete, preservando los contratos del visor.
14. [x] Redistribuir la documentación: navegación y presentación específicas quedan aquí; tipos en el spec homólogo, tabla genérica en Visor y parámetros, persistencia/exportación en Plantillas.
15. [x] Seleccionar automáticamente la primera fuente y el primer reporte disponible en [ReportViewer](../../src/components/reports/ReportViewer.tsx), conservar elecciones válidas y excluir catálogos obsoletos del [selector](../../src/components/reports/ReportSelector.tsx).
16. [ ] Verificar visualmente la selección inicial y los cambios de fuente en navegador autenticado, conforme a [validación](validacion.md#selección-automática-2026-12-07).

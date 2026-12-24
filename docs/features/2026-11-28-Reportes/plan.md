# Plan: Reportes

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Reportes, filtros y pivote

### Implementación vigente

1. El [selector](../../../apps/databi-client/src/components/reports/ReportSelector.tsx) presenta fuentes y reportes del catálogo.
2. El [visor](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) reúne filtros, resultados y modos de presentación.
3. La [comparación](../../../apps/databi-client/src/components/reports/ReportComparison.tsx) y sus [transformaciones](../../../apps/databi-client/src/components/reports/reportComparisonUtils.ts) presentan los resultados sin sustituir el cálculo del servidor.
4. [x] Alinear los filtros de [ReportViewer](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) con el patrón compartido: Buscar primero y a ancho flexible, acciones a su derecha y filtros secundarios adaptables con expansión del último control cuando la fila tiene espacio libre; mantener separación vertical clara entre el subtítulo, la fila de búsqueda/acciones y los grupos de filtros secundarios.
5. [x] Evitar recorridos y normalizaciones repetidas en [filtros locales](../../../apps/databi-client/src/components/reports/reportViewUtils.ts) y reutilizar las opciones de filtro mientras no cambien los datos del [visor](../../../apps/databi-client/src/components/reports/ReportViewer.tsx).
6. [x] Preparar las filas completas de impresión y las secciones de exportación solo cuando se solicitan; conservar la impresión nativa con los eventos del navegador.
7. [x] Reducir trabajo inicial del [servidor](../../../apps/databi-server/services/reportService.ts) con consultas independientes en paralelo y evitar copiar filas sin filtros en la [consulta de reportes](../../../apps/databi-server/reports/reportQuery.ts).
8. [x] Usar las capacidades y columnas iniciales del catálogo para el listado de artículos en [columnas](../../../apps/databi-client/src/components/reports/reportColumnUtils.ts) y [visor](../../../apps/databi-client/src/components/reports/ReportViewer.tsx), sin sustituir preferencias guardadas.
9. [x] Reutilizar las mismas capacidades para No Ventas y Facturación-Pagos, sin modificar el mecanismo de filtros del visor.
10. [x] Aplicar formato de decimales y negativos, escala monetaria e indicadores en [formato](../../../apps/databi-client/src/components/reports/reportNumberFormat.ts) y [visor](../../../apps/databi-client/src/components/reports/ReportViewer.tsx); transmitir los ajustes a impresión y archivos del Servidor.
11. [x] Guardar por ámbito los ajustes de [preferencias](../../../apps/databi-client/src/hooks/useColumnVisibilityPreference.ts), reflejarlos inmediatamente y serializar cambios sucesivos con notificación y recuperación ante errores.
12. [ ] Verificar indicadores, guardado e impresión y archivos con datos reales en navegador autenticado conforme a [validación](validacion.md).
13. [x] Enlazar el [estándar integral de reportes](requerimientos.md#estándar-integral-para-reportes) con este paquete, preservando los contratos del visor.
14. [x] Redistribuir la documentación: navegación y presentación específicas quedan aquí; tipos en el spec homólogo, tabla genérica en Visor y parámetros, persistencia/exportación en Plantillas.
15. [x] Seleccionar automáticamente la primera fuente y el primer reporte disponible en [ReportViewer](../../../apps/databi-client/src/components/reports/ReportViewer.tsx), conservar elecciones válidas y excluir catálogos obsoletos del [selector](../../../apps/databi-client/src/components/reports/ReportSelector.tsx).
16. [ ] Verificar visualmente la selección inicial y los cambios de fuente en navegador autenticado, conforme a [validación](validacion.md#selección-automática-2026-12-07).

## Backend (BE) — Plan: API y reglas de reportes

### Implementación vigente

1. Las [rutas](../../../apps/databi-server/routes/reportRoutes.ts) exponen catálogo, ejecución, comparación y dos variantes de exportación.
2. El [registro](../../../apps/databi-server/reports/reportRegistry.ts) resuelve el proveedor por tipo de origen y filtra el catálogo según tablas.
3. El [proveedor QuickBooks Desktop](../../../apps/databi-server/reports/origins/quickbooksDesktop/reportProvider.ts) registra facturación, ventas, análisis de clientes/cobros, antigüedad e informes de artículos.
4. [x] Enriquecer el listado de artículos desde el esquema y los parámetros de Items; la [estrategia](../../../apps/databi-server/reports/strategies/itemListReportStrategy.ts) calcula reglas y proyecta las columnas.
5. [x] Aplicar actividad en aplicación y últimas operaciones a [clientes sin ventas](../../../apps/databi-server/reports/strategies/customersWithoutSalesReportStrategy.ts) y [artículos sin ventas](../../../apps/databi-server/reports/strategies/itemsWithoutSalesReportStrategy.ts), reutilizando la [consulta de cantidades por documento](../../../apps/databi-server/reports/noSalesReportUtils.ts).
6. [x] Implementar [Facturación-Pagos](../../../apps/databi-server/reports/strategies/billingPaymentsByCustomerReportStrategy.ts): consultar por período cada documento de facturación y la tabla de pagos configurada, valorar en CRC antes de sumar, restar notas de crédito, agrupar por cliente consolidado, conservar clientes con solo pagos y calcular una tasa nula cuando no exista facturación recuperable.
7. [x] Mantener desactivados totales, pivote y ranking en esos reportes; comprobar requisitos de datos sin ampliar la importación.
8. [x] Validar y guardar formato y escala independientes en [preferencias](../../../apps/databi-server/services/userViewPreferenceService.ts), [solicitudes](../../../apps/databi-server/schemas/report.ts) y [archivos](../../../apps/databi-server/services/reportTemplateService.ts), preservando los formatos anteriores.
9. [x] Aplicar el [contrato de formato](../../../apps/databi-server/reports/reportNumberFormat.ts), la escala y la leyenda en [exportaciones](../../../apps/databi-server/reports/exportFormat.ts), conservando los números originales en Excel y el tipo de las cantidades.
10. [ ] Validar visualmente archivos reales en navegador autenticado según [validación](validacion.md).
11. [x] Documentar el [estándar integral](requerimientos.md#estándar-integral-para-reportes) en el paquete existente y enlazar los contratos y consumidores de las tres capas.
12. [x] Derivar el cálculo y la descripción de Facturación-Pagos del Composite aditivo; cargar overrides de pagos y operandos, y comprobar los requisitos en la fuente seleccionada. La evidencia y el recorrido real pendiente están en [validación](validacion.md).
13. [x] Redistribuir la documentación: API/ejecución quedan aquí, significado y tipos en Tipos de reportes, moneda en Consolidación monetaria, archivos en Plantillas y presentación en el cliente.
14. [ ] Alinear los helpers y estrategias de reportes con el motor unificado de Etapa 1 en [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/plan.md) (`baseCurrency` sin `CRC` hardcodeado, `sourceHomeCurrency === baseCurrency`, `consolidatedCustomer` true/false y regla de `SalesReceipt` / líneas de detalle).

# Plan: API y reglas de reportes

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. Las [rutas](../../routes/reportRoutes.ts) exponen catálogo, ejecución, comparación y dos variantes de exportación.
2. El [registro](../../reports/reportRegistry.ts) resuelve el proveedor por tipo de origen y filtra el catálogo según tablas.
3. El [proveedor QuickBooks Desktop](../../reports/origins/quickbooksDesktop/reportProvider.ts) registra facturación, ventas, análisis de clientes/cobros, antigüedad e informes de artículos.
4. [x] Enriquecer el listado de artículos desde el esquema y los parámetros de Items; la [estrategia](../../reports/strategies/itemListReportStrategy.ts) calcula reglas y proyecta las columnas.
5. [x] Aplicar actividad en aplicación y últimas operaciones a [clientes sin ventas](../../reports/strategies/customersWithoutSalesReportStrategy.ts) y [artículos sin ventas](../../reports/strategies/itemsWithoutSalesReportStrategy.ts), reutilizando la [consulta de cantidades por documento](../../reports/noSalesReportUtils.ts).
6. [x] Implementar [Facturación-Pagos](../../reports/strategies/billingPaymentsByCustomerReportStrategy.ts): consultar por período cada documento de facturación y la tabla de pagos configurada, valorar en CRC antes de sumar, restar notas de crédito, agrupar por cliente consolidado, conservar clientes con solo pagos y calcular una tasa nula cuando no exista facturación recuperable.
7. [x] Mantener desactivados totales, pivote y ranking en esos reportes; comprobar requisitos de datos sin ampliar la importación.
8. [x] Validar y guardar formato y escala independientes en [preferencias](../../services/userViewPreferenceService.ts), [solicitudes](../../schemas/report.ts) y [archivos](../../services/reportTemplateService.ts), preservando los formatos anteriores.
9. [x] Aplicar el [contrato de formato](../../reports/reportNumberFormat.ts), la escala y la leyenda en [exportaciones](../../reports/exportFormat.ts), conservando los números originales en Excel y el tipo de las cantidades.
10. [ ] Validar visualmente archivos reales en navegador autenticado según [validación](validacion.md).
11. [x] Documentar el [estándar integral](requerimientos.md#estándar-integral-para-reportes) en el paquete existente y enlazar los contratos y consumidores de las tres capas.
12. [x] Derivar el cálculo y la descripción de Facturación-Pagos del Composite aditivo; cargar overrides de pagos y operandos, y comprobar los requisitos en la fuente seleccionada. La evidencia y el recorrido real pendiente están en [validación](validacion.md).
13. [x] Redistribuir la documentación: API/ejecución quedan aquí, significado y tipos en Tipos de reportes, moneda en Consolidación monetaria, archivos en Plantillas y presentación en el cliente.

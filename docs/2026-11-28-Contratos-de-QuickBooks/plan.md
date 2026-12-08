# Plan: Contratos de QuickBooks Desktop

[requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [catálogo](../../src/defaultTablesByExternalDb.ts) declara tablas, alias, campos y sugerencias de parámetros por origen.
2. El mismo catálogo expone campos no seleccionables, subtipos de artículo y el esquema normalizado de `Items`.
3. La [entrada pública](../../src/index.ts) exporta los tipos y catálogos junto con contratos de resultados de reportes.
4. [x] Compartir la marca opcional de visibilidad inicial y las etiquetas del listado de artículos en [reportes](../../src/reportApiExtensions.ts).
5. [x] Mantener en el mismo vocabulario los nuevos encabezados de No Ventas y Facturación-Pagos.
6. [x] Añadir `ReceivePayment` al [catálogo](../../src/defaultTablesByExternalDb.ts) y sus [alias](../../src/tableAliases.ts), con los campos mínimos requeridos por Facturación-Pagos.

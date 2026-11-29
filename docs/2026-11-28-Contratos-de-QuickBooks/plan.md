# Plan: Contratos de QuickBooks Desktop

[requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [catálogo](../../src/defaultTablesByExternalDb.ts) declara tablas, alias, campos y sugerencias de parámetros por origen.
2. El mismo catálogo expone campos no seleccionables, subtipos de artículo y el esquema normalizado de `Items`.
3. La [entrada pública](../../src/index.ts) exporta los tipos y catálogos junto con contratos de resultados de reportes.

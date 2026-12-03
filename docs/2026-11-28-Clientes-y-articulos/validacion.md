# Validación: Clientes y artículos de QuickBooks Desktop

[plan](plan.md) · [requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `npm run test:items` pasó (2/2) con MongoDB de prueba y respuestas simuladas del origen. La [suite de importación](../../tests/itemsImport.test.ts) verifica los seis subtipos, conservación de parámetros y rechazo de identidades duplicadas ambiguas. `npm run test:indicators` pasó (3/3 contando el subcaso); incluye [artículos sin ventas](../../tests/indicatorQueryService.test.ts).
- **Navegador local:** Reportes → Clientes → seleccionar una fuente compatible → abrir el catálogo. Se observaron `Listado de clientes`, `Listado de artículos`, `Costos de artículos` y `Artículos sin ventas`. La herramienta de navegador falló al seleccionar `Listado de artículos`; no se confirmó su resultado en este recorrido.
- **Correo de contacto:** la [prueba de `contactEmail`](../../tests/customerContactEmail.test.ts) rechaza un formato inválido, guarda el valor sin espacios externos, permite borrarlo y no modifica `Email`. Cubre la edición manual y el Excel de todos los parámetros con una fuente sin el `VirtualParam` previo.
- **No ejecutado: conciliación con QuickBooks en `dev`.** Con una fuente confirmada de prueba, comparar nombres y tipos físicos, configuración real de parámetros y conteos agregados por subtipo con las filas normalizadas. No incluir valores de clientes, IDs sin enmascarar ni secretos en la evidencia. La inspección del código y los tests simulados no sustituyen esa conciliación.

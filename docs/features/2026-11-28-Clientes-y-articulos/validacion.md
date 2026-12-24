# Validación: Clientes, artículos y contratos de QuickBooks

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Validación: Clientes y artículos de QuickBooks Desktop

### Evidencia y criterios de aceptación

#### Injerencia pendiente: configuración avanzada

- En la ejecución actual, `npm run test:items` falló 1/2 por una expectativa anterior que no incluye el `runId` devuelto por la sincronización. No se completó el resto de esa prueba; ver [evidencia y límites](../2026-12-17-Configuracion-avanzada-empresa/validacion.md). El resultado histórico inferior no acredita esta ejecución.
- Está pendiente resolver la coherencia concurrente cuando una regla calculada modifica la referencia y se cuenta incompletitud global; el costo del conteo global también requiere medición representativa. Detalles en la [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md).

- [ ] Validar que los seis tipos deshabilitados se ocultan en servidor, permanecen almacenados y se siguen importando; probar reactivación, joins y preservación de cálculos recibidos de QB. Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.
- [ ] Con tipos desactivados, una referencia a artículo no identificable debe generar error explícito para corregir o sincronizar, sin borrar datos; existe implementación focalizada, pero falta la validación integral.

- **Pruebas locales:** `npm run test:items` pasó (2/2) con MongoDB de prueba y respuestas simuladas del origen. La [suite de importación](../../../apps/databi-server/tests/itemsImport.test.ts) verifica los seis subtipos, conservación de parámetros y rechazo de identidades duplicadas ambiguas. `npm run test:indicators` pasó (3/3 contando el subcaso); incluye [artículos sin ventas](../../../apps/databi-server/tests/indicatorQueryService.test.ts).
- **Navegador local:** Reportes → Clientes → seleccionar una fuente compatible → abrir el catálogo. Se observaron `Listado de clientes`, `Listado de artículos`, `Costos de artículos` y `Artículos sin ventas`. La herramienta de navegador falló al seleccionar `Listado de artículos`; no se confirmó su resultado en este recorrido.
- **Correo de contacto:** la [prueba de `contactEmail`](../../../apps/databi-server/tests/customerContactEmail.test.ts) rechaza un formato inválido, guarda el valor sin espacios externos, permite borrarlo y no modifica `Email`. Cubre la edición manual y el Excel de todos los parámetros con una fuente sin el `VirtualParam` previo.
- **No ejecutado: conciliación con QuickBooks en `dev`.** Con una fuente confirmada de prueba, comparar nombres y tipos físicos, configuración real de parámetros y conteos agregados por subtipo con las filas normalizadas. No incluir valores de clientes, IDs sin enmascarar ni secretos en la evidencia. La inspección del código y los tests simulados no sustituyen esa conciliación.

## SharedTypes (contrato público) ? Validación: Contratos de QuickBooks Desktop

### Evidencia y criterios de aceptación

- [x] `npm run build` pasó con los encabezados de No Ventas y Facturación-Pagos; ambos consumidores pasaron su typecheck local.
- [x] Los encabezados publicados se verificaron mediante la [prueba del consumidor Cliente](../../../apps/databi-client/tests/reportActiveTable.test.ts), con 1/1 casos aprobados; comando y entorno en su [validación](../2026-11-28-Reportes/validacion.md).

- [x] El contrato opcional compila y los consumidores locales lo aceptan: `npm run build`, typechecks de Cliente y Servidor, y los casos enfocados `Items has Spanish labels|report vocabulary` pasaron en Windows. Las pruebas del [catálogo de Servidor](../../../apps/databi-server/tests/reportRegistry.test.ts) y de [columnas de Cliente](../../../apps/databi-client/tests/reportActiveTable.test.ts) verifican su uso.
- [ ] Paquete publicado e instalación limpia en ambos consumidores: no ejecutados; la comprobación local utilizó enlaces al repositorio de SharedTypes.
- **Verificación del inventario técnico:** `npm run build` y [pruebas del catálogo de artículos](../../../packages/sharedtypes/tests/itemsTableSchema.test.cjs) pasaron (3/3). Comprueban etiquetas, campos y las seis rutas nativas que alimentan `Items` sin aparecer como tablas seleccionables por separado.
- **Local:** `npm run build` pasó. Con `node --test tests/*.test.cjs` pasaron 28 de 29 casos, incluido el esquema de artículos. Falló la comprobación de que la raíz del paquete expone `sumReportHomeCurrencyRows` con la misma identidad para el consumidor ESM (`tests/reports.test.cjs`).
- **Correo de contacto:** las [pruebas de formato](../../../packages/sharedtypes/tests/emailFormat.test.mjs) aceptan direcciones comunes y rechazan valores incompletos o con espacios. También comprueban que solo `Customer.contactEmail` exige formato y que aparece después de `Email`, con su alias.
- **Navegador local:** la librería no tiene interfaz propia. Como comprobación de sus consumidores, se observaron encabezados de `Cuenta` en el visor y un catálogo para una fuente QuickBooks en Reportes. No se verificaron todos los campos, subtipos ni las relaciones contra el origen.
- [x] Pagos recibidos: `npm run build` pasó y la prueba focalizada del [catálogo](../../../packages/sharedtypes/tests/reports.test.cjs) confirmó que `ReceivePayment` expone fecha, cliente por ID/nombre, monto, moneda, tipo de cambio y monto local, con alias para todos los campos.
- [ ] Pagos recibidos con origen real: no se ejecutó una importación contra Skyvia/QuickBooks autenticado; también queda pendiente seleccionar y sincronizar la nueva tabla en la conexión que ejecutará el reporte.
- [ ] **Injerencia pendiente (Consolidación monetaria — Etapa 1):** verificar alias, metadato de solo lectura y compatibilidad hacia atrás de `amountInBaseCurrency` en las 6 tablas de ventas sin alterar campos físicos ni `VirtualParam` editables; ver [validación de Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/validacion.md).

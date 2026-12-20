# Validación: API y reglas de reportes

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

### Injerencia pendiente: configuración avanzada

- [ ] Contrastar todos los reportes afectados, moneda base, exclusiones, cálculos QB frente a propios y joins por tipo de artículo; conservar criterios existentes mientras se resuelven sus conflictos. Ejecutar además la [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

### Redistribución documental

- [x] Revisión estática de la matriz de responsabilidades en [requerimientos](requerimientos.md) y contraste con los specs de tipos, moneda, plantillas y cliente. Los enlaces locales del paquete siguen resolviendo.

### Formato, escala y preferencias

- [x] En Windows, `node --import tsx --test tests\exportFormat.test.ts tests\userViewPreference.test.ts` pasó 32/32. Las [pruebas de exportación](../../tests/exportFormat.test.ts) y [preferencias](../../tests/userViewPreference.test.ts) cubren los cuatro formatos, escala y leyenda, cantidades y porcentajes, aislamiento, restablecimiento de columnas y contratos. Incluyen generación y descarga simulada de PDF y Excel con escala, valores numéricos originales en Excel y `whole-accounting`. Los formatos de miles y millones se contrastaron también con `xlsx.SSF`; el registro diferido emitió advertencias en el entorno simulado.
- [x] `node --import tsx --test tests\reportRegistry.test.ts` pasó 24/24 en Windows tras declarar la cantidad de inventario como número. `npm run typecheck` pasó.
- [ ] Comprobación visual de impresión y archivos generados desde una sesión autenticada: no ejecutada.

### Reglas y catálogo

- [x] Estándar integral: revisión de [contrato compartido](../../../DATABI-SharedTypes/src/reports.ts), [registro](../../reports/reportRegistry.ts), [servicio](../../services/reportService.ts), [estrategia](../../reports/strategies/billingPaymentsByCustomerReportStrategy.ts) y [servicio del cliente](../../../Cliente/databi-app/src/api/reportServices.ts). La especificación distingue criterios para nuevos cambios de evidencia de los reportes existentes.
- [x] Composite, overrides y preservación de indicadores: en Windows, `node --import tsx --test tests\reportRegistry.test.ts tests\logicalRuleCompiler.test.ts tests\indicatorQueryService.test.ts` pasó 42/42 con MongoDB local. Las [pruebas](../../tests/indicatorQueryService.test.ts) cubren overrides en las tres tablas de facturación y pagos, crédito USD con equivalente CRC sin tasa, crédito no recuperable con parcial y los consumidores anteriores por moneda. El [compilador](../../tests/logicalRuleCompiler.test.ts) cubre paréntesis, signos y operandos repetidos y rechaza productos en la descomposición aditiva.
- [x] Fuente seleccionada y ayuda: `node --import tsx --test --test-name-pattern="legacy seller scope" tests\authorization.test.ts` pasó 1/1 con MongoDB local. La [prueba](../../tests/authorization.test.ts) comprueba que una tabla de pagos en otra fuente no habilita el reporte y que el catálogo incorpora el override de recibos en la fuente seleccionada. Hubo advertencias de escritura diferida de logs en el entorno de prueba.
- [x] `npm run typecheck` pasó en Servidor tras el refactor.
- [ ] Fuente real y navegador autenticado para el estándar y Facturación-Pagos: no ejecutados; no se ha contrastado la sincronización de pagos ni las cifras reales.
- [x] No Ventas: `node --import tsx --test --test-name-pattern="No Ventas|Facturación Pagos|articulos sin ventas agrupa" tests\indicatorQueryService.test.ts` pasó 3/3 en Windows con MongoDB local. La [prueba](../../tests/indicatorQueryService.test.ts) cubre valores Activo/Sí/Si, uso de IsActive solo cuando activeAnalysis está vacío, valores inactivos, inventario positivo, límites del período, recibos con referencias por nombre, monto con impuestos, suma de cantidades y compras futuras excluidas. Clientes sin operaciones y cantidades ausentes/inválidas conservan valores nulos. Mantiene una consulta de actividad por tabla de líneas y el agrupamiento antes del lookup.
- [x] Capacidades y columnas: `node --import tsx --test tests\reportRegistry.test.ts` pasó 24/24. El catálogo conserva período y desactiva totales, pivote y ranking para los tres reportes. `npm run typecheck` pasó.
- [x] Diagnóstico puntual Facturación-Pagos: la prueba anterior reproduce el error sin tabla de pagos y calcula 113 facturados, 56,5 pagados y tasa 50% con ReceivePayment configurada.
- [x] Facturación-Pagos: `npm run test:indicators` pasó 6/6 en Windows con MongoDB local. La [prueba focalizada](../../tests/indicatorQueryService.test.ts) confirma periodo inclusivo, facturas, recibos y notas de crédito valorados en CRC, resta de notas, agrupación de dos clientes en un consolidado, pago independiente de factura anterior, fila con solo pagos, tasa nula con facturación cero o conversión ausente y exclusión de pagos fuera del periodo.
- [x] Catálogo Facturación-Pagos: `node --import tsx --test tests\reportRegistry.test.ts` pasó 24/24; el reporte se oculta si no existe una tabla de pagos, se publica con `Invoice` + `ReceivePayment`/`Payment`/`CustomerPayment`, conserva el periodo y oculta totales, pivote y ranking.
- [ ] Recorrido visual posterior al ajuste de No Ventas: la página autenticada devolvió errores HTTP 500 al recargar y no permitió seleccionar la fuente; no se pudo confirmar el resultado con los datos reales. Antes del ajuste, se observó «Si» en el filtro de artículos y Activo Análisis vacío en los primeros 50 clientes visibles.
- [ ] Fuente real de Facturación-Pagos: no inspeccionada; falta confirmar el conjunto de tablas y campos de pagos de la conexión autenticada.

- [x] El catálogo de artículos declara ocho columnas iniciales, expone campos y parámetros sin duplicados y excluye configuración: `node --import tsx --test tests\reportRegistry.test.ts` pasó 23/23 en Windows; véase la [prueba](../../tests/reportRegistry.test.ts).
- [x] Precio público y cantidad total usan las reglas y sus overrides: `node --import tsx --test --test-name-pattern="listado de artículos calcula" tests\indicatorQueryService.test.ts` pasó 1/1 con MongoDB local de prueba; véase la [prueba](../../tests/indicatorQueryService.test.ts). `npm run typecheck` pasó.
- [ ] Contrastar los datos del listado y exportaciones en navegador autenticado; no se ejecutó en esta actualización.
- **Pruebas locales:** `npm test` pasó (203/203), incluidos catálogo, comparación, fechas, permisos y formatos. `npm run test:indicators` no quedó en verde (1/2).
- **Confirmado en navegador local:** la fuente elegida mostró el catálogo QuickBooks Desktop y `Listado de clientes` devolvió filas. Una búsqueda sin coincidencias mostró el estado vacío en la interfaz; no acredita el comportamiento de todas las estrategias de servidor.
- **No ejecutado en navegador:** contrastar resultados de detalle y totales con archivos exportados o probar una comparación de periodos.

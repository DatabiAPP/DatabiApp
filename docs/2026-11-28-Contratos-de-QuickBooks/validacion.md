# Validación: Contratos de QuickBooks Desktop

[plan](plan.md) · [requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- [x] `npm run build` pasó con los encabezados de No Ventas y Facturación-Pagos; ambos consumidores pasaron su typecheck local.
- [x] Los encabezados publicados se verificaron mediante la [prueba del consumidor Cliente](../../../Cliente/databi-app/tests/reportActiveTable.test.ts), con 1/1 casos aprobados; comando y entorno en su [validación](../../../Cliente/databi-app/docs/2026-11-28-Reportes/validacion.md).

- [x] El contrato opcional compila y los consumidores locales lo aceptan: `npm run build`, typechecks de Cliente y Servidor, y los casos enfocados `Items has Spanish labels|report vocabulary` pasaron en Windows. Las pruebas del [catálogo de Servidor](../../../Servidor/tests/reportRegistry.test.ts) y de [columnas de Cliente](../../../Cliente/databi-app/tests/reportActiveTable.test.ts) verifican su uso.
- [ ] Paquete publicado e instalación limpia en ambos consumidores: no ejecutados; la comprobación local utilizó enlaces al repositorio de SharedTypes.
- **Verificación del inventario técnico:** `npm run build` y [pruebas del catálogo de artículos](../../tests/itemsTableSchema.test.cjs) pasaron (3/3). Comprueban etiquetas, campos y las seis rutas nativas que alimentan `Items` sin aparecer como tablas seleccionables por separado.
- **Local:** `npm run build` pasó. Con `node --test tests/*.test.cjs` pasaron 28 de 29 casos, incluido el esquema de artículos. Falló la comprobación de que la raíz del paquete expone `sumReportHomeCurrencyRows` con la misma identidad para el consumidor ESM (`tests/reports.test.cjs`).
- **Correo de contacto:** las [pruebas de formato](../../tests/emailFormat.test.mjs) aceptan direcciones comunes y rechazan valores incompletos o con espacios. También comprueban que solo `Customer.contactEmail` exige formato y que aparece después de `Email`, con su alias.
- **Navegador local:** la librería no tiene interfaz propia. Como comprobación de sus consumidores, se observaron encabezados de `Cuenta` en el visor y un catálogo para una fuente QuickBooks en Reportes. No se verificaron todos los campos, subtipos ni las relaciones contra el origen.
- [x] Pagos recibidos: `npm run build` pasó y la prueba focalizada del [catálogo](../../tests/reports.test.cjs) confirmó que `ReceivePayment` expone fecha, cliente por ID/nombre, monto, moneda, tipo de cambio y monto local, con alias para todos los campos.
- [ ] Pagos recibidos con origen real: no se ejecutó una importación contra Skyvia/QuickBooks autenticado; también queda pendiente seleccionar y sincronizar la nueva tabla en la conexión que ejecutará el reporte.

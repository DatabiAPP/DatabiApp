# Validación: Contratos de QuickBooks Desktop

[plan](plan.md) · [requerimientos](requerimientos.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Verificación del inventario técnico:** `npm run build` y [pruebas del catálogo de artículos](../../tests/itemsTableSchema.test.cjs) pasaron (3/3). Comprueban etiquetas, campos y las seis rutas nativas que alimentan `Items` sin aparecer como tablas seleccionables por separado.
- **Local:** `npm run build` pasó. Con `node --test tests/*.test.cjs` pasaron 28 de 29 casos, incluido el esquema de artículos. Falló la comprobación de que la raíz del paquete expone `sumReportHomeCurrencyRows` con la misma identidad para el consumidor ESM (`tests/reports.test.cjs`).
- **Correo de contacto:** las [pruebas de formato](../../tests/emailFormat.test.mjs) aceptan direcciones comunes y rechazan valores incompletos o con espacios. También comprueban que solo `Customer.contactEmail` exige formato y que aparece después de `Email`, con su alias.
- **Navegador local:** la librería no tiene interfaz propia. Como comprobación de sus consumidores, se observaron encabezados de `Cuenta` en el visor y un catálogo para una fuente QuickBooks en Reportes. No se verificaron todos los campos, subtipos ni las relaciones contra el origen.

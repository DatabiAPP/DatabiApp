# Validación: API y reglas de reportes

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `npm test` pasó (203/203), incluidos catálogo, comparación, fechas, permisos y formatos. `npm run test:indicators` no quedó en verde (1/2).
- **Confirmado en navegador local:** la fuente elegida mostró el catálogo QuickBooks Desktop y `Listado de clientes` devolvió filas. Una búsqueda sin coincidencias mostró el estado vacío en la interfaz; no acredita el comportamiento de todas las estrategias de servidor.
- **No ejecutado en navegador:** contrastar resultados de detalle y totales con archivos exportados o probar una comparación de periodos.

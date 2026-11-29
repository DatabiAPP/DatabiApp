# Validación: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** se ejecutó `node --test --experimental-strip-types --experimental-specifier-resolution=node tests/*.test.cjs`: 68 de 74 casos pasaron, incluidos casos de filtros y agrupación por provincia. Los seis fallos impiden dar por aprobada la suite.
- **Confirmado en navegador local:** Reportes → Clientes muestra un catálogo al elegir una fuente compatible. `Listado de clientes` devolvió filas; una búsqueda sin coincidencias dejó la tabla sin filas y mostró «No hay resultados para los filtros aplicados». En otra empresa, el selector indicó que no había fuentes con la tabla requerida.
- **No ejecutado:** contraste de totales, comparación de periodos ni validación integral del pivote.

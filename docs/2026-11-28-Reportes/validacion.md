# Validación: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- [ ] Confirmar en ReportViewer que «Seleccione filtros» presenta Buscar como primera fila expansible, con Filtros avanzados y Limpiar filtros a su derecha, y distribuye período, fechas y moneda en filas adaptables.
- [ ] Confirmar visualmente en anchos estrecho, intermedio y amplio que el último control de una fila incompleta aprovecha el espacio libre y que el orden de tabulación sigue el orden visual.
- **Pruebas locales:** se ejecutó `node --test --experimental-strip-types --experimental-specifier-resolution=node tests/*.test.cjs`: 68 de 74 casos pasaron, incluidos casos de filtros y agrupación por provincia. Los seis fallos impiden dar por aprobada la suite.
- **Confirmado en navegador local:** Reportes → Clientes muestra un catálogo al elegir una fuente compatible. `Listado de clientes` devolvió filas; una búsqueda sin coincidencias dejó la tabla sin filas y mostró «No hay resultados para los filtros aplicados». En otra empresa, el selector indicó que no había fuentes con la tabla requerida.
- **No ejecutado:** contraste de totales, comparación de periodos ni validación integral del pivote.
- **Ajuste de layout 2026-12-01:** ESLint enfocado pasó para `ReportViewer.tsx`. La revisión estática confirma que Buscar va primero y que las fechas, período y moneda quedan debajo; el recorrido responsive autenticado sigue pendiente porque el navegador compartido está en `/login`. No se ejecutaron pruebas automatizadas.

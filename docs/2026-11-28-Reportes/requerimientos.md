# Requerimientos: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

La disponibilidad de reportes depende de la fuente y el catálogo. La interfaz ofrece filtros, agrupaciones y comparación donde el reporte lo admite. El resultado vacío no equivale a error. Véase [API de reportes](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md). El gráfico de ejemplo no acredita integración con el reporte; envío y gráficos son [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

La sección se titula **Seleccione filtros** y conserva el indicador correspondiente al orden de selección de la pantalla. Su primera fila contiene Buscar, que usa el ancho flexible disponible, seguido a la derecha por Filtros avanzados y Limpiar filtros. Los filtros de período, fechas y moneda se distribuyen en las filas siguientes. El layout se adapta al ancho disponible y los campos flexibles, incluido el último de una fila incompleta, aprovechan el espacio restante. Sigue la disposición de Listados generales y Registros de actividad.

Trazabilidad: ERS §3.7.

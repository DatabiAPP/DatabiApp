# Requerimientos: Reportes, filtros y pivote

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

La disponibilidad de reportes depende de la fuente y el catálogo. La interfaz ofrece filtros, agrupaciones y comparación donde el reporte lo admite. El resultado vacío no equivale a error. Véase [API de reportes](../../../../Servidor/docs/2026-11-28-Reportes/requerimientos.md). El gráfico de ejemplo no acredita integración con el reporte; envío y gráficos son [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

En **Más acciones → Formato de cifras**, cada usuario puede elegir **Dos decimales** (predeterminado), **Sin decimales** o **Negativos entre paréntesis** (con dos decimales). La elección se guarda por fuente y reporte, y se aplica a importes y totales en pantalla, impresión, PDF y Excel. El formato no modifica cálculos, moneda, porcentajes ni identificadores.

Trazabilidad: ERS §3.7.

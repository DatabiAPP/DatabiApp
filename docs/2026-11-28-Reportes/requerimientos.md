# Requerimientos: API y reglas de reportes

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

El cliente usa la clave de reporte y el contexto de la fuente, no los pipelines ni las colecciones internas. La fuente y el permiso se validan antes de ejecutar. Las reglas, campos y formatos vigentes están en el proveedor y sus estrategias: no se conservan ejemplos históricos como contrato. Véase [reportes del cliente](../../../Cliente/databi-app/docs/2026-11-28-Reportes/requerimientos.md) y [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md). Envío y gráficos integrados son [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

El formato de cifras se guarda junto a las preferencias de vista, por usuario, fuente y reporte. Restablecer columnas no restablece el formato. Impresión y generación de archivos aceptan `numberFormat` (`standard`, `whole`, `accounting`); si se omite, conservan el formato estándar. Los archivos guardados usan el formato de la solicitud aunque se cambie la preferencia después. Excel conserva los valores numéricos originales.

Trazabilidad: ERS §3.7.

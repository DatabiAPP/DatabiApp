# Requerimientos: Plantillas y exportación

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

Receta y plantilla son la misma configuración reutilizable, no un archivo ni una tarea programada. Las exportaciones inmediatas se preparan en la interfaz; los archivos guardados siguen el ciclo del [servidor](../../../../Servidor/docs/2026-11-28-Plantillas-y-archivos/requerimientos.md). Gráficos integrados y envío de reportes son [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

### Frontera de responsabilidad

- Esta capacidad gestiona formato solicitado, escala visible, preparación inmediata de impresión/PDF/Excel y presentación de archivos guardados.
- Las preferencias persistidas pertenecen a esta feature; no se duplican en filtros, columnas ni parámetros.
- Los valores originales, límites y periodos siguen perteneciendo a [Reportes del cliente](../2026-11-28-Reportes/requerimientos.md) y al contrato del servidor.
- La escala modifica solo presentación: cálculos, moneda, cantidades y porcentajes se conservan. La conversión y los datos parciales se documentan en [consolidación monetaria](../../../../Servidor/docs/2026-11-28-Consolidacion-monetaria/requerimientos.md).

Trazabilidad: ERS §3.7.

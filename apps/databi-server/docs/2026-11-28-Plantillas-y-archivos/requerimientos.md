# Requerimientos: Plantillas y archivos de reporte

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

Receta y plantilla nombran la misma configuración reutilizable, no un archivo ni una tarea programada. El archivo conserva el resultado generado y tiene un ciclo separado. Un estado completado no garantiza que el objeto siga en el almacén. Envío de reportes y gráficos integrados se siguen como [pendientes aprobados](../../constitución.md#roadmap-de-implementación).

### Frontera de responsabilidad

- Esta capacidad controla autorización y persistencia de plantillas, snapshots solicitados de formato/escala y estado/almacenamiento de archivos generados.
- Las reglas de negocio y los datos incluidos antes de exportar pertenecen a [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).
- La ejecución y preparación del resultado pertenecen a [API y reglas de reportes](../2026-11-28-Reportes/requerimientos.md).
- La conversión y los importes parciales pertenecen a [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md); el archivo conserva ese estado sin convertirlo a cero o valor completo.
- La presentación interactiva e inmediata se coordina con [plantillas y exportación del cliente](../../../Cliente/databi-app/docs/2026-11-28-Plantillas-y-exportacion/requerimientos.md).

Trazabilidad: ERS §3.7.

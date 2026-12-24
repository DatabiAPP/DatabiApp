# Requerimientos: Plantillas, archivos y exportaciones

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Plantillas y exportación

### Alcance, decisiones y contexto

Receta y plantilla son la misma configuración reutilizable, no un archivo ni una tarea programada. Las exportaciones inmediatas se preparan en la interfaz; los archivos guardados siguen el ciclo del servidor. Gráficos integrados y envío de reportes son [pendientes aprobados](../../../apps/databi-client/constitución.md#roadmap-de-implementación).

#### Frontera de responsabilidad

- Esta capacidad gestiona formato solicitado, escala visible, preparación inmediata de impresión/PDF/Excel y presentación de archivos guardados.
- Las preferencias persistidas pertenecen a esta feature; no se duplican en filtros, columnas ni parámetros.
- Los valores originales, límites y periodos siguen perteneciendo a [Reportes del cliente](../2026-11-28-Reportes/requerimientos.md) y al contrato del servidor.
- La escala modifica solo presentación: cálculos, moneda, cantidades y porcentajes se conservan. La conversión y los datos parciales se documentan en [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md). Las exportaciones inmediatas conservan los campos calculados en `baseCurrency` (incluido `amountInBaseCurrency` en tablas de ventas de Etapa 1), los importes nativos y el estado `null` frente a `0`, sin recalcular tipos de cambio en el cliente o exportador.

Trazabilidad: ERS §3.7.

## Backend (BE) — Requerimientos: Plantillas y archivos de reporte

### Alcance, decisiones y contexto

Receta y plantilla nombran la misma configuración reutilizable, no un archivo ni una tarea programada. El archivo conserva el resultado generado y tiene un ciclo separado. Un estado completado no garantiza que el objeto siga en el almacén. Envío de reportes y gráficos integrados se siguen como [pendientes aprobados](../../../apps/databi-server/constitución.md#roadmap-de-implementación).

#### Frontera de responsabilidad

- Esta capacidad controla autorización y persistencia de plantillas, snapshots solicitados de formato/escala y estado/almacenamiento de archivos generados.
- Las reglas de negocio y los datos incluidos antes de exportar pertenecen a [tipos de reportes](../2026-11-29-Tipos-de-reportes/requerimientos.md).
- La ejecución y preparación del resultado pertenecen a [API y reglas de reportes](../2026-11-28-Reportes/requerimientos.md).
- La conversión y los importes parciales pertenecen a [consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md); el archivo conserva el `baseCurrency`, los valores nativos y los campos calculados en moneda base (incluido `amountInBaseCurrency` en tablas de ventas de Etapa 1) con su estado (`null` ≠ `0`), sin recalcular tipos de cambio ni convertir ausencias a cero o valor completo.
- La presentación interactiva e inmediata se coordina con plantillas y exportación del cliente.

Trazabilidad: ERS §3.7.

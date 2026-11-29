# Plan: Observabilidad de sincronización

[Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. Registrar la ejecución y sus intentos por tabla en los [modelos de sincronización](../../models/syncRunModel.ts).
2. Actualizar fases, conteos y estado global desde el [orquestador de fuentes](../../externalDbHelpers/externalDbGenericMaster.ts) y el [servicio de seguimiento](../../services/syncRunService.ts).
3. Renovar la señal de actividad y cerrar ejecuciones interrumpidas sin descartar tablas completadas en el [servicio de seguimiento](../../services/syncRunService.ts).
4. Exponer estado actual, detalle, historial paginado, actividad y reintento por tabla desde las [rutas de fuentes](../../routes/externalDbRoutes.ts).
5. Reintentar solo la tabla fallida bajo el bloqueo de la fuente y recalcular el estado global en el [orquestador de fuentes](../../externalDbHelpers/externalDbGenericMaster.ts).

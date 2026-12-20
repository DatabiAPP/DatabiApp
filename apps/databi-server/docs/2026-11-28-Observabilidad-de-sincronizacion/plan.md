# Plan: Observabilidad de sincronización

[Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. Registrar la ejecución y sus intentos por tabla en los [modelos de sincronización](../../models/syncRunModel.ts).
2. Actualizar fases, conteos y estado global desde el [orquestador de fuentes](../../externalDbHelpers/externalDbGenericMaster.ts) y el [servicio de seguimiento](../../services/syncRunService.ts).
3. Renovar la señal de actividad y cerrar ejecuciones interrumpidas sin descartar tablas completadas en el [servicio de seguimiento](../../services/syncRunService.ts).
4. Exponer estado actual, detalle, historial paginado, actividad y reintento por tabla desde las [rutas de fuentes](../../routes/externalDbRoutes.ts).
5. Reintentar solo la tabla fallida bajo el bloqueo de la fuente y recalcular el estado global en el [orquestador de fuentes](../../externalDbHelpers/externalDbGenericMaster.ts).

## Interferencia aprobada, pendiente de implementación

1. [ ] Resolver la moneda local por fuente desde el servidor y usar CRC por defecto sin atribuir detección; preservar declaraciones existentes y mantener independiente cualquier edición manual.
2. [ ] Adoptar el [contrato público de SharedTypes](../../../DATABI-SharedTypes/docs/2026-11-28-Contratos-de-QuickBooks/plan.md) y autorizar su edición con `data_source:update` sobre la fuente y el tenant real resueltos en el Servidor; no requerir `company_settings:update` ni confiar en un tenant del payload.
3. [ ] Proteger el guardado con revisión optimista; rechazar ediciones obsoletas, preservar otras declaraciones y coordinar aviso/confirmación de diferencias vigentes con la [interfaz Cliente](../../../Cliente/databi-app/docs/2026-11-28-Acceso-y-empresas/plan.md).
4. [ ] Validar CRC como valor predeterminado cuando no hay moneda declarada ni metadata verificable, sin atribuirlo a detección. Validar acceso entre tenants, compatibilidad y no conversión con la [configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md).

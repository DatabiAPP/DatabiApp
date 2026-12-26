# Plan: Sincronización

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Seguimiento de sincronización

### Implementación

1. Presentar el progreso de la fuente en el [modal de fuentes](../../../apps/databi-client/src/components/appModals/DataSourceModal.tsx) y confirmar el cierre si hay una ejecución en curso.
2. Consultar periódicamente el estado con el [hook de seguimiento](../../../apps/databi-client/src/hooks/useSyncRunPolling.ts).
3. Mostrar una entrada por ejecución y abrir el detalle desde el [historial de actividad](../../../apps/databi-client/src/components/appModals/dataSourceModalComponents/StepLog.tsx).
4. Reintentar tablas fallidas [en secuencia](../../../apps/databi-client/src/utils/retryFailedTablesSequentially.ts) y contrastar respuestas ambiguas con el estado persistido.
5. Avisar del resultado terminal fuera del modal con el [monitor de la aplicación](../../../apps/databi-client/src/components/appData/AppDataSync.tsx).
6. [ ] **[Crítica — Modal `DataSourceModal` (Radix + pie fijo)]** Corregir el `ConsoleError` de Radix (`DialogTitle`/`DialogDescription`) en [DataSourceModal](../../../apps/databi-client/src/components/appModals/DataSourceModal.tsx), migrar el contenedor del modal al shell canónico de encabezado fijo + cuerpo desplazable único + `ModalFooter` siempre visible (evitando empujar `Actualizar tablas`, `Cancelar` y `Guardar`/`Actualizar` fuera del viewport), eliminar la etiqueta duplicada `"Moneda local de la fuente"` en modo edición, armonizar los botones `Editar`/`Eliminar` de [DataSourceCard](../../../apps/databi-client/src/components/dataSourceCard.tsx) y asegurar `pb-20 md:pb-4` móvil en [fuentes-de-datos/page.tsx](<../../../apps/databi-client/src/app/(dashboard)/centro-de-ajustes/fuentes-de-datos/page.tsx>).

## Backend (BE) — Plan: Observabilidad de sincronización

### Implementación

1. Registrar la ejecución y sus intentos por tabla en los [modelos de sincronización](../../../apps/databi-server/models/syncRunModel.ts).
2. Actualizar fases, conteos y estado global desde el [orquestador de fuentes](../../../apps/databi-server/externalDbHelpers/externalDbGenericMaster.ts) y el [servicio de seguimiento](../../../apps/databi-server/services/syncRunService.ts).
3. Renovar la señal de actividad y cerrar ejecuciones interrumpidas sin descartar tablas completadas en el [servicio de seguimiento](../../../apps/databi-server/services/syncRunService.ts).
4. Exponer estado actual, detalle, historial paginado, actividad y reintento por tabla desde las [rutas de fuentes](../../../apps/databi-server/routes/externalDbRoutes.ts).
5. Reintentar solo la tabla fallida bajo el bloqueo de la fuente y recalcular el estado global en el [orquestador de fuentes](../../../apps/databi-server/externalDbHelpers/externalDbGenericMaster.ts).

### Interferencia aprobada, pendiente de implementación

1. [ ] Resolver la moneda local por fuente desde el servidor y usar CRC por defecto sin atribuir detección; preservar declaraciones existentes y mantener independiente cualquier edición manual.
2. [ ] Adoptar el [contrato público de SharedTypes](../2026-11-28-Clientes-y-articulos/plan.md) y autorizar su edición con `data_source:update` sobre la fuente y el tenant real resueltos en el Servidor; no requerir `company_settings:update` ni confiar en un tenant del payload.
3. [ ] Proteger el guardado con revisión optimista; rechazar ediciones obsoletas, preservar otras declaraciones y coordinar aviso/confirmación de diferencias vigentes con la [interfaz Cliente](../2026-11-28-Acceso-y-empresas/plan.md).
4. [ ] Validar CRC como valor predeterminado cuando no hay moneda declarada ni metadata verificable, sin atribuirlo a detección. Validar acceso entre tenants, compatibilidad y no conversión con la [configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/plan.md).

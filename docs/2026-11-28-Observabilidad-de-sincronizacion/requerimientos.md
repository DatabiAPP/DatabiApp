# Requerimientos: Observabilidad de sincronización

[Plan](plan.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

- El [modelo persistente](../../models/syncRunModel.ts) registra por empresa y fuente la ejecución, disparador, actor cuando corresponde, fechas, conteos y detalle por tabla. Los intentos se identifican por ejecución, tabla y número de intento. La actividad registra cambios a partir de su auditoría; no reconstruye cambios históricos ni devuelve valores de credenciales.
- El [contrato compartido](../../../DATABI-SharedTypes/src/sync.ts) distingue estados de ejecución (`pending`, `syncing`, `completed`, `partially_completed`, `failed`) y tabla (`pending`, `loading`, `writing`, `completed`, `failed`, `retrying`). Una falla de tabla no revierte las exitosas. El progreso persistido distingue filas leídas y escritas y refleja el error y la fase cuando existen.
- Se conservan los nombres canónicos de tabla en los registros y las peticiones. El Cliente muestra el alias compartido de la fuente, o el nombre canónico si no hay alias. El historial y el progreso muestran errores localizados, incluso para ejecuciones antiguas, sin exponer texto crudo del proveedor o del cliente HTTP ni fases sin etiqueta.
- El [servicio de seguimiento](../../services/syncRunService.ts) actualiza la señal de actividad cada 15 segundos. Si una ejecución activa pasa 60 segundos sin señal, una consulta elegible puede finalizarla, marcar las tablas inconclusas con `SYNC_INTERRUPTED` y conservar las exitosas.
- Las [rutas de fuentes](../../routes/externalDbRoutes.ts) resuelven la empresa desde la fuente persistida: estado, historial, actividad y detalle requieren `data_source:read`; reintentar requiere `data_source:sync`. El historial de intentos conserva el fallo anterior sin exponerlo como error actual si la tabla se recupera.
- El [orquestador](../../externalDbHelpers/externalDbGenericMaster.ts) aplica inserción de claves nuevas cuando se actualizan tablas manualmente o se reintenta esa actualización. No modifica filas existentes ni borra las ausentes. Puede usar un checkpoint cuando la tabla lo permite; no garantiza una lectura incremental en todas las fuentes.
- El [seguimiento en Cliente](../../../Cliente/databi-app/docs/2026-11-28-Seguimiento-de-sincronizacion/requerimientos.md) cubre el modal, el historial y los avisos. No hay cancelación por el usuario, reintento automático de tablas ni notificaciones fuera de la aplicación.

### Contratos HTTP de fuentes

- Los [DTO compartidos](../../../DATABI-SharedTypes/src/dataSourceList.ts) distinguen el listado de gestión del listado reducido. Ambos mantienen `sync` y omiten `importCheckpoints`. Por compatibilidad, la vista reducida mantiene `endpointUrl: ""` y `auth: {}` sin devolver sus valores reales.
- El [servicio de fuentes](../../services/externalDbService.ts) serializa detalle, edición, creación y mutaciones de tablas sin devolver el documento Mongoose. La creación completa añade `sync` y `syncRunId`; el detalle no incorpora el resumen del listado. El [servicio del Cliente](../../../Cliente/databi-app/src/api/externalDbService.ts) consume los DTO y conserva el resumen al editar.
- Los [controladores](../../controllers/externalDbController.ts) usan entradas de los schemas de cada operación y no aceptan la empresa propietaria desde el DTO de salida. La actualización por lote conserva las tablas que no se enviaron. Si se difiere una eliminación por bloqueo, el controlador responde `202` con `{ queued: true, message }` en vez del DTO de la eliminación inmediata.

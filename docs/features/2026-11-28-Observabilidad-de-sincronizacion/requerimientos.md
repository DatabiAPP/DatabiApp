# Requerimientos: Sincronización

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Seguimiento de sincronización

### Alcance, decisiones y contexto

- El [modal de fuentes](../../../apps/databi-client/src/components/appModals/DataSourceModal.tsx) permite ver el estado y progreso durante la sincronización. Cerrar el modal con confirmación no cancela la ejecución. La fuente sigue disponible para consultar su estado e historial.
- El [historial](../../../apps/databi-client/src/components/appModals/dataSourceModalComponents/StepLog.tsx) presenta la creación de la conexión, una entrada seleccionable por ejecución y cambios de configuración cuando existe el registro. El detalle muestra estados, filas escritas y errores por tabla; una ejecución parcial no oculta las tablas completadas.
- Las tablas se muestran con el alias compartido de la fuente, sin cambiar sus identificadores en las peticiones. El historial, el progreso y los avisos muestran mensajes localizados en vez del texto crudo del proveedor o del cliente HTTP. Esto incluye errores de ejecuciones antiguas; las fases sin etiqueta se omiten.
- Mientras el detalle está activo, el [hook](../../../apps/databi-client/src/hooks/useSyncRunPolling.ts) consulta el progreso; deja de hacerlo al alcanzar un estado terminal o desmontarse. El [monitor global](../../../apps/databi-client/src/components/appData/AppDataSync.tsx) sigue las ejecuciones en la aplicación abierta y muestra un aviso terminal con acceso al detalle. No envía avisos fuera de la aplicación.
- Se puede reintentar una tabla fallida o recorrer las fallidas [una por una](../../../apps/databi-client/src/utils/retryFailedTablesSequentially.ts). Si una respuesta HTTP es ambigua, el cliente contrasta el estado persistido antes de continuar. La autorización y el bloqueo de escritura pertenecen al feature de Servidor.

#### Consistencia visual y calidad del modal de Fuentes de datos

- [DataSourceModal](../../../apps/databi-client/src/components/appModals/DataSourceModal.tsx) debe cumplir íntegramente el [protocolo de Modales y diálogos](../2026-12-01-Modales-y-dialogos/requerimientos.md): eliminar el `ConsoleError` de Radix (`DialogTitle` / `DialogDescription` accesible y válido), reemplazar el scroll completo del diálogo (`overflow-y-auto` en `DialogContent`, que hoy empuja `Actualizar tablas`, `Cancelar` y `Guardar`/`Actualizar` fuera de pantalla en `1280×800`) por el shell canónico de encabezado fijo (`shrink-0`), cuerpo desplazable único (`min-h-0 flex-1 overflow-y-auto`) y pie fijo (`ModalFooter`), y retirar la repetición consecutiva de la etiqueta `"Moneda local de la fuente"` en modo edición.
- En [DataSourceCard](../../../apps/databi-client/src/components/dataSourceCard.tsx), armonizar las acciones de fila (`Editar` / `Eliminar`) con el patrón consistente de `ActionButton` / botones de acción de la app y mantener en móvil (`390×844`) espacio inferior suficiente (`pb-20 md:pb-4`) para que el FAB `Agregar` nunca tape la paginación.

## Backend (BE) — Requerimientos: Observabilidad de sincronización

### Alcance, decisiones y contexto

- El [modelo persistente](../../../apps/databi-server/models/syncRunModel.ts) registra por empresa y fuente la ejecución, disparador, actor cuando corresponde, fechas, conteos y detalle por tabla. Los intentos se identifican por ejecución, tabla y número de intento. La actividad registra cambios a partir de su auditoría; no reconstruye cambios históricos ni devuelve valores de credenciales.
- El [contrato compartido](../../../packages/sharedtypes/src/sync.ts) distingue estados de ejecución (`pending`, `syncing`, `completed`, `partially_completed`, `failed`) y tabla (`pending`, `loading`, `writing`, `completed`, `failed`, `retrying`). Una falla de tabla no revierte las exitosas. El progreso persistido distingue filas leídas y escritas y refleja el error y la fase cuando existen.
- Se conservan los nombres canónicos de tabla en los registros y las peticiones. El Cliente muestra el alias compartido de la fuente, o el nombre canónico si no hay alias. El historial y el progreso muestran errores localizados, incluso para ejecuciones antiguas, sin exponer texto crudo del proveedor o del cliente HTTP ni fases sin etiqueta.
- El [servicio de seguimiento](../../../apps/databi-server/services/syncRunService.ts) actualiza la señal de actividad cada 15 segundos. Si una ejecución activa pasa 60 segundos sin señal, una consulta elegible puede finalizarla, marcar las tablas inconclusas con `SYNC_INTERRUPTED` y conservar las exitosas.
- Las [rutas de fuentes](../../../apps/databi-server/routes/externalDbRoutes.ts) resuelven la empresa desde la fuente persistida: estado, historial, actividad y detalle requieren `data_source:read`; reintentar requiere `data_source:sync`. El historial de intentos conserva el fallo anterior sin exponerlo como error actual si la tabla se recupera.
- El [orquestador](../../../apps/databi-server/externalDbHelpers/externalDbGenericMaster.ts) aplica inserción de claves nuevas cuando se actualizan tablas manualmente o se reintenta esa actualización. No modifica filas existentes ni borra las ausentes. Puede usar un checkpoint cuando la tabla lo permite; no garantiza una lectura incremental en todas las fuentes.
- El seguimiento en Cliente cubre el modal, el historial y los avisos. No hay cancelación por el usuario, reintento automático de tablas ni notificaciones fuera de la aplicación.

#### Contratos HTTP de fuentes

- Los [DTO compartidos](../../../packages/sharedtypes/src/dataSourceList.ts) distinguen el listado de gestión del listado reducido. Ambos mantienen `sync` y omiten `importCheckpoints`. Por compatibilidad, la vista reducida mantiene `endpointUrl: ""` y `auth: {}` sin devolver sus valores reales.
- El [servicio de fuentes](../../../apps/databi-server/services/externalDbService.ts) serializa detalle, edición, creación y mutaciones de tablas sin devolver el documento Mongoose. La creación completa añade `sync` y `syncRunId`; el detalle no incorpora el resumen del listado. El [servicio del Cliente](../../../apps/databi-client/src/api/externalDbService.ts) consume los DTO y conserva el resumen al editar.
- Los [controladores](../../../apps/databi-server/controllers/externalDbController.ts) usan entradas de los schemas de cada operación y no aceptan la empresa propietaria desde el DTO de salida. La actualización por lote conserva las tablas que no se enviaron. Si se difiere una eliminación por bloqueo, el controlador responde `202` con `{ queued: true, message }` en vez del DTO de la eliminación inmediata.

#### Moneda local por conexión — interferencia aprobada

El servidor resuelve la moneda local de cada QuickBooks a partir de metadata verificable o una declaración existente; ante ausencia de ambas, usa CRC como default aprobado, sin atribuirlo a detección. Una declaración manual se guarda independientemente de la creación. La moneda base continúa siendo propiedad de la empresa y se configura en [Configuración avanzada](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md). El contrato compartido y el flujo de Cliente están descritos en [SharedTypes](../2026-11-28-Clientes-y-articulos/requerimientos.md) y [Acceso y empresa activa](../2026-11-28-Acceso-y-empresas/requerimientos.md).

- La mutación de moneda local requiere `data_source:update`. La ruta debe resolver la fuente persistida, comprobar su tenant real y autorizar sobre ese recurso; no debe aceptar el tenant indicado por el cliente ni exigir `company_settings:update`.
- El guardado usa revisión optimista y rechaza valores obsoletos. Si la moneda declarada difiere de la moneda base empresarial, el Cliente requiere confirmación explícita. Si cambió la fuente o la base desde que se calculó la diferencia, se debe recalcular y solicitar confirmación vigente.
- Conservar los valores de moneda local ya asociados a sus fuentes y las declaraciones de las demás fuentes al editar una; mover el control no implica borrar ni convertir datos. La migración o compatibilidad de almacenamiento se debe verificar antes de retirar cualquier lectura anterior.
- Una fuente puede existir mientras aún no tiene moneda declarada; el guardado independiente no debe fingir atomicidad ni provocar la eliminación de la fuente si falla. Si no hay declaración ni metadata verificable, se usa CRC como valor predeterminado, no como moneda detectada. No hay detección automática implementada: se respeta metadata detectada ya persistida. Si la sincronización impide la edición, la declaración espera a que termine.
- La sincronización **no** muta ni materializa importes convertidos en las filas importadas (preservando la ejecución paralela con `pLimit` y el modo `insertOnly`): la conversión a moneda base se calcula en lectura según [Consolidación monetaria](../2026-11-28-Consolidacion-monetaria/requerimientos.md). Las conexiones existentes que omitan `ExchangeRate` o moneda (`CurrencyName`/`CurrencyId`) en `Invoice`, `CreditMemo` o `SalesReceipt` (y `TotalAmountInHomeCurrency` en `SalesReceipt` cuando esté disponible) deben configurar y resincronizar esos campos para obtener conversiones verificables.

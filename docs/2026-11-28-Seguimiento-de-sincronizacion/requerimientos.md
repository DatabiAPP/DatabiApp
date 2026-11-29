# Requerimientos: Seguimiento de sincronización

[Plan](plan.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

- El [modal de fuentes](../../src/components/appModals/DataSourceModal.tsx) permite ver el estado y progreso durante la sincronización. Cerrar el modal con confirmación no cancela la ejecución. La fuente sigue disponible para consultar su estado e historial.
- El [historial](../../src/components/appModals/dataSourceModalComponents/StepLog.tsx) presenta la creación de la conexión, una entrada seleccionable por ejecución y cambios de configuración cuando existe el registro. El detalle muestra estados, filas escritas y errores por tabla; una ejecución parcial no oculta las tablas completadas.
- Mientras el detalle está activo, el [hook](../../src/hooks/useSyncRunPolling.ts) consulta el progreso; deja de hacerlo al alcanzar un estado terminal o desmontarse. El [monitor global](../../src/components/appData/AppDataSync.tsx) sigue las ejecuciones en la aplicación abierta y muestra un aviso terminal con acceso al detalle. No envía avisos fuera de la aplicación.
- Se puede reintentar una tabla fallida o recorrer las fallidas [una por una](../../src/utils/retryFailedTablesSequentially.ts). Si una respuesta HTTP es ambigua, el cliente contrasta el estado persistido antes de continuar. La autorización y el bloqueo de escritura pertenecen al [feature de Servidor](../../../../Servidor/docs/2026-11-28-Observabilidad-de-sincronizacion/requerimientos.md).

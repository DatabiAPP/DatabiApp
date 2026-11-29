# Plan: Seguimiento de sincronización

[Requerimientos](requerimientos.md) · [Validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación

1. Presentar el progreso de la fuente en el [modal de fuentes](../../src/components/appModals/DataSourceModal.tsx) y confirmar el cierre si hay una ejecución en curso.
2. Consultar periódicamente el estado con el [hook de seguimiento](../../src/hooks/useSyncRunPolling.ts).
3. Mostrar una entrada por ejecución y abrir el detalle desde el [historial de actividad](../../src/components/appModals/dataSourceModalComponents/StepLog.tsx).
4. Reintentar tablas fallidas [en secuencia](../../src/utils/retryFailedTablesSequentially.ts) y contrastar respuestas ambiguas con el estado persistido.
5. Avisar del resultado terminal fuera del modal con el [monitor de la aplicación](../../src/components/appData/AppDataSync.tsx).

# Plan: Visor de datos y parámetros

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [hook del visor](../../src/hooks/useTableViewer.ts) prepara consultas y el [estado Redux](../../src/store/tableViewerSlice.ts) gestiona caché y carga.
2. La [tabla](../../src/components/tableViewer/DataTable.tsx) renderiza filas, columnas y paginación.
3. El [modal](../../src/components/appModals/ParameterModal.tsx) configura parámetros; el [cliente HTTP](../../src/api/virtualParamService.ts) comunica los cambios al servidor.

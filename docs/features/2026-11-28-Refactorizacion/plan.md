# Plan: Componentes compartidos

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Estructura actual de componentes compartidos

### Implementación vigente

1. El [visor](../../../apps/databi-client/src/components/tableViewer/DataViewer.tsx) y la [tabla](../../../apps/databi-client/src/components/tableViewer/DataTable.tsx) separan composición y presentación de filas.
2. El [visor de reportes](../../../apps/databi-client/src/components/reports/ReportViewer.tsx) delega controles, filtros y acciones de exportación.
3. Las utilidades de [comparación](../../../apps/databi-client/src/components/reports/reportComparisonUtils.ts) separan transformaciones de la composición visual.

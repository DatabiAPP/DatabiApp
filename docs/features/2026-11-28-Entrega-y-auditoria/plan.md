# Plan: Entrega y auditoría

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Plan: Verificación de entrega y auditoría de permisos

### Implementación vigente

1. El [manifiesto](../../../apps/databi-server/package.json) expone compilación, verificación de tipos y suites de pruebas existentes.
2. El [servicio de autorización](../../../apps/databi-server/services/authorizationService.ts) maneja asignaciones y cambios de permisos.
3. Los [modelos de autorización](../../../apps/databi-server/models/authorizationModels.ts) registran auditoría de asignaciones y revisiones de políticas.

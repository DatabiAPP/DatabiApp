# Plan: Entorno de desarrollo

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Entorno de desarrollo

### Implementación vigente

1. El [manifiesto](../../../apps/databi-client/package.json) y el lockfile definen dependencias y scripts.
2. [Next](../../../apps/databi-client/next.config.ts) configura el acceso al backend y separa los artefactos de desarrollo y compilación.
3. Rutas, estado Redux y clientes HTTP residen respectivamente en `src/app`, `src/store` y `src/api`.

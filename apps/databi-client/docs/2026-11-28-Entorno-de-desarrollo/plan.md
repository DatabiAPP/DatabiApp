# Plan: Entorno de desarrollo

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [manifiesto](../../package.json) y el lockfile definen dependencias y scripts.
2. [Next](../../next.config.ts) configura el acceso al backend y separa los artefactos de desarrollo y compilación.
3. Rutas, estado Redux y clientes HTTP residen respectivamente en `src/app`, `src/store` y `src/api`.

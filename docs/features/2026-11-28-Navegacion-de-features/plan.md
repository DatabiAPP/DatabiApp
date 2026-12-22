# Plan: Mapa global de features

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Navegación de features — Cliente

### Implementación vigente

1. La constitución del Cliente enlaza este mapa global; el formato de las especificaciones es común al monorepo.
2. El [mapa de features](requerimientos.md#features) lleva al plan, los requerimientos y la validación de cada feature.
3. La [prueba de documentación](../../../apps/databi-client/tests/featureDocs.test.cjs) verifica el enlace de entrada, la cobertura de paquetes y sus destinos.

## Backend (BE) — Plan: Navegación de features — Servidor

### Implementación vigente

1. La constitución del Servidor enlaza este mapa global; el formato de las especificaciones es común al monorepo.
2. El [mapa de features](requerimientos.md#features) lleva al plan, los requerimientos y la validación de cada feature.
3. La [prueba de documentación](../../../apps/databi-server/tests/featureDocs.test.cjs) verifica el enlace de entrada, la cobertura de paquetes y sus destinos.

## SharedTypes (contrato público) ? Plan: Navegación de features — SharedTypes

### Implementación vigente

1. La constitución de SharedTypes enlaza este mapa global; el formato de las especificaciones es común al monorepo.
2. El [mapa de features](requerimientos.md#features) lleva al plan, los requerimientos y la validación de cada feature.
3. La [prueba de documentación](../../../packages/sharedtypes/tests/featureDocs.test.cjs) verifica el enlace de entrada, la cobertura de paquetes y sus destinos.

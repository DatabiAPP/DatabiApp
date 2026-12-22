# Validación: Mapa global de features

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Navegación de features — Cliente

### Evidencia y criterios de aceptación

- **Crítico:** desde la constitución se llega al paquete de navegación; cada paquete fechado tiene los tres Markdown requeridos y los enlaces del mapa apuntan a archivos existentes. No queda un índice de inventario suelto.
- **Prueba automatizada:** ejecuta `node --test tests/featureDocs.test.cjs` desde la raíz de Cliente. La [prueba del repositorio](../../../apps/databi-client/tests/featureDocs.test.cjs) comprueba esos criterios sin iniciar la aplicación.
- **Resultado local:** 2/2 casos aprobados en Windows con Node.js 22.20.0.
- **Navegador:** no aplica; el cambio no modifica flujos de la aplicación.

## Backend (BE) — Validación: Navegación de features — Servidor

### Evidencia y criterios de aceptación

- **Crítico:** desde la constitución se llega al paquete de navegación; cada paquete fechado tiene los tres Markdown requeridos y los enlaces del mapa apuntan a archivos existentes. No queda un índice de inventario suelto.
- **Prueba automatizada:** ejecuta `node --test tests/featureDocs.test.cjs` desde la raíz de Servidor. La [prueba del repositorio](../../../apps/databi-server/tests/featureDocs.test.cjs) comprueba esos criterios sin iniciar la aplicación.
- **Resultado local:** 2/2 casos aprobados en Windows con Node.js 22.20.0.
- **Navegador:** no aplica; el cambio no modifica flujos de la aplicación.

## SharedTypes (contrato público) ? Validación: Navegación de features — SharedTypes

### Evidencia y criterios de aceptación

- **Crítico:** desde la constitución se llega al paquete de navegación; cada paquete fechado tiene los tres Markdown requeridos y los enlaces del mapa apuntan a archivos existentes. No queda un índice de inventario suelto.
- **Prueba automatizada:** ejecuta `node --test tests/featureDocs.test.cjs` desde la raíz de SharedTypes. La [prueba del repositorio](../../../packages/sharedtypes/tests/featureDocs.test.cjs) comprueba esos criterios sin iniciar la aplicación.
- **Resultado local:** 2/2 casos aprobados en Windows con Node.js 22.20.0.
- **Navegador:** no aplica; el cambio no modifica flujos de la aplicación.

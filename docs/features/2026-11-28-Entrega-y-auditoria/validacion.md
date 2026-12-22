# Validación: Entrega y auditoría

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Backend (BE) — Validación: Verificación de entrega y auditoría de permisos

### Evidencia y criterios de aceptación

#### Injerencia pendiente: configuración avanzada

- [ ] Validar cambios efectivos, actor, tenant y redacción sin registrar lecturas ni no-ops; ampliar cobertura del perfil, parámetros obligatorios y negocios asociados como detalla [el diseño](../2026-12-17-Configuracion-avanzada-empresa/requerimientos.md#auditoría-diagnóstico-y-seguimiento). Ejecutar criterios existentes y [validación cruzada](../2026-12-17-Configuracion-avanzada-empresa/validacion.md); no ejecutado.

- **Pruebas locales:** `npm run typecheck` y la suite principal (`npm test`, 203/203) pasaron; `npm run test:items` pasó (2/2) y `npm run test:indicators` no quedó en verde (1/2).
- **No ejecutado:** entrega, despliegue y comprobación del historial de permisos en navegador. En entorno de pruebas, una modificación autorizada debe dejar un registro atribuible y respetar los límites de empresa.

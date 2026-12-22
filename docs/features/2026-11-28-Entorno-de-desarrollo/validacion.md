# Validación: Entorno de desarrollo

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Entorno de desarrollo

### Evidencia y criterios de aceptación

- **Revisión estática:** se verificaron los scripts y el rewrite. **Navegador:** se comprobó que la instancia local ya iniciada servía Inicio y Reportes con una sesión existente; esto no acredita una instalación limpia.
- **No ejecutado:** instalación limpia, `npm run lint` y `npm run build`. Con un backend de desarrollo, comprobar que el formulario abre sin errores de compilación.

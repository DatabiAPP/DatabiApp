# Requerimientos: Entorno de desarrollo

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | **Requerimientos** | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Requerimientos: Entorno de desarrollo

### Alcance, decisiones y contexto

#### Instalación

En un checkout de desarrollo, usar Node.js y npm, instalar el lockfile con `npm ci` y configurar `NEXT_PUBLIC_API_URL` para un backend de desarrollo (por defecto `http://localhost:3001`). No copiar secretos de producción. Los scripts vigentes están en el [manifiesto](../../../apps/databi-client/package.json).

#### Mapa del proyecto

`src/app` define las rutas, `src/components` la interfaz, `src/store` el estado compartido, `src/api` el acceso HTTP y `src/i18n` los textos. Los permisos y la persistencia pertenecen al servidor.

Trazabilidad: SAD §8.

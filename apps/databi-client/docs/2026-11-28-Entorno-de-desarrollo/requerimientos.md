# Requerimientos: Entorno de desarrollo

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Alcance, decisiones y contexto

### Instalación

En un checkout de desarrollo, usar Node.js y npm, instalar el lockfile con `npm ci` y configurar `NEXT_PUBLIC_API_URL` para un backend de desarrollo (por defecto `http://localhost:3001`). No copiar secretos de producción. Los scripts vigentes están en el [manifiesto](../../package.json).

### Mapa del proyecto

`src/app` define las rutas, `src/components` la interfaz, `src/store` el estado compartido, `src/api` el acceso HTTP y `src/i18n` los textos. Los permisos y la persistencia pertenecen al servidor.

Trazabilidad: SAD §8.

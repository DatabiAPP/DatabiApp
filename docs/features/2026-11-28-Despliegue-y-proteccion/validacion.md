# Validación: Despliegue y protección

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

[Plan](plan.md) | [Requerimientos](requerimientos.md) | **Validación** | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Validación: Despliegue y protección del cliente

### Evidencia y criterios de aceptación

- **Confirmado en navegador:** el dominio oficial abre el formulario público, y visor y reportes redirigen al acceso sin sesión.
- **No verificado:** configuración de Preview, cabeceras efectivas y flujo autenticado a través del proxy. En Preview autorizado, comprobar acceso con y sin sesión y verificar que no apunta a escritura de producción.

## Backend (BE) — Validación: Despliegue del servidor

### Evidencia y criterios de aceptación

- **Pruebas locales:** `npm run typecheck` y `npm test` pasaron (203/203 para la suite); no se ejecutó el build del servidor.
- **No verificado:** Preview, credenciales y ejecución remota del cron. En un entorno autorizado, comprobar arranque, sesión y lectura de un recurso autorizado; no desplegar ni disparar sincronizaciones como parte de esta revisión.

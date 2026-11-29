# Validación: Despliegue del servidor

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Evidencia y criterios de aceptación

- **Pruebas locales:** `npm run typecheck` y `npm test` pasaron (203/203 para la suite); no se ejecutó el build del servidor.
- **No verificado:** Preview, credenciales y ejecución remota del cron. En un entorno autorizado, comprobar arranque, sesión y lectura de un recurso autorizado; no desplegar ni disparar sincronizaciones como parte de esta revisión.

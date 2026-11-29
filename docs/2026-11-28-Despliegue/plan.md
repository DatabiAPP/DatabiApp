# Plan: Despliegue del servidor

[plan](plan.md) · [requerimientos](requerimientos.md) · [validación](validacion.md) · [Constitución](../../constitución.md)

## Implementación vigente

1. El [manifiesto](../../package.json) define compilación y verificación de tipos.
2. La [configuración de Vercel](../../vercel.json) dirige las solicitudes al [entrypoint](../../api/index.ts).
3. El mismo manifiesto de Vercel registra el cron de sincronización de fuentes; [CORS](../../utils/corsConfig.ts) define los orígenes que acepta el servidor.

# Plan: Despliegue y protección

> Fuente canónica del monorepo para FE, BE y SharedTypes. Las responsabilidades de capa y los contratos públicos forman una sola especificación por feature; al cambiar una feature transversal, actualiza este conjunto, sin copias locales.

**Plan** | [Requerimientos](requerimientos.md) | [Validación](validacion.md) | [Índice global](../2026-11-28-Navegacion-de-features/requerimientos.md)

## Frontend (FE) — Plan: Despliegue y protección del cliente

### Implementación vigente

1. [Next](../../../apps/databi-client/next.config.ts) aplica las cabeceras estáticas y reenvía `/backend` al servidor.
2. El [middleware](../../../apps/databi-client/src/middleware.ts) aplica CSP por petición y redirige rutas privadas sin marcador.
3. Cuando se configura, el proxy añade la credencial de automatización del backend desde el entorno del servidor de Next.

## Backend (BE) — Plan: Despliegue del servidor

### Implementación vigente

1. El [manifiesto](../../../apps/databi-server/package.json) define compilación y verificación de tipos.
2. La [configuración de Vercel](../../../apps/databi-server/vercel.json) dirige las solicitudes al [entrypoint](../../../apps/databi-server/api/index.ts).
3. El mismo manifiesto de Vercel registra el cron de sincronización de fuentes; [CORS](../../../apps/databi-server/utils/corsConfig.ts) define los orígenes que acepta el servidor.
